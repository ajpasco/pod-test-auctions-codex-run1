import asyncio
import sys
from uuid import uuid4

import pytest
from sqlalchemy import func, select, text, update
from sqlalchemy.ext.asyncio import AsyncEngine

from app.db.domain import notifications
from app.db.engine import make_engine
from app.db.models import BaselineMessage
from app.jobs.delivery import drain_deliveries
from app.notify import provider as mail_provider
from app.notify.delivery import deliver_one
from app.notify.provider import Delivery, DeliveryResult, LocalSink, Postmark, select_provider
from app.notify.queue import claim_delivery, enqueue_notification
from app.settings import load_settings

SUBJECT = "Synthetic delivery proof"


async def enqueue(engine: AsyncEngine, *, rollback: bool = False) -> int:
    event_id = str(uuid4())
    async with engine.connect() as db:
        tx = await db.begin()
        args = {
            "event_id": event_id,
            "recipient_key": "sample-recipient",
            "kind": "proof",
            "subject": SUBJECT,
            "recipient": "delivery@lotline.invalid",
            "body": "Synthetic data only.",
        }
        identifier = await enqueue_notification(db, **args)
        assert identifier is not None
        assert await enqueue_notification(db, **args) is None
        if rollback:
            await tx.rollback()
        else:
            await tx.commit()
        return identifier


async def state(engine: AsyncEngine, identifier: int):
    async with engine.connect() as db:
        return (
            (await db.execute(select(notifications).where(notifications.c.id == identifier)))
            .mappings()
            .one_or_none()
        )


async def expire_lease(engine: AsyncEngine, identifier: int) -> None:
    async with engine.begin() as db:
        await db.execute(
            update(notifications)
            .where(notifications.c.id == identifier)
            .values(lease_expires_at=func.clock_timestamp() - text("interval '1 second'"))
        )


def test_committed_delivery_is_recorded_once_in_the_local_sink(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("POSTMARK_API_TOKEN", "unused-local-value")
    settings = load_settings("worker")

    async def scenario() -> None:
        engine = make_engine(settings.database_connect_args)
        try:
            provider = select_provider(settings, engine)
            assert isinstance(provider, LocalSink)
            rolled_back = await enqueue(engine, rollback=True)
            assert await state(engine, rolled_back) is None
            assert not await deliver_one(engine, provider, notification_id=rolled_back)

            identifier = await enqueue(engine)
            await drain_deliveries(engine, provider)
            assert not await deliver_one(engine, provider, notification_id=identifier)
            row = await state(engine, identifier)
            assert row is not None
            assert row.status == "sent"
            assert row.delivery_id is not None
            assert row.provider_receipt
            assert row.sent_at is not None
            assert row.attempts == 1
            async with engine.connect() as db:
                assert (
                    await db.scalar(
                        select(func.count())
                        .select_from(BaselineMessage)
                        .where(BaselineMessage.subject == SUBJECT)
                    )
                    == 1
                )
        finally:
            await engine.dispose()

    asyncio.run(scenario())


class WorkerInterrupted(Exception):
    pass


class ProviderProbe:
    submission_scope = "test-probe"

    def __init__(self, engine: AsyncEngine, identifier: int, failure: str) -> None:
        self.engine = engine
        self.identifier = identifier
        self.failure = failure
        self.receipt = str(uuid4())
        self.accepted: dict[str, str] = {}
        self.submissions = 0
        self.lookups = 0

    async def submit(self, message: Delivery) -> DeliveryResult:
        self.submissions += 1
        row = await state(self.engine, self.identifier)
        assert row is not None
        assert row.status == "claimed"
        assert row.delivery_id == message.delivery_id
        assert row.submitted_at is not None
        if self.failure != "timeout" and self.failure != "before":
            assert str(message.delivery_id) not in self.accepted
            self.accepted[str(message.delivery_id)] = self.receipt
        if self.failure in {"before", "after"}:
            raise WorkerInterrupted
        if self.failure == "timeout":
            return DeliveryResult("unknown")
        return DeliveryResult("accepted", self.receipt)

    async def lookup(self, message: Delivery) -> DeliveryResult:
        self.lookups += 1
        if self.failure == "timeout":
            return DeliveryResult("unknown")
        receipt = self.accepted.get(str(message.delivery_id))
        if receipt is None:
            # This provider guarantees there is no accepted or in-flight submission.
            return DeliveryResult("rejected")
        return DeliveryResult("accepted", receipt)


def test_timeout_warns_and_inconclusive_history_does_not_authorize_a_resend(
    caplog: pytest.LogCaptureFixture,
) -> None:
    settings = load_settings("worker")

    async def scenario() -> None:
        engine = make_engine(settings.database_connect_args)
        try:
            identifier = await enqueue(engine)
            provider = ProviderProbe(engine, identifier, "timeout")
            assert await deliver_one(engine, provider, notification_id=identifier)
            await expire_lease(engine, identifier)
            assert await deliver_one(engine, provider, notification_id=identifier)
            row = await state(engine, identifier)
            assert row is not None
            assert row.status == "reconcile"
            assert row.provider_receipt is None
            assert row.sent_at is None
            assert provider.submissions == 1
            assert provider.lookups >= 1
        finally:
            await engine.dispose()

    asyncio.run(scenario())
    assert "email_reconciliation_required" in caplog.text
    assert "delivery@lotline.invalid" not in caplog.text


@pytest.mark.parametrize("failure", ["before", "after"])
def test_restarted_worker_resolves_both_crash_points_once(failure: str) -> None:
    settings = load_settings("worker")

    async def scenario() -> None:
        first_worker = make_engine(settings.database_connect_args)
        try:
            identifier = await enqueue(first_worker)
            provider = ProviderProbe(first_worker, identifier, failure)
            with pytest.raises(WorkerInterrupted):
                await deliver_one(first_worker, provider, notification_id=identifier)
            interrupted = await state(first_worker, identifier)
            assert interrupted is not None
            assert interrupted.provider_receipt is None
            assert interrupted.delivery_id is not None
            await expire_lease(first_worker, identifier)
        finally:
            await first_worker.dispose()

        restarted_worker = make_engine(settings.database_connect_args)
        try:
            provider.engine = restarted_worker
            provider.failure = "healthy"
            assert await deliver_one(restarted_worker, provider, notification_id=identifier)
            assert not await deliver_one(restarted_worker, provider, notification_id=identifier)
            row = await state(restarted_worker, identifier)
            assert row is not None
            assert row.delivery_id == interrupted.delivery_id
            assert row.status == "sent"
            assert row.provider_receipt == provider.receipt
            assert provider.lookups == 1
            assert provider.submissions == (2 if failure == "before" else 1)
            assert provider.accepted == {str(row.delivery_id): row.provider_receipt}
        finally:
            await restarted_worker.dispose()

    asyncio.run(scenario())


def test_expired_claim_before_submission_is_recovered_without_lookup() -> None:
    settings = load_settings("worker")

    async def scenario() -> None:
        engine = make_engine(settings.database_connect_args)
        try:
            identifier = await enqueue(engine)
            claim = await claim_delivery(engine, notification_id=identifier)
            assert claim is not None
            assert not await deliver_one(
                engine, ProviderProbe(engine, identifier, "healthy"), notification_id=identifier
            )
            await expire_lease(engine, identifier)
            provider = ProviderProbe(engine, identifier, "healthy")
            results = await asyncio.gather(
                deliver_one(engine, provider, notification_id=identifier),
                deliver_one(engine, provider, notification_id=identifier),
            )
            assert sorted(results) == [False, True]
            assert provider.lookups == 0
            assert provider.submissions == 1
            row = await state(engine, identifier)
            assert row is not None
            assert row.status == "sent"
            assert row.delivery_id == claim.delivery_id
        finally:
            await engine.dispose()

    asyncio.run(scenario())


def test_postmark_history_requires_positive_matching_evidence(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    message = Delivery(1, uuid4(), "delivery@lotline.invalid", SUBJECT, "Synthetic data.")
    provider = Postmark("sender@lotline.invalid", "unused-test-value")
    receipt = str(uuid4())
    matched = {"MessageID": receipt, "Metadata": {"delivery_id": str(message.delivery_id)}}
    responses = iter(
        [
            (200, {"TotalCount": 0, "Messages": []}),
            (200, {"TotalCount": 1, "Messages": [{"MessageID": receipt}]}),
            (200, {"TotalCount": 2, "Messages": [matched, matched]}),
            (200, {"TotalCount": 1, "Messages": [matched]}),
        ]
    )

    async def request(path: str, payload=None):
        assert path.startswith("/messages/outbound?")
        assert f"metadata_delivery_id={message.delivery_id}" in path
        assert payload is None
        return next(responses)

    monkeypatch.setattr(provider, "_request", request)

    async def scenario() -> None:
        for _ in range(3):
            assert await provider.lookup(message) == DeliveryResult("unknown")
        assert await provider.lookup(message) == DeliveryResult("accepted", receipt)

    asyncio.run(scenario())


@pytest.mark.parametrize("interruption", ["before", "after", "expired", "legacy", "rotated"])
def test_hosted_retry_uses_original_idempotency_key(
    interruption: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    from dataclasses import replace

    from app.notify.provider import Resend

    local_settings = load_settings("worker")
    hosted_settings = replace(
        local_settings,
        environment="staging",
        mail_from="sender@lotline.invalid",
        resend_api_key="synthetic-mail-credential",
    )

    async def scenario() -> None:
        engine = make_engine(local_settings.database_connect_args)
        try:
            identifier = await enqueue(engine)
            provider = select_provider(hosted_settings, engine)
            assert isinstance(provider, Resend)
            requests: list[str] = []
            accepted: dict[str, str] = {}

            async def request(self, message):
                key = str(message.delivery_id)
                requests.append(key)
                if len(requests) == 1 and interruption == "before":
                    raise WorkerInterrupted
                receipt = accepted.setdefault(key, str(uuid4()))
                if len(requests) == 1:
                    raise WorkerInterrupted
                return DeliveryResult("accepted", receipt)

            monkeypatch.setattr(Resend, "_submit", request)
            with pytest.raises(WorkerInterrupted):
                await deliver_one(engine, provider, notification_id=identifier)
            original = await state(engine, identifier)
            assert original is not None
            if interruption in {"expired", "legacy"}:
                async with engine.begin() as db:
                    values = (
                        {"submitted_at": func.clock_timestamp() - text("interval '24 hours'")}
                        if interruption == "expired"
                        else {"payload": notifications.c.payload.op("-")("_submission_scope")}
                    )
                    await db.execute(
                        update(notifications)
                        .where(notifications.c.id == identifier)
                        .values(**values)
                    )

            await expire_lease(engine, identifier)
            if interruption == "rotated":
                provider = Resend("sender@lotline.invalid", "different-synthetic-credential")
            else:
                provider = select_provider(hosted_settings, engine)
            assert await deliver_one(engine, provider, notification_id=identifier)
            row = await state(engine, identifier)
            assert row is not None
            assert row.delivery_id == original.delivery_id
            key = str(original.delivery_id)
            if interruption in {"before", "after"}:
                assert requests == [key, key]
                assert row.submitted_at == original.submitted_at
                assert row.status == "sent"
                assert accepted == {key: row.provider_receipt}
            else:
                assert requests == [key]
                assert row.status == "reconcile"
                assert row.provider_receipt is None
        finally:
            await engine.dispose()

    asyncio.run(scenario())


def test_resend_http_submission_sends_delivery_id_as_key(monkeypatch: pytest.MonkeyPatch) -> None:
    from datetime import UTC, datetime

    from app.notify.provider import Resend

    provider = Resend("sender@lotline.invalid", "synthetic-mail-credential")
    message = Delivery(
        1, uuid4(), "delivery@lotline.invalid", SUBJECT, "Synthetic data.", datetime.now(UTC)
    )
    receipt = str(uuid4())

    async def request(url, headers, payload):
        assert url == "https://api.resend.com/emails"
        assert headers["Idempotency-Key"] == str(message.delivery_id)
        assert payload["tags"] == [{"name": "delivery_id", "value": str(message.delivery_id)}]
        return 200, {"id": receipt}

    monkeypatch.setattr("app.notify.provider.request_json", request)
    assert asyncio.run(provider.submit(message)) == DeliveryResult("accepted", receipt)


def test_new_mail_precedes_a_recently_due_retry() -> None:
    settings = load_settings("worker")

    async def scenario() -> None:
        engine = make_engine(settings.database_connect_args)
        try:
            retry = await enqueue(engine)
            assert await deliver_one(
                engine, ProviderProbe(engine, retry, "timeout"), notification_id=retry
            )
            first_attempt = await enqueue(engine)
            async with engine.begin() as db:
                await db.execute(
                    update(notifications)
                    .where(notifications.c.id == first_attempt)
                    .values(created_at=func.clock_timestamp() - text("interval '2 minutes'"))
                )
            await expire_lease(engine, retry)
            claim = await claim_delivery(engine)
            assert claim is not None
            assert claim.notification_id == first_attempt
        finally:
            await engine.dispose()

    asyncio.run(scenario())


def test_mail_scan_is_serialized_and_coalesced_in_its_own_queue() -> None:
    from procrastinate import App
    from procrastinate.testing import InMemoryConnector

    from app.jobs.delivery import register_delivery_jobs

    engine = make_engine(load_settings("worker").database_connect_args)
    queue = App(connector=InMemoryConnector())
    register_delivery_jobs(queue, engine, LocalSink(engine))
    scan = queue.tasks["scan_email_deliveries"]
    assert scan.queue == queue.tasks["deliver_notification"].queue == "email"
    assert scan.queueing_lock is not None
    assert scan.lock == scan.queueing_lock


def test_reseeding_recovers_legacy_sample_payload_without_resetting_delivery() -> None:
    from app.sample_data.common import SOLD
    from app.sample_data.notifications import seed

    async def scenario() -> None:
        engine = make_engine(load_settings("worker").database_connect_args)
        try:
            async with engine.connect() as db, db.begin() as tx:
                previous = {"order_id": SOLD, "auction_id": SOLD, "fixture_note": "keep"}
                await db.execute(
                    update(notifications)
                    .where(notifications.c.id == SOLD)
                    .values(payload=previous, status="reconcile", attempts=4)
                )
                await db.run_sync(seed)
                row = (
                    await db.execute(select(notifications).where(notifications.c.id == SOLD))
                ).one()
                assert row.payload == {
                    **previous,
                    "recipient": "demo-bidder@lotline.invalid",
                    "body": "You won the sample lot",
                }
                assert row.status == "reconcile"
                assert row.attempts == 4
                await tx.rollback()
        finally:
            await engine.dispose()

    asyncio.run(scenario())


def test_dead_scan_releases_its_lock_and_recovers_pending_mail() -> None:
    from procrastinate import App, PsycopgConnector, exceptions

    from app.jobs.delivery import (
        EMAIL_QUEUE,
        SCAN_LOCK,
        discard_stalled_delivery_jobs,
        register_delivery_jobs,
    )

    settings = load_settings("worker")

    async def scenario() -> None:
        engine = make_engine(settings.database_connect_args)
        queue = App(
            connector=PsycopgConnector(
                kwargs={**settings.database_connect_args, "options": "-c search_path=lotline_queue"}
            )
        )
        register_delivery_jobs(queue, engine, LocalSink(engine))
        identifier = await enqueue(engine)
        try:
            async with queue.open_async():
                async with engine.begin() as db:
                    await db.execute(text("SET LOCAL search_path TO lotline_queue"))
                    dead_job = await db.scalar(
                        text("""
                            INSERT INTO procrastinate_jobs (queue_name, task_name, lock, status)
                            VALUES (:queue, 'scan_email_deliveries', :lock, 'doing')
                            RETURNING id
                        """),
                        {"queue": EMAIL_QUEUE, "lock": SCAN_LOCK},
                    )
                    await db.execute(
                        text("""
                            INSERT INTO procrastinate_periodic_defers
                                (task_name, periodic_id, job_id)
                            VALUES ('scan_email_deliveries', 'recovery-proof', :id)
                        """),
                        {"id": dead_job},
                    )

                scan = queue.tasks["scan_email_deliveries"]
                await scan.defer_async(timestamp=0)
                with pytest.raises(exceptions.AlreadyEnqueued):
                    await scan.defer_async(timestamp=1)
                await queue.run_worker_async(
                    queues=[EMAIL_QUEUE], wait=False, install_signal_handlers=False
                )
                row = await state(engine, identifier)
                assert row is not None
                assert row.status == "pending"

                await discard_stalled_delivery_jobs(engine)
                await queue.run_worker_async(
                    queues=[EMAIL_QUEUE], wait=False, install_signal_handlers=False
                )
                row = await state(engine, identifier)
                assert row is not None
                assert row.status == "sent"
                assert row.provider_receipt == f"local:{row.delivery_id}"
        finally:
            await engine.dispose()

    asyncio.run(scenario())


@pytest.mark.parametrize("outcome", ["accepted", "definitive-rejection"])
def test_operator_resolves_only_the_reviewed_delivery_attempt(outcome: str) -> None:
    from app.notify.queue import resolve_delivery

    settings = load_settings("worker")

    async def scenario() -> None:
        engine = make_engine(settings.database_connect_args)
        try:
            identifier = await enqueue(engine)
            failed_provider = ProviderProbe(engine, identifier, "timeout")
            assert await deliver_one(engine, failed_provider, notification_id=identifier)
            await expire_lease(engine, identifier)
            active = await claim_delivery(engine, notification_id=identifier)
            assert active is not None
            receipt = uuid4()
            evidence = receipt if outcome == "accepted" else "definitive-rejection"
            target = {
                "notification_id": identifier,
                "delivery_id": active.delivery_id,
                "attempt": active.attempt,
            }
            assert not await resolve_delivery(engine, **target, outcome=evidence)
            await expire_lease(engine, identifier)
            assert not await resolve_delivery(
                engine, **{**target, "attempt": active.attempt - 1}, outcome=evidence
            )
            assert not await resolve_delivery(
                engine, **{**target, "delivery_id": uuid4()}, outcome=evidence
            )
            if outcome == "accepted":
                assert await deliver_one(engine, failed_provider, notification_id=identifier)
                unresolved = await state(engine, identifier)
                assert unresolved is not None
                assert unresolved.status == "reconcile"
                assert not await resolve_delivery(engine, **target, outcome=evidence)
                target["attempt"] = unresolved.attempts
            assert await resolve_delivery(engine, **target, outcome=evidence)
            assert not await resolve_delivery(engine, **target, outcome=evidence)

            row = await state(engine, identifier)
            assert row is not None
            assert row.delivery_id == active.delivery_id
            assert row.attempts == target["attempt"]
            provider = ProviderProbe(engine, identifier, "healthy")
            if outcome == "accepted":
                assert row.status == "sent"
                assert row.sent_at is not None
                assert row.provider_receipt == str(receipt)
                assert row.submitted_at == active.submitted_at
                assert row.lease_expires_at is None
                assert not await deliver_one(engine, provider, notification_id=identifier)
                assert provider.submissions == 0
            else:
                assert row.status == "pending"
                assert row.submitted_at is None
                assert row.provider_receipt is None
                assert await deliver_one(engine, provider, notification_id=identifier)
                assert not await deliver_one(engine, provider, notification_id=identifier)
                assert provider.accepted == {str(active.delivery_id): provider.receipt}
                assert provider.lookups == 0
                assert provider.submissions == 1
        finally:
            await engine.dispose()

    asyncio.run(scenario())


def test_hosted_timeout_releases_scan_to_handle_next_email(monkeypatch: pytest.MonkeyPatch) -> None:
    from app.notify.provider import Resend

    settings = load_settings("worker")
    receipt = str(uuid4())

    async def scenario() -> None:
        started, release = asyncio.Event(), asyncio.Event()
        engine = make_engine(settings.database_connect_args)
        try:
            stalled = await enqueue(engine)
            following = await enqueue(engine)

            async def submit(self, message):
                if message.notification_id == stalled:
                    started.set()
                    await release.wait()
                    return DeliveryResult("accepted", str(uuid4()))
                return DeliveryResult("accepted", receipt)

            monkeypatch.setattr(Resend, "_submit", submit)
            monkeypatch.setattr("app.notify.provider.PROVIDER_DEADLINE", 0.1, raising=False)
            provider = Resend("sender@lotline.invalid", "synthetic-mail-credential")
            async with asyncio.timeout(2):
                assert await deliver_one(engine, provider, notification_id=stalled)
                assert started.is_set()
                assert await deliver_one(engine, provider, notification_id=following)
            row = await state(engine, stalled)
            assert row is not None
            assert row.status == "reconcile"
            assert row.submitted_at is not None
            assert row.provider_receipt is None
            row = await state(engine, following)
            assert row is not None
            assert row.status == "sent"
            assert row.provider_receipt == receipt
        finally:
            release.set()
            await engine.dispose()

    asyncio.run(scenario())


@pytest.mark.parametrize("operation", ["submit", "lookup"])
def test_postmark_deadline_returns_an_unknown_outcome(
    operation: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    message = Delivery(1, uuid4(), "delivery@lotline.invalid", SUBJECT, "Synthetic data.")
    provider = Postmark("sender@lotline.invalid", "unused-test-value")
    monkeypatch.setattr("app.notify.provider.PROVIDER_DEADLINE", 0.1, raising=False)

    async def scenario() -> None:
        started, release = asyncio.Event(), asyncio.Event()

        async def request(path, payload=None):
            started.set()
            await release.wait()
            return 200, {"ErrorCode": 0, "MessageID": str(uuid4())}

        monkeypatch.setattr(provider, "_request", request)
        try:
            async with asyncio.timeout(2):
                assert await getattr(provider, operation)(message) == DeliveryResult("unknown")
            assert started.is_set()
        finally:
            release.set()

    asyncio.run(scenario())


@pytest.mark.parametrize("stop", ["deadline", "cancel"])
def test_stalled_http_process_is_reaped(stop: str, monkeypatch: pytest.MonkeyPatch) -> None:
    from datetime import UTC, datetime

    message = Delivery(
        1, uuid4(), "delivery@lotline.invalid", SUBJECT, "Synthetic data.", datetime.now(UTC)
    )
    provider = mail_provider.Resend("sender@lotline.invalid", "synthetic-mail-credential")
    receipt = str(uuid4())
    spawn = asyncio.create_subprocess_exec

    def fail_on_blocking_http(*args, **kwargs):
        pytest.fail("Hosted delivery still uses the blocking HTTP opener")

    monkeypatch.setattr(mail_provider, "build_opener", fail_on_blocking_http, raising=False)

    async def scenario() -> None:
        launched = asyncio.Event()
        children: list[asyncio.subprocess.Process] = []

        async def start(*argv, **kwargs):
            assert argv[0] == "curl"
            assert "synthetic-mail-credential" not in " ".join(argv)
            if len(children) < 3:
                script = (
                    "import sys, time; sys.stdin.buffer.read(); "
                    "print('{', flush=True); time.sleep(30)"
                )
            else:
                script = (
                    "import json, sys; config = sys.stdin.read(); "
                    "assert 'Authorization: Bearer synthetic-mail-credential' in config; "
                    f"assert 'Idempotency-Key: {message.delivery_id}' in config; "
                    f"print(json.dumps({{'id': '{receipt}'}})); print('200', end='')"
                )
            child = await spawn(sys.executable, "-c", script, **kwargs)
            children.append(child)
            launched.set()
            return child

        monkeypatch.setattr(asyncio, "create_subprocess_exec", start)
        monkeypatch.setattr(mail_provider, "PROVIDER_DEADLINE", 0.5)

        async with asyncio.timeout(5):
            for _ in range(3):
                if stop == "cancel":
                    launched.clear()
                    task = asyncio.create_task(provider.submit(message))
                    await launched.wait()
                    task.cancel()
                    with pytest.raises(asyncio.CancelledError):
                        await task
                else:
                    assert await provider.submit(message) == DeliveryResult("unknown")
                assert children[-1].returncode is not None

            assert await provider.submit(message) == DeliveryResult("accepted", receipt)
            assert len(children) == 4
            assert all(child.returncode is not None for child in children)

    asyncio.run(scenario())


def test_reconciliation_alert_reaches_sentry_without_private_fields(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import sentry_sdk
    from sentry_sdk.transport import Transport

    from app.telemetry import configure_telemetry

    events = []

    class CaptureTransport(Transport):
        def capture_envelope(self, envelope):
            events.append(envelope.get_event())

    monkeypatch.setattr(sentry_sdk.client, "make_transport", CaptureTransport)
    settings = load_settings("worker")

    async def scenario() -> None:
        engine = make_engine(settings.database_connect_args)
        try:
            identifier = await enqueue(engine)
            provider = ProviderProbe(engine, identifier, "timeout")
            with sentry_sdk.isolation_scope():
                sentry_sdk.set_user({"email": "delivery@lotline.invalid"})
                sentry_sdk.set_extra("message_body", "Synthetic data only.")
                assert await deliver_one(engine, provider, notification_id=identifier)
            row = await state(engine, identifier)
            assert row is not None
            assert row.status == "reconcile"
            assert row.provider_receipt is None
            assert provider.submissions == 1
        finally:
            await engine.dispose()

    global_scope = sentry_sdk.get_global_scope()
    previous = sentry_sdk.get_client()
    try:
        configure_telemetry("https://public@alerts.lotline.invalid/1", "test")
        asyncio.run(scenario())
    finally:
        sentry_sdk.get_client().close()
        global_scope.set_client(previous)

    assert len(events) == 1
    event = events[0]
    assert event is not None
    assert event["message"] == "email_reconciliation_required"
    assert event["fingerprint"] == ["email_reconciliation_required"]
    assert event["level"] == "error"
    assert "user" not in event and "extra" not in event


def test_legacy_wildcard_worker_leaves_email_scan_for_new_worker() -> None:
    from procrastinate import App, PsycopgConnector

    from app.jobs.delivery import EMAIL_QUEUE, register_delivery_jobs

    settings = load_settings("worker")
    connect_args = {**settings.database_connect_args, "options": "-c search_path=lotline_queue"}

    async def scenario() -> None:
        engine = make_engine(settings.database_connect_args)
        legacy = App(connector=PsycopgConnector(kwargs=connect_args))
        current = App(connector=PsycopgConnector(kwargs=connect_args))
        register_delivery_jobs(current, engine, LocalSink(engine))
        normal_job_ran = False

        @legacy.task
        async def ordinary_job() -> None:
            nonlocal normal_job_ran
            normal_job_ran = True

        try:
            identifier = await enqueue(engine)
            async with legacy.open_async(), current.open_async():
                scan = current.tasks["scan_email_deliveries"]
                scan_job = await scan.defer_async(timestamp=0)
                try:
                    await ordinary_job.defer_async()
                    await legacy.run_worker_async(wait=False, install_signal_handlers=False)
                    assert normal_job_ran
                    async with engine.connect() as db:
                        assert (
                            await db.scalar(
                                text(
                                    "SELECT status FROM lotline_queue.procrastinate_jobs WHERE id = :id"
                                ),
                                {"id": scan_job},
                            )
                            == "todo"
                        )
                    row = await state(engine, identifier)
                    assert row is not None and row.status == "pending"

                    await current.run_worker_async(
                        queues=[EMAIL_QUEUE], wait=False, install_signal_handlers=False
                    )
                    row = await state(engine, identifier)
                    assert row is not None and row.status == "sent"
                    assert row.attempts == 1
                    assert row.provider_receipt == f"local:{row.delivery_id}"
                finally:
                    async with engine.begin() as db:
                        await db.execute(text("SET LOCAL search_path TO lotline_queue"))
                        await db.execute(
                            text("DELETE FROM procrastinate_jobs WHERE id = :id"), {"id": scan_job}
                        )
        finally:
            await engine.dispose()

    asyncio.run(scenario())


@pytest.mark.parametrize("environment", ["development", "test"])
def test_local_delivery_uses_the_sink_with_resend_configured(environment: str) -> None:
    from dataclasses import replace

    settings = replace(
        load_settings("worker"),
        environment=environment,
        mail_from="sender@lotline.invalid",
        resend_api_key="synthetic-mail-credential",
    )

    async def scenario() -> None:
        engine = make_engine(settings.database_connect_args)
        try:
            provider = select_provider(settings, engine)
            assert isinstance(provider, LocalSink)
            identifier = await enqueue(engine)

            assert await deliver_one(engine, provider, notification_id=identifier)
            sent = await state(engine, identifier)
            assert sent is not None and sent.status == "sent"
            assert sent.delivery_id is not None
            assert sent.provider_receipt == f"local:{sent.delivery_id}"
            assert sent.sent_at is not None and sent.attempts == 1

            assert not await deliver_one(engine, provider, notification_id=identifier)
            assert await state(engine, identifier) == sent
            async with engine.connect() as db:
                assert (
                    await db.scalar(
                        select(BaselineMessage.subject).where(BaselineMessage.id == -identifier)
                    )
                    == SUBJECT
                )
        finally:
            await engine.dispose()

    asyncio.run(scenario())


def test_worker_resumes_email_scans_after_transient_defer_errors() -> None:
    from contextlib import suppress

    from app.worker import run

    async def scenario() -> None:
        engine = make_engine(load_settings("worker").database_connect_args)
        try:
            identifier = await enqueue(engine)
            async with engine.begin() as db:
                await db.execute(text("CREATE SEQUENCE lotline_queue.email_defer_probe"))
                await db.execute(
                    text("""
                        CREATE FUNCTION lotline_queue.fail_email_defer() RETURNS trigger
                        LANGUAGE plpgsql AS $$
                        BEGIN
                            IF NEW.task_name = 'scan_email_deliveries'
                                AND nextval('lotline_queue.email_defer_probe') <= 2 THEN
                                RAISE EXCEPTION 'synthetic defer failure' USING ERRCODE = '08006';
                            END IF;
                            RETURN NEW;
                        END;
                        $$
                    """)
                )
                await db.execute(
                    text("""
                        CREATE TRIGGER email_defer_probe
                        BEFORE INSERT ON lotline_queue.procrastinate_jobs
                        FOR EACH ROW EXECUTE FUNCTION lotline_queue.fail_email_defer()
                    """)
                )
            worker = asyncio.create_task(run())
            try:
                async with asyncio.timeout(20):
                    while True:
                        if worker.done():
                            await worker
                            pytest.fail("The worker stopped before delivering the notification")
                        row = await state(engine, identifier)
                        if row is not None and row.status == "sent":
                            break
                        await asyncio.sleep(0.2)
                assert row.attempts == 1
                assert row.provider_receipt == f"local:{row.delivery_id}"
                async with engine.connect() as db:
                    assert (
                        await db.scalar(
                            text("SELECT last_value FROM lotline_queue.email_defer_probe")
                        )
                        >= 3
                    )
            finally:
                worker.cancel()
                try:
                    with suppress(asyncio.CancelledError):
                        await worker
                finally:
                    async with engine.begin() as db:
                        await db.execute(
                            text(
                                "DROP TRIGGER email_defer_probe ON lotline_queue.procrastinate_jobs"
                            )
                        )
                        await db.execute(text("DROP FUNCTION lotline_queue.fail_email_defer()"))
                        await db.execute(text("DROP SEQUENCE lotline_queue.email_defer_probe"))
        finally:
            await engine.dispose()

    asyncio.run(scenario())


def test_email_scan_stall_alerts_once_per_outage_and_keeps_retrying(
    monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    from types import SimpleNamespace

    import sentry_sdk
    from procrastinate import exceptions
    from psycopg import OperationalError
    from sentry_sdk.transport import Transport

    from app.jobs import delivery as delivery_jobs
    from app.telemetry import configure_telemetry

    elapsed = 0
    attempts = 0
    alerts = []
    recovered_at = []
    private_error = "database connection for delivery@lotline.invalid failed"

    class CaptureTransport(Transport):
        def capture_envelope(self, envelope):
            alerts.append((elapsed, envelope.get_event()))

    async def defer_async(*, timestamp: int) -> None:
        nonlocal attempts
        assert timestamp == elapsed
        attempts += 1
        if elapsed == 10:
            raise exceptions.AlreadyEnqueued()
        if elapsed in {140, 280}:
            recovered_at.append(elapsed)
            return
        raise exceptions.ConnectorException() from OperationalError(private_error)

    async def advance(seconds: int) -> None:
        nonlocal elapsed
        if elapsed == 280:
            raise asyncio.CancelledError
        elapsed += seconds

    monkeypatch.setattr(
        delivery_jobs, "time", SimpleNamespace(time=lambda: elapsed, monotonic=lambda: elapsed)
    )
    monkeypatch.setattr(delivery_jobs, "asyncio", SimpleNamespace(sleep=advance))
    monkeypatch.setattr(sentry_sdk.client, "make_transport", CaptureTransport)
    queue = SimpleNamespace(
        tasks={delivery_jobs.SCAN_TASK: SimpleNamespace(defer_async=defer_async)}
    )
    global_scope = sentry_sdk.get_global_scope()
    previous = sentry_sdk.get_client()
    try:
        configure_telemetry("https://public@alerts.lotline.invalid/1", "test")
        with pytest.raises(asyncio.CancelledError):
            asyncio.run(delivery_jobs.schedule_email_scans(queue))
    finally:
        sentry_sdk.get_client().close()
        global_scope.set_client(previous)

    assert recovered_at == [140, 280]
    assert attempts == 57
    assert len(alerts) == 2
    for (alert_at, event), outage_start, recovery in zip(
        alerts, (15, 145), recovered_at, strict=True
    ):
        assert outage_start + 60 <= alert_at <= outage_start + 240
        assert alert_at < recovery
        assert event is not None
        assert event["message"] == "email_scan_scheduling_stalled"
        assert event["fingerprint"] == ["email_scan_scheduling_stalled"]
        assert event["level"] == "error"
        assert private_error not in str(event)
    assert caplog.text.count("email_scan_scheduling_stalled") == 2
    assert "delivery@lotline.invalid" not in caplog.text


def test_worker_alerts_during_a_blocked_email_defer_and_recovers(
    monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    from contextlib import suppress

    import sentry_sdk
    from sentry_sdk.transport import Transport

    from app.jobs import delivery as delivery_jobs
    from app.telemetry import configure_telemetry
    from app.worker import run

    # Keep the real connector and PostgreSQL lock, shortening only the timers.
    monkeypatch.setattr(delivery_jobs, "SCAN_DEFER_TIMEOUT", 1, raising=False)
    monkeypatch.setattr(delivery_jobs, "SCAN_STALL_ALERT_AFTER", 0)

    async def scenario() -> None:
        alerts = []
        alerted = asyncio.Event()

        class CaptureTransport(Transport):
            def capture_envelope(self, envelope):
                alerts.append(envelope.get_event())
                alerted.set()

        monkeypatch.setattr(sentry_sdk.client, "make_transport", CaptureTransport)
        scope = sentry_sdk.get_global_scope()
        previous = sentry_sdk.get_client()
        configure_telemetry("https://public@alerts.lotline.invalid/1", "test")
        engine = make_engine(load_settings("worker").database_connect_args)
        try:
            identifier = await enqueue(engine)
            async with engine.connect() as blocker:
                await blocker.execute(text("SET LOCAL search_path TO lotline_queue"))
                await blocker.execute(
                    text("""
                        INSERT INTO procrastinate_jobs (queue_name, task_name, queueing_lock)
                        VALUES (:queue, :task, :lock)
                    """),
                    {
                        "queue": delivery_jobs.EMAIL_QUEUE,
                        "task": delivery_jobs.SCAN_TASK,
                        "lock": delivery_jobs.SCAN_LOCK,
                    },
                )
                worker = asyncio.create_task(run())
                try:
                    async with asyncio.timeout(4):
                        await alerted.wait()
                    assert not worker.done()
                    assert len(alerts) == 1
                    event = alerts[0]
                    assert event is not None
                    assert event["message"] == "email_scan_scheduling_stalled"
                    assert event["fingerprint"] == ["email_scan_scheduling_stalled"]
                    assert event["level"] == "error"
                    assert set(event) <= {
                        "message",
                        "fingerprint",
                        "level",
                        "event_id",
                        "timestamp",
                        "environment",
                        "platform",
                    }
                    pending = await state(engine, identifier)
                    assert pending is not None and pending.status == "pending"

                    # Roll back the competing insert. The scheduler must create its own scan.
                    await blocker.rollback()
                    async with asyncio.timeout(12):
                        while True:
                            if worker.done():
                                await worker
                                pytest.fail("The worker stopped before delivering the notification")
                            row = await state(engine, identifier)
                            if row is not None and row.status == "sent":
                                break
                            await asyncio.sleep(0.1)
                    assert row.attempts == 1
                    assert row.provider_receipt == f"local:{row.delivery_id}"
                    assert len(alerts) == 1
                    assert caplog.text.count("email_scan_scheduling_stalled") == 1
                finally:
                    worker.cancel()
                    with suppress(asyncio.CancelledError):
                        await worker
        finally:
            await engine.dispose()
            sentry_sdk.get_client().close()
            scope.set_client(previous)

    asyncio.run(scenario())


def test_worker_recovers_receipt_after_a_blocked_write(
    monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    from contextlib import suppress

    import sentry_sdk
    from sentry_sdk.transport import Transport

    from app.telemetry import configure_telemetry
    from app.worker import run

    async def scenario() -> None:
        alerts = []
        alerted = asyncio.Event()
        accepted = []
        submissions = []

        class CaptureTransport(Transport):
            def capture_envelope(self, envelope):
                alerts.append(envelope.get_event())
                alerted.set()

        monkeypatch.setattr(sentry_sdk.client, "make_transport", CaptureTransport)
        scope = sentry_sdk.get_global_scope()
        previous = sentry_sdk.get_client()
        configure_telemetry("https://public@alerts.lotline.invalid/1", "test")
        engine = make_engine(load_settings("worker").database_connect_args)
        try:
            stalled = await enqueue(engine)
            following = await enqueue(engine)
            async with engine.connect() as blocker:

                class LockAfterAcceptance(LocalSink):
                    async def submit(self, message: Delivery) -> DeliveryResult:
                        result = await super().submit(message)
                        if message.notification_id == stalled:
                            submissions.append(message.delivery_id)
                            accepted.append(result.receipt)
                            await blocker.execute(
                                select(notifications.c.id)
                                .where(notifications.c.id == stalled)
                                .with_for_update()
                            )
                        return result

                monkeypatch.setattr(
                    "app.worker.select_provider",
                    lambda settings, worker_engine: LockAfterAcceptance(worker_engine),
                )

                async def wait_until_sent(identifier: int):
                    async with asyncio.timeout(15):
                        while True:
                            if worker.done():
                                await worker
                                pytest.fail("The worker stopped before recording the receipt")
                            row = await state(engine, identifier)
                            if row is not None and row.status == "sent":
                                return row
                            await asyncio.sleep(0.1)

                worker = asyncio.create_task(run())
                try:
                    async with asyncio.timeout(15):
                        await alerted.wait()
                    event = alerts[0]
                    assert event is not None
                    assert event["message"] == "email_delivery_database_stalled"
                    assert event["fingerprint"] == ["email_delivery_database_stalled"]
                    assert event["level"] == "error"
                    assert set(event) <= {
                        "message",
                        "fingerprint",
                        "level",
                        "event_id",
                        "timestamp",
                        "environment",
                        "platform",
                    }

                    next_row = await wait_until_sent(following)
                    assert next_row.provider_receipt == f"local:{next_row.delivery_id}"
                    assert blocker.in_transaction()
                    unfinished = await state(engine, stalled)
                    assert unfinished is not None
                    assert unfinished.status == "claimed"
                    assert unfinished.submitted_at is not None
                    assert unfinished.provider_receipt is None
                    assert submissions == [unfinished.delivery_id]
                    assert accepted == [f"local:{unfinished.delivery_id}"]

                    await blocker.rollback()
                    await expire_lease(engine, stalled)
                    recovered = await wait_until_sent(stalled)
                    assert recovered.attempts == 2
                    assert recovered.delivery_id == unfinished.delivery_id
                    assert recovered.submitted_at == unfinished.submitted_at
                    assert [recovered.provider_receipt] == accepted
                    assert submissions == [recovered.delivery_id]
                    assert len(alerts) == 1
                finally:
                    worker.cancel()
                    with suppress(asyncio.CancelledError):
                        await worker
        finally:
            await engine.dispose()
            sentry_sdk.get_client().close()
            scope.set_client(previous)

    asyncio.run(scenario())
    assert caplog.text.count("email_delivery_database_stalled") == 1
    assert "delivery@lotline.invalid" not in caplog.text
    assert SUBJECT not in caplog.text

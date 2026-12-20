import asyncio
from uuid import uuid4

import pytest
from sqlalchemy import func, select, text, update
from sqlalchemy.ext.asyncio import AsyncEngine

from app.db.domain import notifications
from app.db.engine import make_engine
from app.db.models import BaselineMessage
from app.jobs.delivery import drain_deliveries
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

    def request(path: str, payload=None):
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

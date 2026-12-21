import asyncio
from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from hashlib import sha256
from secrets import token_urlsafe
from time import monotonic, sleep
from unittest.mock import Mock
from urllib.parse import parse_qs, urlsplit
from uuid import uuid4

import pytest
from cryptography.fernet import Fernet
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import Connection, literal, text

from app.accounts import invites as invite_service
from app.db.engine import make_engine, make_sync_engine
from app.main import app, lifespan, request_metadata
from app.notify.delivery import deliver_one
from app.notify.provider import Delivery, DeliveryResult
from app.settings import load_settings

PATH = "/admin/invites"
WRITE_HEADERS = {"Origin": "http://localhost", "X-CSRF-Protection": "1"}


@pytest.fixture
def db() -> Iterator[Connection]:
    engine = make_sync_engine(load_settings("api").database_connect_args)
    with engine.connect() as connection:
        yield connection
    engine.dispose()


def actor(db: Connection, *, admin: bool = True) -> tuple[int, dict[str, str]]:
    name = uuid4().hex[:20]
    identifier = db.scalar(
        text(
            "INSERT INTO users (email, display_name, password_hash, is_admin) "
            "SELECT :email, :name, password_hash, :admin FROM users "
            "WHERE email = 'demo-admin@lotline.invalid' RETURNING id"
        ),
        {"email": f"{name}@lotline.invalid", "name": name, "admin": admin},
    )
    assert isinstance(identifier, int)
    token = token_urlsafe(32)
    db.execute(
        text(
            "INSERT INTO sessions (user_id, token_hash, expires_at) "
            "VALUES (:id, :digest, now() + interval '1 hour')"
        ),
        {"id": identifier, "digest": sha256(token.encode()).hexdigest()},
    )
    db.commit()
    return identifier, {**WRITE_HEADERS, "Cookie": f"__Host-lotline_session={token}"}


class CapturingProvider:
    submission_scope = "test-invite"

    def __init__(self) -> None:
        self.messages: list[Delivery] = []

    async def submit(self, message: Delivery) -> DeliveryResult:
        self.messages.append(message)
        return DeliveryResult("accepted", str(message.delivery_id))

    async def lookup(self, message: Delivery) -> DeliveryResult:
        raise AssertionError("Unexpected email replay")


async def send_queued_message(identifier: int) -> Delivery:
    settings = load_settings("worker")
    engine = make_engine(settings.database_connect_args)
    provider = CapturingProvider()
    try:
        assert await deliver_one(
            engine, provider, notification_id=identifier, seal_key=settings.seal_key
        )
    finally:
        await engine.dispose()
    (message,) = provider.messages
    return message


def test_admin_invites_queue_required_email_and_append_audit(db: Connection) -> None:
    admin_id, headers = actor(db)
    recipient = f"{uuid4().hex}@example.com"
    with TestClient(app) as client:
        for email in (recipient, f"other-{recipient}"):
            response = client.post(PATH, json={"email": email.upper()}, headers=headers)
            assert response.status_code == 200
            result = response.json()
            assert result["email"] == email
            assert result["used_at"] is None

    invites = db.execute(
        text(
            "SELECT id, email, token_hash, used_at, expires_at - created_at AS lifetime "
            "FROM invites WHERE issuer_id = :id ORDER BY id"
        ),
        {"id": admin_id},
    ).all()
    assert [invite.email for invite in invites] == [recipient, f"other-{recipient}"]
    links = []
    for invite in invites:
        assert invite.lifetime.total_seconds() == 7 * 86400
        assert invite.used_at is None
        message = db.execute(
            text(
                "SELECT id, kind, subject, status, payload FROM notifications WHERE payload->>'recipient' = :email"
            ),
            {"email": invite.email},
        ).one()
        assert message.kind == "invite"
        assert message.subject == "You’re invited to Lotline"
        assert message.status == "pending"
        queued_payload = message.payload
        assert "body" not in queued_payload
        delivered = asyncio.run(send_queued_message(message.id))
        assert delivered.recipient == invite.email
        link = next(word for word in delivered.body.split() if word.startswith("http"))
        parsed = urlsplit(link)
        assert delivered.html is not None
        assert "Lotline</" in delivered.html
        assert "Accept invite</a>" in delivered.html
        assert f'href="{link}"' in delivered.html
        assert parsed.netloc == "localhost"
        assert parsed.path == "/join"
        (token,) = parse_qs(parsed.query)["token"]
        assert sha256(token.encode()).hexdigest() == invite.token_hash
        assert token not in str(queued_payload)
        stored = db.execute(
            text("SELECT status, payload FROM notifications WHERE id = :id"), {"id": message.id}
        ).one()
        assert stored.status == "sent"
        assert "sealed_body" not in stored.payload
        assert "sealed_html" not in stored.payload
        assert token not in str(stored.payload)
        links.append(link)
        assert (
            db.execute(
                text(
                    "SELECT target_id FROM admin_actions WHERE admin_id = :id "
                    "AND action = 'invite' AND target_kind = 'invite' AND target_id = :target"
                ),
                {"id": admin_id, "target": invite.id},
            ).scalar_one()
            == invite.id
        )
    assert len(set(links)) == 2


def test_refused_invites_have_no_side_effects(db: Connection) -> None:
    admin_id, admin_headers = actor(db)
    bidder_id, bidder_headers = actor(db, admin=False)
    email = f"{uuid4().hex}@example.com"
    with TestClient(app) as client:
        for address, headers, status, code, field in (
            (email, WRITE_HEADERS, 401, "sign_in_required", None),
            (email, bidder_headers, 403, "admin_required", None),
            (
                email,
                {**admin_headers, "Origin": "https://else.example"},
                403,
                "origin_refused",
                None,
            ),
            ("", admin_headers, 422, "invalid_input", "email"),
            ("missing-domain", admin_headers, 422, "invalid_input", "email"),
            ("a" * 65 + "@example.com", admin_headers, 422, "invalid_input", "email"),
        ):
            response = client.post(PATH, json={"email": address}, headers=headers)
            assert response.status_code == status
            assert response.json() == {"code": code, "field": field}
    for identifier in (admin_id, bidder_id):
        assert (
            db.scalar(text("SELECT count(*) FROM invites WHERE issuer_id = :id"), {"id": identifier})
            == 0
        )
        assert (
            db.scalar(
                text("SELECT count(*) FROM admin_actions WHERE admin_id = :id"), {"id": identifier}
            )
            == 0
        )
    assert (
        db.scalar(
            text(
                "SELECT count(*) FROM notifications WHERE payload->>'recipient' IN (:email, '', 'missing-domain', :long)"
            ),
            {"email": email, "long": "a" * 65 + "@example.com"},
        )
        == 0
    )


def test_invite_requires_the_expected_admin_when_supplied(
    db: Connection, monkeypatch: pytest.MonkeyPatch
) -> None:
    admin_id, headers = actor(db)
    issue = Mock(side_effect=AssertionError("Unexpected invitation issuance"))
    monkeypatch.setattr("app.routers.admin_invites.issue_invite", issue)

    with TestClient(app) as client:
        response = client.post(
            PATH,
            json={"email": "draft@example.com", "expected_account_id": admin_id + 1},
            headers=headers,
        )

    assert response.status_code == 409
    assert response.json()["code"] == "invite_account_changed"
    issue.assert_not_called()


def freeze_invite_clock(monkeypatch: pytest.MonkeyPatch) -> datetime:
    now = datetime(2026, 12, 21, tzinfo=UTC)
    clock = Mock(wraps=invite_service.func)
    clock.clock_timestamp.return_value = literal(now)
    monkeypatch.setattr(invite_service, "func", clock)
    return now


def test_retry_recovers_the_same_invite_and_only_charges_once(
    db: Connection, monkeypatch: pytest.MonkeyPatch
) -> None:
    now = freeze_invite_clock(monkeypatch)
    admin_id, headers = actor(db)
    recipient = f"{uuid4().hex}@example.com"
    submission_id = str(uuid4())
    payload = {"email": recipient, "submission_id": submission_id}
    with TestClient(app) as client:
        first = client.post(PATH, json=payload, headers=headers)
        assert first.status_code == 200
        identifier = db.scalar(
            text("SELECT id FROM notifications WHERE event_id = :event"),
            {"event": f"invite:{first.json()['id']}"},
        )
        assert isinstance(identifier, int)
        db.commit()
        asyncio.run(send_queued_message(identifier))
        db.execute(
            text(
                "INSERT INTO invites (email, issuer_id, token_hash, expires_at, created_at) "
                "SELECT :email, :id, :prefix || n, CAST(:now AS timestamptz) + interval '7 days', :now "
                "FROM generate_series(1, 19) n"
            ),
            {"email": recipient, "id": admin_id, "prefix": uuid4().hex, "now": now},
        )
        db.commit()
        retry = client.post(PATH, json=payload, headers=headers)
        assert retry.status_code == 200
        assert retry.json() == first.json()
        conflict = client.post(
            PATH, json={**payload, "email": f"other-{recipient}"}, headers=headers
        )
        assert conflict.status_code == 409

    assert (
        db.scalar(text("SELECT count(*) FROM invites WHERE issuer_id = :id"), {"id": admin_id}) == 20
    )
    assert (
        db.scalar(text("SELECT count(*) FROM admin_actions WHERE admin_id = :id"), {"id": admin_id})
        == 1
    )
    assert (
        db.scalar(
            text("SELECT count(*) FROM notifications WHERE payload->>'recipient' = :email"),
            {"email": recipient},
        )
        == 1
    )


def test_two_replicas_contend_for_twentieth_invite(
    db: Connection, monkeypatch: pytest.MonkeyPatch
) -> None:
    admin_id, headers = actor(db)
    other_id, other_headers = actor(db)
    prefix = uuid4().hex
    now = freeze_invite_clock(monkeypatch)
    db.execute(
        text(
            "INSERT INTO invites (email, issuer_id, token_hash, expires_at, created_at) "
            "SELECT :address, :id, :prefix || n, CAST(:now AS timestamptz) + interval '7 days', "
            "CAST(:now AS timestamptz) - CASE WHEN n = 0 THEN interval '1 microsecond' ELSE interval '0' END "
            "FROM generate_series(0, 19) n"
        ),
        {"address": f"prior-{prefix}@example.com", "id": admin_id, "prefix": prefix, "now": now},
    )
    db.commit()

    replica = FastAPI(lifespan=lifespan, exception_handlers=app.exception_handlers)
    replica.middleware("http")(request_metadata)
    replica.include_router(app.router)

    def submit(client: TestClient, suffix: str) -> tuple[int, str | None]:
        response = client.post(
            PATH, json={"email": f"{prefix}-{suffix}@example.com"}, headers=headers
        )
        return response.status_code, response.json().get("code")

    with TestClient(app) as first, TestClient(replica) as second, ThreadPoolExecutor(2) as pool:
        db.execute(text("SELECT id FROM users WHERE id = :id FOR NO KEY UPDATE"), {"id": admin_id})
        attempts = [pool.submit(submit, first, "one"), pool.submit(submit, second, "two")]
        try:
            deadline = monotonic() + 5
            with db.engine.connect().execution_options(isolation_level="AUTOCOMMIT") as observer:
                while monotonic() < deadline:
                    blocked = observer.scalar(
                        text(
                            "SELECT count(*) FROM pg_stat_activity WHERE datname = current_database() "
                            "AND query LIKE '%FROM users%FOR UPDATE%' AND wait_event_type = 'Lock'"
                        )
                    )
                    if blocked == 2:
                        break
                    sleep(0.02)
                else:
                    pytest.fail("Both replicas must wait on the issuer row before checking quota")
        finally:
            db.rollback()
        assert sorted(attempt.result(timeout=10) for attempt in attempts) == [
            (200, None),
            (429, "invite_limit_reached"),
        ]
        assert (
            first.post(
                PATH, json={"email": f"other-{prefix}@example.com"}, headers=other_headers
            ).status_code
            == 200
        )

    assert (
        db.scalar(text("SELECT count(*) FROM invites WHERE issuer_id = :id"), {"id": admin_id}) == 21
    )
    assert (
        db.scalar(text("SELECT count(*) FROM admin_actions WHERE admin_id = :id"), {"id": admin_id})
        == 1
    )
    assert (
        db.scalar(text("SELECT count(*) FROM admin_actions WHERE admin_id = :id"), {"id": other_id})
        == 1
    )
    assert (
        db.scalar(
            text("SELECT count(*) FROM notifications WHERE payload->>'recipient' IN (:one, :two)"),
            {"one": f"{prefix}-one@example.com", "two": f"{prefix}-two@example.com"},
        )
        == 1
    )


def test_wrong_sealing_key_retries_without_a_provider_submission(
    db: Connection, caplog: pytest.LogCaptureFixture, monkeypatch: pytest.MonkeyPatch
) -> None:
    _, headers = actor(db)
    email = f"{uuid4().hex}@example.com"
    with TestClient(app) as client:
        assert client.post(PATH, json={"email": email}, headers=headers).status_code == 200
    identifier = db.execute(
        text("SELECT id FROM notifications WHERE payload->>'recipient' = :email"),
        {"email": email},
    ).scalar_one()
    capture = Mock()
    monkeypatch.setattr("app.telemetry.sentry_sdk.capture_message", capture)

    async def try_wrong_key() -> None:
        engine = make_engine(load_settings("worker").database_connect_args)
        provider = CapturingProvider()
        try:
            assert await deliver_one(
                engine,
                provider,
                notification_id=identifier,
                seal_key=Fernet(Fernet.generate_key()),
            )
            assert not provider.messages
            assert not await deliver_one(engine, provider, notification_id=identifier)
        finally:
            await engine.dispose()

    asyncio.run(try_wrong_key())
    assert '{"event": "email_payload_decryption_failed"}' in caplog.messages
    capture.assert_called_once_with("email_payload_decryption_failed", level="error")
    row = db.execute(
        text("SELECT status, submitted_at, payload FROM notifications WHERE id = :id"),
        {"id": identifier},
    ).one()
    assert row.status == "pending"
    assert row.submitted_at is None
    assert "sealed_body" in row.payload
    db.execute(
        text("UPDATE notifications SET lease_expires_at = now() WHERE id = :id"),
        {"id": identifier},
    )
    db.commit()
    assert asyncio.run(send_queued_message(identifier)).recipient == email

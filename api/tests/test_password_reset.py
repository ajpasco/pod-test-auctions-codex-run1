import asyncio
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from datetime import timedelta
from uuid import uuid4

import psycopg
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Connection, text
from test_downgrade_to_base import scratch_database as scratch_database
from test_registration import HEADERS, REGISTER, invitation, link_token
from test_registration import db as db

from app.main import app

REQUEST = "/auth/password-reset"
CHECK = f"{REQUEST}/check"
CONFIRM = f"{REQUEST}/confirm"
SIGN_IN = "/auth/sign-in"
NEW_CREDENTIAL = "A new sample password"


def issue_requests() -> None:
    from app.accounts.password_reset import issue_pending_resets
    from app.db.engine import make_engine
    from app.settings import load_settings

    async def run() -> None:
        settings = load_settings("worker")
        engine = make_engine(settings.database_connect_args)
        try:
            await issue_pending_resets(engine, settings)
        finally:
            await engine.dispose()

    asyncio.run(run())


def queued(db: Connection, email: str) -> list[str]:
    return list(
        db.scalars(
            text(
                "SELECT payload::text FROM notifications "
                "WHERE kind = 'reset_password' AND payload->>'recipient' = :email"
            ),
            {"email": email},
        )
    )


def reset_form(token: str) -> dict[str, str]:
    return {"token": token, "password": NEW_CREDENTIAL, "repeat_password": NEW_CREDENTIAL}


def test_existing_account_can_reset_and_sign_in(db: Connection) -> None:
    form = invitation(db)
    with TestClient(app, base_url="https://testserver") as client:
        assert client.post(REGISTER, json=form, headers=HEADERS).status_code == 200
        assert (
            client.post(
                REQUEST, json={"email": f" {form['email'].upper()} "}, headers=HEADERS
            ).status_code
            == 204
        )
        issue_requests()
        [message] = queued(db, form["email"])
        token = link_token(message)
        assert token not in message
        lifetime = db.scalar(
            text(
                "SELECT expires_at - clock_timestamp() FROM auth_tokens "
                "JOIN users ON users.id = auth_tokens.user_id "
                "WHERE users.email = :email AND kind = 'reset_password'"
            ),
            form,
        )
        assert timedelta(minutes=59) < lifetime <= timedelta(hours=1)
        assert client.post(CHECK, json={"token": token}, headers=HEADERS).status_code == 204
        mismatch = client.post(
            CONFIRM,
            json={**reset_form(token), "repeat_password": "Different sample password"},
            headers=HEADERS,
        )
        assert mismatch.status_code == 422
        assert mismatch.json() == {"code": "password_mismatch", "field": "repeat_password"}
        assert client.post(CONFIRM, json=reset_form(token), headers=HEADERS).status_code == 204
        assert client.get("/account").status_code == 401
        credentials = {"email": form["email"], "password": form["password"]}
        assert client.post(SIGN_IN, json=credentials, headers=HEADERS).status_code == 401
        credentials["password"] = NEW_CREDENTIAL
        assert client.post(SIGN_IN, json=credentials, headers=HEADERS).status_code == 200


@pytest.mark.parametrize("state", ["invalid", "used", "expired"])
def test_unavailable_token_leaves_password_unchanged(db: Connection, state: str) -> None:
    form = invitation(db)
    with TestClient(app) as client:
        assert client.post(REGISTER, json=form, headers=HEADERS).status_code == 200
        assert (
            client.post(REQUEST, json={"email": form["email"]}, headers=HEADERS).status_code == 204
        )
        issue_requests()
        [message] = queued(db, form["email"])
        token = link_token(message)
        if state == "used":
            assert client.post(CONFIRM, json=reset_form(token), headers=HEADERS).status_code == 204
        if state == "expired":
            db.execute(
                text(
                    "UPDATE auth_tokens SET expires_at = clock_timestamp() - interval '1 second' "
                    "WHERE kind = 'reset_password' AND user_id = "
                    "(SELECT id FROM users WHERE email = :email)"
                ),
                form,
            )
            db.commit()
        if state == "invalid":
            token = uuid4().hex
        before = db.scalar(text("SELECT password_hash FROM users WHERE email = :email"), form)
        for path, payload in (
            (CHECK, {"token": token}),
            (
                CONFIRM,
                {
                    **reset_form(token),
                    "password": "Another sample password",
                    "repeat_password": "Another sample password",
                },
            ),
        ):
            response = client.post(path, json=payload, headers=HEADERS)
            assert response.status_code == 404
            assert response.json()["code"] == "reset_unavailable"
        assert (
            db.scalar(text("SELECT password_hash FROM users WHERE email = :email"), form) == before
        )


def test_unknown_account_has_same_response_without_mail(db: Connection) -> None:
    form = invitation(db)
    unknown = f"{uuid4().hex}@lotline.invalid"
    with TestClient(app) as client:
        assert client.post(REGISTER, json=form, headers=HEADERS).status_code == 200
        existing = client.post(REQUEST, json={"email": form["email"]}, headers=HEADERS)
        missing = client.post(REQUEST, json={"email": unknown}, headers=HEADERS)
        assert existing.status_code == missing.status_code == 204
        assert existing.content == missing.content == b""
        issue_requests()
        assert len(queued(db, form["email"])) == 1
        assert queued(db, unknown) == []
        for email, code in [("", "email_required"), ("maya@", "email_invalid")]:
            response = client.post(REQUEST, json={"email": email}, headers=HEADERS)
            assert response.status_code == 422
            assert response.json() == {"code": code, "field": "email"}


def test_reset_acceptance_defers_issuance_and_coalesces_retries(db: Connection) -> None:
    form = invitation(db)
    email = form["email"]
    with TestClient(app) as client:
        assert client.post(REGISTER, json=form, headers=HEADERS).status_code == 200
        for address in (email, f" {email.upper()} "):
            assert client.post(REQUEST, json={"email": address}, headers=HEADERS).status_code == 204
        assert queued(db, email) == []
        assert (
            db.scalar(
                text(
                    "SELECT count(*) FROM auth_tokens JOIN users ON users.id = auth_tokens.user_id "
                    "WHERE users.email = :email AND kind = 'reset_password'"
                ),
                form,
            )
            == 0
        )
        issue_requests()
        [message] = queued(db, email)
        assert (
            client.post(CHECK, json={"token": link_token(message)}, headers=HEADERS).status_code
            == 204
        )
        assert client.post(REQUEST, json={"email": email}, headers=HEADERS).status_code == 204
        issue_requests()
        assert queued(db, email) == [message]


def test_reset_queue_has_shared_capacity(db: Connection, monkeypatch: pytest.MonkeyPatch) -> None:
    from app.accounts import password_reset

    monkeypatch.setattr(password_reset, "MAX_PENDING_RESETS", 1)
    form = invitation(db)
    with TestClient(app) as client:
        assert client.post(REGISTER, json=form, headers=HEADERS).status_code == 200
        unknown = f"{uuid4().hex}@lotline.invalid"
        first = client.post(REQUEST, json={"email": unknown}, headers=HEADERS)
        full = client.post(REQUEST, json={"email": form["email"]}, headers=HEADERS)
        assert first.status_code == full.status_code == 204
        assert first.content == full.content == b""
        assert db.scalar(text("SELECT count(*) FROM password_reset_requests")) == 1
        issue_requests()
        assert queued(db, form["email"]) == queued(db, unknown) == []
        assert (
            client.post(REQUEST, json={"email": form["email"]}, headers=HEADERS).status_code == 204
        )
        issue_requests()
        assert len(queued(db, form["email"])) == 1


def test_unreadable_reset_is_removed_and_reported(
    db: Connection, caplog: pytest.LogCaptureFixture, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app import telemetry

    events: list[str] = []
    monkeypatch.setattr(
        telemetry.sentry_sdk, "capture_message", lambda name, **_: events.append(name)
    )
    form = invitation(db)
    db.execute(
        text("INSERT INTO password_reset_requests (sealed_destination) VALUES ('unreadable')")
    )
    db.commit()
    with TestClient(app) as client:
        assert client.post(REGISTER, json=form, headers=HEADERS).status_code == 200
        assert (
            client.post(REQUEST, json={"email": form["email"]}, headers=HEADERS).status_code == 204
        )
        issue_requests()
        assert len(queued(db, form["email"])) == 1
        assert db.scalar(text("SELECT count(*) FROM password_reset_requests")) == 0
        assert '{"event": "password_reset_request_unreadable"}' in caplog.messages
        assert events == ["password_reset_request_unreadable"]


def test_reset_intake_limits_database_access_before_checkout(
    db: Connection, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.main import password_reset as reset_router

    form = invitation(db)
    monkeypatch.setattr(reset_router, "RESET_BURST", 2, raising=False)
    now = 0.0
    monkeypatch.setattr(reset_router, "monotonic", lambda: now, raising=False)
    original = reset_router.database_session
    opened = 0

    @asynccontextmanager
    async def count_sessions(request):
        nonlocal opened
        opened += 1
        async with original(request) as session:
            yield session

    monkeypatch.setattr(reset_router, "database_session", count_sessions)
    with TestClient(app) as client:
        assert client.post(REGISTER, json=form, headers=HEADERS).status_code == 200
        for email in ("a@lotline.invalid", "b@lotline.invalid", form["email"]):
            response = client.post(REQUEST, json={"email": email}, headers=HEADERS)
            assert (response.status_code, response.content) == (204, b"")
        invalid = client.post(REQUEST, json={"email": "maya@"}, headers=HEADERS)
        assert invalid.status_code == 422
        assert opened == 2
        issue_requests()
        assert queued(db, form["email"]) == []
        now = 5.0
        assert (
            client.post(REQUEST, json={"email": form["email"]}, headers=HEADERS).status_code == 204
        )
        assert opened == 3
        issue_requests()
        assert len(queued(db, form["email"])) == 1


def test_downgrade_refuses_pending_password_resets(scratch_database: psycopg.Connection) -> None:
    db = scratch_database
    settings_args = [sys.executable, "-m", "alembic", "downgrade", "0006"]
    revision_query = "SELECT version_num FROM alembic_version"
    starting_revisions = db.execute(revision_query).fetchall()
    assert len(starting_revisions) == 1
    request = db.execute(
        "INSERT INTO password_reset_requests (sealed_destination) VALUES ('sample') RETURNING *"
    ).fetchone()
    result = subprocess.run(settings_args, capture_output=True, text=True, check=False)
    assert result.returncode != 0
    assert "Cannot downgrade with pending password reset requests" in result.stderr
    assert db.execute("SELECT * FROM password_reset_requests").fetchall() == [request]
    assert db.execute(revision_query).fetchall() == starting_revisions

    issue_requests()
    assert db.execute("SELECT * FROM password_reset_requests").fetchall() == []
    subprocess.run(settings_args, capture_output=True, text=True, check=True)
    assert db.execute(revision_query).fetchall() == [("0006",)]


@pytest.mark.parametrize("expired", [False, True], ids=["key-restored", "request-expired"])
def test_reset_quarantine_retries_until_request_expires(
    db: Connection, monkeypatch: pytest.MonkeyPatch, expired: bool
) -> None:
    from dataclasses import replace

    from cryptography.fernet import Fernet

    from app import settings
    from app.accounts import password_reset

    monkeypatch.setattr(password_reset, "MAX_PENDING_RESETS", 1)
    first = invitation(db)
    later = invitation(db)
    with TestClient(app) as client:
        for form in (first, later):
            assert client.post(REGISTER, json=form, headers=HEADERS).status_code == 200
        response = client.post(REQUEST, json={"email": first["email"]}, headers=HEADERS)
        assert response.status_code == 204
        wrong_key = replace(settings.load_settings("worker"), seal_key=Fernet(Fernet.generate_key()))
        with monkeypatch.context() as worker:
            worker.setattr(settings, "load_settings", lambda role: wrong_key)
            issue_requests()
        assert queued(db, first["email"]) == []
        assert db.scalar(text("SELECT retry_at > now() FROM password_reset_requests")) is True

        response = client.post(REQUEST, json={"email": later["email"]}, headers=HEADERS)
        assert response.status_code == 204
        issue_requests()
        assert len(queued(db, later["email"])) == 1
        assert queued(db, first["email"]) == []

        if expired:
            db.execute(
                text("UPDATE password_reset_requests SET created_at = now() - interval '1 hour'")
            )
        else:
            db.execute(text("UPDATE password_reset_requests SET retry_at = now()"))
        db.commit()
        issue_requests()
        issue_requests()
        assert db.scalar(text("SELECT count(*) FROM password_reset_requests")) == 0
        if expired:
            assert queued(db, first["email"]) == []
        else:
            [message] = queued(db, first["email"])
            response = client.post(CHECK, json={"token": link_token(message)}, headers=HEADERS)
            assert response.status_code == 204


def test_reset_scan_reserves_first_attempts_when_retries_fill_a_batch(
    scratch_database: psycopg.Connection, db: Connection
) -> None:
    from app.accounts.password_reset import SCAN_BATCH_SIZE
    from app.settings import load_settings

    key = load_settings("worker").seal_key
    assert key is not None
    sealed = key.encrypt(b"unknown@lotline.invalid\nhttps://testserver").decode()
    scratch_database.execute(
        "INSERT INTO password_reset_requests (sealed_destination, created_at, retry_at) "
        "SELECT %s, now() - interval '2 minutes', now() - interval '1 minute' "
        "FROM generate_series(1, %s)",
        (sealed, SCAN_BATCH_SIZE),
    )
    form = invitation(db)
    with TestClient(app) as client:
        assert client.post(REGISTER, json=form, headers=HEADERS).status_code == 200
        response = client.post(REQUEST, json={"email": form["email"]}, headers=HEADERS)
        assert response.status_code == 204
    scratch_database.execute(
        "INSERT INTO password_reset_requests (sealed_destination) "
        "SELECT %s FROM generate_series(1, %s)",
        (sealed, SCAN_BATCH_SIZE - 1),
    )

    issue_requests()

    assert len(queued(db, form["email"])) == 1
    assert scratch_database.execute(
        "SELECT retry_at IS NOT NULL, count(*) FROM password_reset_requests GROUP BY 1 ORDER BY 1"
    ).fetchall() == [(False, SCAN_BATCH_SIZE // 2), (True, SCAN_BATCH_SIZE // 2)]


def test_reset_intake_keeps_shared_capacity_available_for_other_clients(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app.main import password_reset as reset_router

    now = 0.0
    monkeypatch.setattr(reset_router, "monotonic", lambda: now)
    intake = reset_router.ResetIntake()

    for _ in range(reset_router.RESET_BURST * 2):
        intake.admit("192.0.2.1")

    assert intake.credit == reset_router.RESET_BURST - reset_router.CLIENT_BURST
    assert not intake.admit("192.0.2.1")
    assert intake.admit("192.0.2.2")
    now = float(reset_router.CLIENT_REFILL_SECONDS)
    assert intake.admit("192.0.2.1")
    assert not intake.admit("192.0.2.1")


def test_reset_intake_uses_dedicated_pool_and_restores_request_engine(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app.main import password_reset as reset_router

    original = reset_router.database_session
    requests = []

    @asynccontextmanager
    async def check_pool(request):
        requests.append(request)
        assert request.state.engine is request.state.reset_engine
        assert request.state.engine is not app.state.engine
        async with original(request) as session:
            assert session.bind is request.state.reset_engine
            yield session

    monkeypatch.setattr(reset_router, "database_session", check_pool)
    with TestClient(app) as client:
        response = client.post(REQUEST, json={"email": "pool@lotline.invalid"}, headers=HEADERS)
        assert (response.status_code, response.content) == (204, b"")
        [request] = requests
        assert request.state.engine is app.state.engine
        issue_requests()


@pytest.mark.parametrize("previous", ["none", "rejected", "retry_safe", "accepted"])
def test_expired_reset_email_is_never_submitted(db: Connection, previous: str) -> None:
    from app.db.engine import make_engine
    from app.notify.delivery import deliver_one
    from app.notify.provider import Delivery, DeliveryResult
    from app.settings import load_settings

    form = invitation(db)
    with TestClient(app) as client:
        assert client.post(REGISTER, json=form, headers=HEADERS).status_code == 200
        assert (
            client.post(REQUEST, json={"email": form["email"]}, headers=HEADERS).status_code == 204
        )
    issue_requests()
    identifier = db.scalar(
        text(
            "SELECT id FROM notifications WHERE kind = 'reset_password' "
            "AND payload->>'recipient' = :email"
        ),
        form,
    )
    assert identifier is not None
    db.execute(
        text(
            "UPDATE auth_tokens SET expires_at = clock_timestamp() "
            "WHERE kind = 'reset_password' AND user_id = (SELECT id FROM users WHERE email = :email)"
        ),
        form,
    )
    if previous != "none":
        db.execute(
            text("UPDATE notifications SET submitted_at = clock_timestamp() WHERE id = :id"),
            {"id": identifier},
        )
    db.commit()

    class Provider:
        submission_scope = "test"

        async def lookup(self, message: Delivery) -> DeliveryResult:
            if previous == "accepted":
                return DeliveryResult("accepted", "test:receipt")
            if previous == "rejected":
                return DeliveryResult("rejected")
            assert previous == "retry_safe"
            return DeliveryResult("retry_safe")

        async def submit(self, message: Delivery) -> DeliveryResult:
            pytest.fail("An expired link was submitted to the provider")

    async def run() -> None:
        settings = load_settings("worker")
        engine = make_engine(settings.database_connect_args)
        try:
            assert await deliver_one(
                engine, Provider(), notification_id=identifier, seal_key=settings.seal_key
            )
        finally:
            await engine.dispose()

    asyncio.run(run())
    row = db.execute(
        text(
            "SELECT status, provider_receipt, payload ? 'sealed_body' AS sealed "
            "FROM notifications WHERE id = :id"
        ),
        {"id": identifier},
    ).one()
    if previous == "accepted":
        assert tuple(row) == ("sent", "test:receipt", False)
    elif previous == "retry_safe":
        assert tuple(row) == ("reconcile", None, True)
    else:
        assert tuple(row) == ("cancelled", None, False)


def test_reset_scan_defers_locked_account_and_issues_other_requests(
    scratch_database: psycopg.Connection, db: Connection
) -> None:
    locked = invitation(db)
    other = invitation(db)
    with TestClient(app) as client:
        for form in (locked, other):
            assert client.post(REGISTER, json=form, headers=HEADERS).status_code == 200
            assert (
                client.post(REQUEST, json={"email": form["email"]}, headers=HEADERS).status_code
                == 204
            )

        with scratch_database.transaction():
            scratch_database.execute(
                "SELECT id FROM users WHERE email = %s FOR UPDATE", (locked["email"],)
            )
            issue_requests()
            assert queued(db, locked["email"]) == []
            assert len(queued(db, other["email"])) == 1
            assert db.scalars(
                text("SELECT retry_at > clock_timestamp() FROM password_reset_requests")
            ).all() == [True]

        scratch_database.execute("UPDATE password_reset_requests SET retry_at = clock_timestamp()")
        issue_requests()
        issue_requests()
        [message] = queued(db, locked["email"])
        assert (
            client.post(CHECK, json={"token": link_token(message)}, headers=HEADERS).status_code
            == 204
        )
        assert len(queued(db, other["email"])) == 1
        assert db.scalar(text("SELECT count(*) FROM password_reset_requests")) == 0


def test_stalled_reset_intake_returns_retryable_error_and_recovers(
    scratch_database: psycopg.Connection, db: Connection, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.main import password_reset as reset_router

    monkeypatch.setattr(reset_router, "INTAKE_TIMEOUT", 0.2, raising=False)
    form = invitation(db)
    with TestClient(app) as client:
        assert client.post(REGISTER, json=form, headers=HEADERS).status_code == 200
        scratch_database.execute(
            "CREATE FUNCTION slow_reset_intake() RETURNS trigger LANGUAGE plpgsql AS "
            "'BEGIN PERFORM pg_sleep(0.5); RETURN NEW; END'"
        )
        scratch_database.execute(
            "CREATE TRIGGER slow_reset_intake BEFORE INSERT ON password_reset_requests "
            "FOR EACH ROW EXECUTE FUNCTION slow_reset_intake()"
        )
        for email in (form["email"], "unknown@lotline.invalid"):
            response = client.post(REQUEST, json={"email": email}, headers=HEADERS)
            assert response.status_code == 503
            assert response.json() == {"code": "database_unavailable", "field": None}

        assert db.scalar(text("SELECT count(*) FROM password_reset_requests")) == 0
        assert db.scalar(text("SELECT count(*) FROM rate_limits WHERE kind = 'reset_password'")) == 0
        db.rollback()
        scratch_database.execute("DROP TRIGGER slow_reset_intake ON password_reset_requests")
        assert (
            client.post(REQUEST, json={"email": form["email"]}, headers=HEADERS).status_code == 204
        )
        issue_requests()
        assert len(queued(db, form["email"])) == 1


@pytest.mark.usefixtures("scratch_database")
def test_accepted_retry_waits_for_issuance_cooldown(db: Connection) -> None:
    form = invitation(db)
    email = form["email"]
    with TestClient(app) as client:
        assert client.post(REGISTER, json=form, headers=HEADERS).status_code == 200
        assert client.post(REQUEST, json={"email": email}, headers=HEADERS).status_code == 204
        issue_requests()
        [first] = queued(db, email)

        # Intake started its cooldown before the worker issued the first link.
        db.execute(
            text("UPDATE rate_limits SET blocked_until = now() WHERE kind = 'reset_password'")
        )
        db.commit()
        assert client.post(REQUEST, json={"email": email}, headers=HEADERS).status_code == 204
        issue_requests()
        assert queued(db, email) == [first]
        retry_at = db.scalar(text("SELECT retry_at FROM password_reset_requests"))
        next_issuance = db.scalar(
            text(
                "SELECT created_at + interval '5 minutes' FROM auth_tokens "
                "WHERE kind = 'reset_password'"
            )
        )
        assert retry_at is not None and retry_at == next_issuance

        db.execute(
            text(
                "UPDATE auth_tokens SET created_at = clock_timestamp() - interval '5 minutes' "
                "WHERE kind = 'reset_password'"
            )
        )
        db.execute(text("UPDATE password_reset_requests SET retry_at = clock_timestamp()"))
        db.commit()
        issue_requests()
        issue_requests()
        assert len(queued(db, email)) == 2
        assert db.scalar(text("SELECT count(*) FROM password_reset_requests")) == 0


def test_confirmation_times_out_while_account_locked_and_can_retry(
    scratch_database: psycopg.Connection, db: Connection, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.main import password_reset as reset_router

    monkeypatch.setattr(reset_router, "CONFIRM_TIMEOUT", 0.25, raising=False)
    form = invitation(db)
    with TestClient(app) as client, ThreadPoolExecutor(max_workers=1) as executor:
        assert client.post(REGISTER, json=form, headers=HEADERS).status_code == 200
        assert (
            client.post(REQUEST, json={"email": form["email"]}, headers=HEADERS).status_code == 204
        )
        issue_requests()
        [message] = queued(db, form["email"])
        token = link_token(message)
        with scratch_database.transaction():
            scratch_database.execute(
                "SELECT id FROM users WHERE email = %s FOR UPDATE", (form["email"],)
            )
            pending = executor.submit(client.post, CONFIRM, json=reset_form(token), headers=HEADERS)
            response = pending.result(timeout=3)
            assert response.status_code == 503
            assert response.json() == {"code": "database_unavailable", "field": None}
            assert client.post(CHECK, json={"token": token}, headers=HEADERS).status_code == 204

        monkeypatch.setattr(reset_router, "CONFIRM_TIMEOUT", 5)
        assert client.post(CONFIRM, json=reset_form(token), headers=HEADERS).status_code == 204


def test_failed_intake_keeps_client_credit_for_recovery(
    scratch_database: psycopg.Connection, db: Connection, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.main import password_reset as reset_router

    monkeypatch.setattr(reset_router, "INTAKE_TIMEOUT", 0.2)
    monkeypatch.setattr(reset_router, "monotonic", lambda: 0.0)
    form = invitation(db)
    with TestClient(app) as client:
        assert client.post(REGISTER, json=form, headers=HEADERS).status_code == 200
        scratch_database.execute(
            "CREATE FUNCTION slow_reset_retry() RETURNS trigger LANGUAGE plpgsql AS "
            "'BEGIN PERFORM pg_sleep(0.5); RETURN NEW; END'"
        )
        scratch_database.execute(
            "CREATE TRIGGER slow_reset_retry BEFORE INSERT ON password_reset_requests "
            "FOR EACH ROW EXECUTE FUNCTION slow_reset_retry()"
        )
        payload = {"email": form["email"]}
        for _ in range(reset_router.CLIENT_BURST):
            assert client.post(REQUEST, json=payload, headers=HEADERS).status_code == 503

        scratch_database.execute("DROP TRIGGER slow_reset_retry ON password_reset_requests")
        assert client.post(REQUEST, json=payload, headers=HEADERS).status_code == 204
        issue_requests()
        assert len(queued(db, form["email"])) == 1


@pytest.mark.usefixtures("scratch_database")
def test_replacement_for_used_link_is_retained_during_intake_cooldown(db: Connection) -> None:
    form = invitation(db)
    email = form["email"]
    unknown = f"{uuid4().hex}@lotline.invalid"
    with TestClient(app) as client:
        assert client.post(REGISTER, json=form, headers=HEADERS).status_code == 200
        first = client.post(REQUEST, json={"email": email}, headers=HEADERS)
        missing = client.post(REQUEST, json={"email": unknown}, headers=HEADERS)
        assert first.status_code == missing.status_code == 204
        issue_requests()
        [message] = queued(db, email)
        token = link_token(message)
        assert client.post(CONFIRM, json=reset_form(token), headers=HEADERS).status_code == 204
        assert client.post(CHECK, json={"token": token}, headers=HEADERS).status_code == 404

    with TestClient(app) as client:
        for address in (email, unknown, email):
            response = client.post(REQUEST, json={"email": address}, headers=HEADERS)
            assert response.status_code == 204
            assert response.content == first.content
        issue_requests()
        assert queued(db, email) == [message]
        assert queued(db, unknown) == []
        retry_at = db.scalar(text("SELECT retry_at FROM password_reset_requests"))
        assert retry_at is not None
        db.execute(
            text(
                "UPDATE auth_tokens SET created_at = clock_timestamp() - interval '5 minutes' "
                "WHERE kind = 'reset_password'"
            )
        )
        db.execute(text("UPDATE password_reset_requests SET retry_at = clock_timestamp()"))
        db.commit()
        issue_requests()
        issue_requests()
        [replacement] = [entry for entry in queued(db, email) if entry != message]
        assert (
            client.post(CHECK, json={"token": link_token(replacement)}, headers=HEADERS).status_code
            == 204
        )
        assert queued(db, unknown) == []
        assert db.scalar(text("SELECT count(*) FROM password_reset_requests")) == 0


def test_reset_cannot_attach_to_account_uncommitted_at_intake(
    scratch_database: psycopg.Connection,
) -> None:
    email = f"{uuid4().hex}@lotline.invalid"
    with TestClient(app) as client, scratch_database.transaction():
        scratch_database.execute(
            "INSERT INTO users (email, display_name, password_hash, created_at) "
            "VALUES (%s, 'Pending reset account', 'fixture', clock_timestamp())",
            (email,),
        )
        response = client.post(REQUEST, json={"email": email}, headers=HEADERS)
        assert (response.status_code, response.content) == (204, b"")

    issue_requests()
    assert scratch_database.execute(
        "SELECT count(*) FROM notifications WHERE kind = 'reset_password'"
    ).fetchone() == (0,)
    assert scratch_database.execute("SELECT count(*) FROM password_reset_requests").fetchone() == (
        0,
    )


def test_rollback_parks_unresolved_reset_mail_and_preserves_submission(
    scratch_database: psycopg.Connection,
) -> None:
    from pathlib import Path

    db = scratch_database
    rows = db.execute(
        "INSERT INTO notifications "
        "(event_id, recipient_key, kind, subject, payload, status, delivery_id, submitted_at) "
        "VALUES ('uncertain-reset', 'test', 'reset_password', 'Reset', "
        """'{"sealed_body":"fixture","_submission_scope":"test"}', 'reconcile', """
        "gen_random_uuid(), clock_timestamp()), "
        "('other-email', 'test', 'invite', 'Invite', '{}', 'pending', NULL, NULL) "
        "RETURNING id, delivery_id, submitted_at, payload"
    ).fetchall()
    sql = Path("../docs/runbooks/park-reset-email.sql").read_text()
    db.execute(sql)
    subprocess.run([sys.executable, "-m", "alembic", "downgrade", "0006"], check=True)

    assert (
        db.execute(
            "SELECT id, delivery_id, submitted_at, payload FROM notifications ORDER BY id"
        ).fetchall()
        == rows
    )
    # The previous sender uses this lease predicate to find work.
    assert db.execute(
        "SELECT id FROM notifications WHERE status IN ('pending', 'claimed', 'reconcile') "
        "AND (lease_expires_at IS NULL OR lease_expires_at <= clock_timestamp())"
    ).fetchall() == [(rows[1][0],)]


def test_legacy_reset_waits_for_expiry_without_binding_to_late_registration(
    scratch_database: psycopg.Connection,
) -> None:
    from app.settings import load_settings

    db = scratch_database
    settings = load_settings("worker")
    seal_key = settings.seal_key
    assert seal_key is not None
    email = f"{uuid4().hex}@lotline.invalid"
    sealed = seal_key.encrypt(f"{email}\nhttps://testserver".encode()).decode()
    with db.transaction():
        db.execute(
            "INSERT INTO users (email, display_name, password_hash, created_at) "
            "VALUES (%s, 'Legacy reset account', 'fixture', clock_timestamp())",
            (email,),
        )
        with psycopg.connect(**settings.database_connect_args, autocommit=True) as older_intake:
            assert (
                older_intake.execute("SELECT id FROM users WHERE email = %s", (email,)).fetchone()
                is None
            )
            request = older_intake.execute(
                "INSERT INTO password_reset_requests (sealed_destination, created_at) "
                "VALUES (%s, clock_timestamp()) RETURNING id, created_at",
                (sealed,),
            ).fetchone()
    assert request is not None
    request_id, created_at = request

    issue_requests()

    assert db.execute(
        "SELECT sealed_destination, created_at, retry_at FROM password_reset_requests WHERE id = %s",
        (request_id,),
    ).fetchone() == (sealed, created_at, created_at + timedelta(hours=1))
    assert db.execute(
        "SELECT count(*) FROM notifications WHERE kind = 'reset_password'"
    ).fetchone() == (0,)

    with TestClient(app) as client:
        assert client.post(REQUEST, json={"email": email}, headers=HEADERS).status_code == 204
    issue_requests()
    assert db.execute(
        "SELECT count(*) FROM notifications WHERE kind = 'reset_password'"
    ).fetchone() == (1,)
    db.execute(
        "UPDATE password_reset_requests SET created_at = clock_timestamp() - interval '1 hour' "
        "WHERE id = %s",
        (request_id,),
    )
    issue_requests()
    assert db.execute("SELECT count(*) FROM password_reset_requests").fetchone() == (0,)
    assert db.execute(
        "SELECT count(*) FROM notifications WHERE kind = 'reset_password'"
    ).fetchone() == (1,)

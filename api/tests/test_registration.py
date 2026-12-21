import asyncio
import json
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from secrets import token_urlsafe
from urllib.parse import parse_qs, urlsplit
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from pwdlib import PasswordHash
from sqlalchemy import Connection, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.engine import make_engine, make_sync_engine
from app.errors import ApiError
from app.main import app
from app.settings import load_settings

HEADERS = {"Origin": "http://localhost", "X-CSRF-Protection": "1"}
REGISTER = "/auth/register"
CONFIRM = "/auth/confirm-email"


@pytest.fixture
def db():
    engine = make_sync_engine(load_settings("api").database_connect_args)
    try:
        with engine.connect() as connection:
            yield connection
    finally:
        engine.dispose()


def invitation(db: Connection, state: str = "valid") -> dict[str, str]:
    name = uuid4().hex[:24]
    token = token_urlsafe(32)
    email = f"{name}@lotline.invalid"
    db.execute(
        text(
            "INSERT INTO invites (email, token_hash, expires_at, used_at) VALUES "
            "(:email, :digest, now() + :lifetime * interval '1 day', "
            "CASE WHEN :used THEN now() END)"
        ),
        {
            "email": email,
            "digest": sha256(token.encode()).hexdigest(),
            "lifetime": -1 if state == "expired" else 7,
            "used": state == "used",
        },
    )
    db.commit()
    password = f"Sample password {name}"
    return {
        "display_name": name,
        "email": email,
        "password": password,
        "repeat_password": password,
        "invite_token": token,
    }


def link_token(payload: str) -> str:
    key = load_settings("api").seal_key
    assert key is not None
    body = key.decrypt(json.loads(payload)["sealed_body"].encode()).decode()
    link = next(word for word in body.split() if word.startswith("http"))
    return parse_qs(urlsplit(link).query)["token"][0]


def test_registration_and_email_confirmation(db: Connection) -> None:
    form = invitation(db)
    with TestClient(app, base_url="https://testserver") as client:
        created = client.post(REGISTER, json=form, headers=HEADERS)
        assert created.status_code == 200
        assert created.json()["email_confirmed"] is False
        assert client.get("/account").json()["email_confirmed"] is False
        account = db.execute(
            text("SELECT id, password_hash FROM users WHERE email = :email"), form
        ).one()
        assert account.password_hash.startswith("$argon2id$")
        assert PasswordHash.recommended().verify(form["password"], account.password_hash)
        payload = db.execute(
            text(
                "SELECT payload::text FROM notifications "
                "WHERE kind = 'confirm_email' AND user_id = :id"
            ),
            {"id": account.id},
        ).scalar_one()
        token = link_token(payload)
        assert token not in payload
        client.cookies.clear()
        confirmed = client.post(CONFIRM, json={"token": token}, headers=HEADERS)
        assert confirmed.status_code == 200
        assert client.get("/account").json()["email_confirmed"] is True
        client.cookies.clear()
        assert client.post(CONFIRM, json={"token": token}, headers=HEADERS).status_code == 404
        assert client.get("/account").status_code == 401


@pytest.mark.parametrize("state", ["bogus", "used", "expired"])
def test_unavailable_invites(db: Connection, state: str) -> None:
    form = invitation(db, state)
    if state == "bogus":
        form["invite_token"] = token_urlsafe(32)
    with TestClient(app) as client:
        assert (
            client.post(
                "/auth/invite/check", json={"token": form["invite_token"]}, headers=HEADERS
            ).status_code
            == 404
        )
        response = client.post(REGISTER, json=form, headers=HEADERS)
    assert response.status_code == 404
    assert response.json()["code"] == "invite_unavailable"


def test_validation_preserves_invite(db: Connection) -> None:
    form = invitation(db)
    with TestClient(app) as client:
        cases = (
            ("display_name", "", "name_required"),
            ("display_name", "   ", "name_invalid"),
            ("display_name", "sample admin", "name_taken"),
            ("email", "", "email_required"),
            ("email", "broken", "email_invalid"),
            ("email", "different@lotline.invalid", "email_mismatch"),
            ("password", "", "password_required"),
            ("password", "short", "password_length"),
            ("repeat_password", "", "password_repeat_required"),
            ("repeat_password", "short", "password_length"),
            ("repeat_password", "Different password", "password_mismatch"),
        )
        for field, value, code in cases:
            response = client.post(REGISTER, json={**form, field: value}, headers=HEADERS)
            assert response.status_code == 422
            assert response.json() == {"code": code, "field": field}
        assert client.post(REGISTER, json=form, headers=HEADERS).status_code == 200
        assert client.post(REGISTER, json=form, headers=HEADERS).status_code == 404


def test_concurrent_redemption_creates_one_account_and_email(db: Connection) -> None:
    form = invitation(db)

    with TestClient(app) as client, ThreadPoolExecutor(2) as executor:

        def redeem() -> int:
            return client.post(REGISTER, json=form, headers=HEADERS).status_code

        assert sorted(executor.map(lambda _: redeem(), range(2))) == [200, 404]
    assert db.scalar(text("SELECT count(*) FROM users WHERE email = :email"), form) == 1
    assert (
        db.scalar(
            text(
                "SELECT count(*) FROM notifications WHERE kind = 'confirm_email' AND payload->>'recipient' = :email"
            ),
            form,
        )
        == 1
    )


def test_first_admin_bootstrap_from_empty_tables(monkeypatch: pytest.MonkeyPatch) -> None:
    from app.accounts.bootstrap_admin import bootstrap
    from app.accounts.registration import confirm_email, register

    email = "founder@lotline.invalid"
    monkeypatch.setenv("ADMIN_EMAIL", email)
    settings = load_settings("api")

    async def run() -> None:
        engine = make_engine(settings.database_connect_args)
        try:
            async with engine.connect() as connection, AsyncSession(connection) as session:
                for table in (
                    "users",
                    "invites",
                    "auth_tokens",
                    "sessions",
                    "notifications",
                    "admin_actions",
                ):
                    await session.execute(
                        text(f"CREATE TEMP TABLE {table} (LIKE public.{table} INCLUDING ALL)")
                    )  # noqa: S608
                await session.execute(
                    text(
                        "ALTER TABLE notifications ADD CONSTRAINT uq_notifications_delivery "
                        "UNIQUE (event_id, recipient_key, kind)"
                    )
                )
                await session.commit()
                origin = "http://localhost"
                assert await bootstrap(session, settings, origin) == "invited"
                assert await bootstrap(session, settings, origin) == "awaiting_registration"
                invite = await session.scalar(
                    text("SELECT payload::text FROM notifications WHERE kind = 'invite'")
                )
                assert invite is not None
                registration_token = link_token(invite)
                with pytest.raises(ApiError) as rejected:
                    await register(
                        session,
                        registration_token,
                        "Founder",
                        "other@lotline.invalid",
                        "Sample founder password",
                        "Sample founder password",
                        origin,
                        settings,
                        None,
                    )
                assert rejected.value.code == "email_mismatch"
                await session.rollback()
                account, _ = await register(
                    session,
                    registration_token,
                    "Founder",
                    email,
                    "Sample founder password",
                    "Sample founder password",
                    origin,
                    settings,
                    None,
                )
                assert not account["is_admin"]
                assert await bootstrap(session, settings, origin) == "awaiting_confirmation"
                confirmation = await session.scalar(
                    text("SELECT payload::text FROM notifications WHERE kind = 'confirm_email'")
                )
                assert confirmation is not None
                await confirm_email(session, link_token(confirmation), None)
                assert await bootstrap(session, settings, origin) == "granted"
                assert await bootstrap(session, settings, origin) == "already_initialized"
                assert (await session.execute(text("SELECT email, is_admin FROM users"))).one() == (
                    email,
                    True,
                )
                assert await session.scalar(text("SELECT count(*) FROM invites")) == 1
                assert await session.scalar(text("SELECT count(*) FROM admin_actions")) == 1
        finally:
            await engine.dispose()

    asyncio.run(run())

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
    actions = {
        "/auctions/1000004/bids": {
            "submission_id": str(uuid4()),
            "maximum_cents": 20_000_000,
            "reviewed_minimum_cents": 12_852_500,
            "reviewed_revision": 1,
        },
        "/seller/listings": {
            "title": "Sample camera",
            "description": "Sample camera in working order",
            "category": "Cameras",
            "starting_price_cents": 5000,
            "duration_days": 3,
            "starts_at": None,
            "photo_ids": [1],
        },
    }
    with TestClient(app, base_url="https://testserver") as client:
        created = client.post(REGISTER, json=form, headers=HEADERS)
        assert created.status_code == 200
        assert created.json()["email_confirmed"] is False
        assert client.get("/account").json()["email_confirmed"] is False
        for path, body in actions.items():
            blocked = client.post(path, json=body, headers=HEADERS)
            assert blocked.status_code == 403
            assert blocked.json()["code"] == "email_confirmation_required"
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
        for path, body in actions.items():
            eligible = client.post(path, json=body, headers=HEADERS)
            assert eligible.status_code not in (401, 403)
            assert eligible.status_code == 501
            assert eligible.json()["code"] == "feature_unavailable"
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


def test_combined_field_errors_leave_registration_untouched(db: Connection) -> None:
    form = invitation(db)
    with TestClient(app, base_url="https://testserver") as client:
        invalid = {**form, "display_name": "sample admin", "repeat_password": "Different password"}
        response = client.post(REGISTER, json=invalid, headers=HEADERS)
        assert response.status_code == 422
        assert response.json() == {
            "code": "name_taken",
            "field": "display_name",
            "additional_errors": [{"code": "password_mismatch", "field": "repeat_password"}],
        }
        assert client.get("/account").status_code == 401
        assert db.scalar(text("SELECT count(*) FROM users WHERE email = :email"), form) == 0
        assert (
            db.scalar(
                text(
                    "SELECT count(*) FROM notifications "
                    "WHERE kind = 'confirm_email' AND payload->>'recipient' = :email"
                ),
                form,
            )
            == 0
        )
        assert (
            db.scalar(text("SELECT used_at IS NULL FROM invites WHERE email = :email"), form) is True
        )
        assert client.post(REGISTER, json=form, headers=HEADERS).status_code == 200
        assert client.post(REGISTER, json=form, headers=HEADERS).status_code == 404


def test_concurrent_redemption_creates_one_account_and_email(db: Connection) -> None:
    form = invitation(db)

    def redeem() -> int:
        with TestClient(app) as client:
            return client.post(REGISTER, json=form, headers=HEADERS).status_code

    with ThreadPoolExecutor(2) as executor:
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
                await session.commit()
                origin = "http://localhost"
                assert await bootstrap(session, settings, origin) == "invited"
                assert await bootstrap(session, settings, origin) == "awaiting_registration"
                invite = await session.scalar(
                    text("SELECT payload::text FROM notifications WHERE kind = 'invite'")
                )
                assert invite is not None
                registration_token = link_token(invite)
                from app.errors import ApiError

                with pytest.raises(ApiError, match=""):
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


def test_display_name_rejects_numeric_symbols(db: Connection) -> None:
    form = invitation(db)
    with TestClient(app) as client:
        response = client.post(REGISTER, json={**form, "display_name": "Name ½"}, headers=HEADERS)
        assert response.status_code == 422
        assert response.json() == {"code": "name_invalid", "field": "display_name"}
        assert client.post(REGISTER, json=form, headers=HEADERS).status_code == 200


def test_reissue_confirmation_for_signed_in_account(db: Connection) -> None:
    form = invitation(db)
    reissue = "/auth/confirm-email/reissue"

    def messages() -> list[str]:
        return list(
            db.scalars(
                text(
                    "SELECT payload::text FROM notifications "
                    "WHERE kind = 'confirm_email' AND payload->>'recipient' = :email ORDER BY id"
                ),
                form,
            )
        )

    with (
        TestClient(app, base_url="https://testserver") as client,
        TestClient(app, base_url="https://testserver") as signed_out,
    ):
        created = client.post(REGISTER, json=form, headers=HEADERS)
        assert created.status_code == 200
        account_id = created.json()["id"]
        original = link_token(messages()[0])
        assert signed_out.post(reissue, json={}, headers=HEADERS).status_code == 401
        assert client.post(reissue, json={}, headers=HEADERS).status_code == 204
        assert len(messages()) == 1
        db.execute(
            text("UPDATE auth_tokens SET expires_at = now() WHERE user_id = :id"),
            {"id": account_id},
        )
        db.commit()
        assert client.post(CONFIRM, json={"token": original}, headers=HEADERS).status_code == 404
        with ThreadPoolExecutor(2) as executor:
            cookies = client.cookies

            def request_reissue(_: int) -> int:
                with TestClient(app, base_url="https://testserver", cookies=cookies) as retry:
                    return retry.post(reissue, json={}, headers=HEADERS).status_code

            assert list(executor.map(request_reissue, range(2))) == [204, 204]
        first, replacement = messages()
        assert link_token(first) == original
        refreshed = link_token(replacement)
        assert refreshed != original
        confirmed = signed_out.post(CONFIRM, json={"token": refreshed}, headers=HEADERS)
        assert confirmed.status_code == 200
        assert confirmed.json()["id"] == account_id
        assert confirmed.json()["email_confirmed"] is True
        assert signed_out.post(reissue, json={}, headers=HEADERS).status_code == 204
        assert len(messages()) == 2

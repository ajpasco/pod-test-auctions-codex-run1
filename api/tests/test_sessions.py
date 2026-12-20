from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from uuid import uuid4

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import Connection, text

from app.db.engine import make_sync_engine
from app.main import app, lifespan, request_metadata
from app.settings import load_settings

ORIGIN = "http://127.0.0.1:3000"
WRITE_HEADERS = {"Origin": ORIGIN, "X-CSRF-Protection": "1"}
COOKIE = "__Host-lotline_session"
PASSWORD = "Lotline sample account 2026"  # noqa: S105 -- public local fixture.
WRONG_PASSWORD = "Incorrect sample password"  # noqa: S105 -- deliberately incorrect.


@pytest.fixture
def account() -> Iterator[tuple[Connection, str]]:
    engine = make_sync_engine(load_settings("api").database_connect_args)
    name = uuid4().hex[:16]
    email = f"{name}@lotline.invalid"
    with engine.connect() as db:
        db.execute(
            text(
                "INSERT INTO users (email, display_name, password_hash, email_confirmed_at) "
                "SELECT :email, :name, password_hash, now() FROM users "
                "WHERE email = 'demo-bidder@lotline.invalid'"
            ),
            {"email": email, "name": name},
        )
        db.commit()
        try:
            yield db, email
        finally:
            db.rollback()
            db.execute(text("DELETE FROM users WHERE email = :email"), {"email": email})
            db.execute(
                text("DELETE FROM rate_limits WHERE kind = 'sign_in' AND key = :key"),
                {"key": sha256(email.encode()).hexdigest()},
            )
            db.commit()
            engine.dispose()


def login(client: TestClient, email: str, password: str) -> int:
    return client.post(
        "/auth/sign-in", json={"email": email, "password": password}, headers=WRITE_HEADERS
    ).status_code


def test_sign_in_issues_an_opaque_cookie_and_sign_out_revokes_it(
    account: tuple[Connection, str],
) -> None:
    db, email = account
    with TestClient(app, base_url="https://localhost") as client:
        response = client.post(
            "/auth/sign-in",
            json={"email": email.upper(), "password": PASSWORD},
            headers=WRITE_HEADERS,
        )
        assert response.status_code == 200
        assert response.json()["email"] == email
        assert response.json()["email_confirmed"] is True
        token = response.cookies[COOKIE]
        assert token not in response.text
        assert "no-store" in response.headers["cache-control"]
        cookie = response.headers["set-cookie"].lower()
        for attribute in ("secure", "httponly", "samesite=lax", "max-age=2592000", "path=/"):
            assert attribute in cookie
        assert "domain=" not in cookie

        stored = db.execute(
            text(
                "SELECT s.token_hash, s.expires_at - s.created_at AS lifetime "
                "FROM sessions s JOIN users u ON u.id = s.user_id WHERE u.email = :email"
            ),
            {"email": email},
        ).one()
        assert stored.token_hash == sha256(token.encode()).hexdigest()
        assert stored.lifetime.total_seconds() == 2_592_000
        headers = {"Cookie": f"{COOKIE}={token}"}
        assert client.get("/account", headers=headers).json()["email"] == email
        assert client.post("/auth/sign-out", headers=headers).status_code == 403
        assert (
            client.post(
                "/auth/sign-out",
                headers={**headers, **WRITE_HEADERS, "Origin": "https://else.invalid"},
            ).status_code
            == 403
        )
        assert client.get("/account", headers=headers).status_code == 200
        revoked = client.post("/auth/sign-out", headers={**headers, **WRITE_HEADERS})
        assert revoked.status_code == 204
        assert "Max-Age=0" in revoked.headers["set-cookie"]
        assert client.get("/account", headers=headers).status_code == 401
        assert client.post("/auth/sign-out", headers={**headers, **WRITE_HEADERS}).status_code == 204


def test_malformed_input_and_wrong_password_create_no_session(
    account: tuple[Connection, str],
) -> None:
    db, email = account
    with TestClient(app, base_url="https://localhost") as client:
        for address, password, field in (
            ("", PASSWORD, "email"),
            ("missing-domain", PASSWORD, "email"),
            (email, "short", "password"),
        ):
            response = client.post(
                "/auth/sign-in", json={"email": address, "password": password}, headers=WRITE_HEADERS
            )
            assert response.status_code == 422
            assert response.json() == {"code": "invalid_input", "field": field}

        response = client.post("/auth/sign-in", json={"email": email, "password": PASSWORD})
        assert response.status_code == 403
        response = client.post(
            "/auth/sign-in", json={"email": email, "password": WRONG_PASSWORD}, headers=WRITE_HEADERS
        )
        assert response.status_code == 401
        assert response.json() == {"code": "invalid_credentials", "field": None}
        assert "set-cookie" not in response.headers
        assert client.get("/account").status_code == 401
    assert (
        db.scalar(
            text(
                "SELECT count(*) FROM sessions JOIN users ON users.id = user_id WHERE email = :email"
            ),
            {"email": email},
        )
        == 0
    )


def test_pause_is_rolling_and_shared_by_concurrent_replicas(
    account: tuple[Connection, str],
) -> None:
    db, email = account
    replica = FastAPI(lifespan=lifespan, exception_handlers=app.exception_handlers)
    replica.middleware("http")(request_metadata)
    replica.include_router(app.router)

    with TestClient(app) as first, TestClient(replica) as second, ThreadPoolExecutor(5) as pool:
        assert login(first, email, WRONG_PASSWORD) == 401
        db.execute(
            text(
                "UPDATE rate_limits SET window_start = now() - interval '16 minutes' "
                "WHERE kind = 'sign_in' AND key = :key"
            ),
            {"key": sha256(email.encode()).hexdigest()},
        )
        db.commit()
        attempts = [
            pool.submit(login, client, address, WRONG_PASSWORD)
            for client, address in (
                (first, email),
                (second, email.upper()),
                (first, email.upper()),
                (second, email),
                (first, email),
            )
        ]
        assert sorted(attempt.result() for attempt in attempts) == [401, 401, 401, 401, 429]
        assert login(second, email, PASSWORD) == 429
        assert (
            db.scalar(
                text(
                    "SELECT max(blocked_until) - max(window_start) FROM rate_limits "
                    "WHERE kind = 'sign_in' AND key = :key"
                ),
                {"key": sha256(email.encode()).hexdigest()},
            ).total_seconds()
            == 900
        )
        db.execute(
            text(
                "UPDATE rate_limits SET window_start = window_start - interval '16 minutes', "
                "blocked_until = blocked_until - interval '16 minutes' "
                "WHERE kind = 'sign_in' AND key = :key"
            ),
            {"key": sha256(email.encode()).hexdigest()},
        )
        db.commit()
        assert login(first, email, PASSWORD) == 200


def test_expired_session_cannot_read_the_private_account(account: tuple[Connection, str]) -> None:
    db, email = account
    with TestClient(app, base_url="https://localhost") as client:
        assert login(client, email, PASSWORD) == 200
        assert client.get("/account").status_code == 200
        db.execute(
            text(
                "UPDATE sessions SET created_at = now() - interval '30 days', expires_at = now() "
                "WHERE user_id = (SELECT id FROM users WHERE email = :email)"
            ),
            {"email": email},
        )
        db.commit()
        assert client.get("/account").status_code == 401

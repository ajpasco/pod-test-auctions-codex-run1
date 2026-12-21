from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from secrets import token_urlsafe
from threading import Barrier
from urllib.parse import parse_qs, urlsplit
from uuid import uuid4

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import Connection, text

from app.db.engine import make_sync_engine
from app.main import app, lifespan, request_metadata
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
                "SELECT kind, subject, status, payload FROM notifications WHERE payload->>'recipient' = :email"
            ),
            {"email": invite.email},
        ).one()
        assert message.kind == "invite"
        assert message.subject == "You’re invited to Lotline"
        assert message.status == "pending"
        link = next(word for word in message.payload["body"].split() if word.startswith("http"))
        parsed = urlsplit(link)
        assert parsed.netloc == "localhost"
        assert parsed.path == "/join"
        (token,) = parse_qs(parsed.query)["token"]
        assert sha256(token.encode()).hexdigest() == invite.token_hash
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


def test_two_replicas_contend_for_twentieth_invite(db: Connection) -> None:
    admin_id, headers = actor(db)
    other_id, other_headers = actor(db)
    prefix = uuid4().hex
    db.execute(
        text(
            "INSERT INTO invites (email, issuer_id, token_hash, expires_at, created_at) "
            "SELECT :address, :id, :prefix || n, clock_timestamp() + interval '7 days', "
            "clock_timestamp() - CASE WHEN n = 0 THEN interval '1 day' ELSE interval '0' END "
            "FROM generate_series(0, 19) n"
        ),
        {"address": f"prior-{prefix}@example.com", "id": admin_id, "prefix": prefix},
    )
    db.commit()

    replica = FastAPI(lifespan=lifespan, exception_handlers=app.exception_handlers)
    replica.middleware("http")(request_metadata)
    replica.include_router(app.router)
    barrier = Barrier(2)

    def submit(client: TestClient, suffix: str) -> tuple[int, str | None]:
        barrier.wait(timeout=5)
        response = client.post(
            PATH, json={"email": f"{prefix}-{suffix}@example.com"}, headers=headers
        )
        return response.status_code, response.json().get("code")

    with TestClient(app) as first, TestClient(replica) as second, ThreadPoolExecutor(2) as pool:
        attempts = [pool.submit(submit, first, "one"), pool.submit(submit, second, "two")]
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

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Connection, text
from sqlalchemy.exc import DBAPIError

from app.db.engine import make_sync_engine
from app.main import app
from app.settings import load_settings

PATH = "/admin/actions"
WRITE_HEADERS = {"Origin": "http://localhost", "X-CSRF-Protection": "1"}


@pytest.fixture
def client() -> Iterator[TestClient]:
    with TestClient(app) as client:
        yield client


@pytest.fixture
def db() -> Iterator[Connection]:
    engine = make_sync_engine(load_settings("api").database_connect_args)
    try:
        with engine.connect() as connection:
            yield connection
    finally:
        engine.dispose()


def sign_in(client: TestClient, role: str) -> dict[str, str]:
    response = client.post(
        "/auth/sign-in",
        json={
            "email": f"demo-{role}@lotline.invalid",
            "password": "Lotline sample account 2026",
        },
        headers=WRITE_HEADERS,
    )
    assert response.status_code == 200
    return {**WRITE_HEADERS, "Cookie": response.headers["set-cookie"].split(";", 1)[0]}


def test_action_log_shows_completed_actions(client: TestClient, db: Connection) -> None:
    headers = sign_in(client, "admin")
    email = f"audit-{db.scalar(text('SELECT txid_current()'))}@example.com"
    invite = client.post("/admin/invites", headers=headers, json={"email": email})
    assert invite.status_code == 200
    response = client.get(PATH, headers=headers)
    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"
    entries = response.json()["items"]
    assert {entry["action"] for entry in entries} >= {
        "invite",
        "remove_listing",
        "suspend_account",
        "restore_account",
        "remove_rating",
    }
    issued = next(
        entry
        for entry in entries
        if entry["action"] == "invite" and entry["target_id"] == invite.json()["id"]
    )
    assert issued["admin_id"] == 1_000_003
    assert issued["target_kind"] == "invite"
    assert issued["target_label"] == email
    assert issued["reason"] == "Send invitation"
    assert issued["outcome"] == "queued"
    assert issued["created_at"]


def test_private_and_immutable(client: TestClient, db: Connection) -> None:
    assert client.get(PATH).status_code == 401
    bidder = sign_in(client, "bidder")
    assert client.get(PATH, headers=bidder).status_code == 403
    admin = sign_in(client, "admin")
    for method in ("PATCH", "PUT", "DELETE"):
        response = client.request(method, PATH, headers=admin, json={"reason": "Changed"})
        assert response.status_code == 405

    for statement in (
        "UPDATE admin_actions SET reason = 'Changed' WHERE id = 1000002",
        "DELETE FROM admin_actions WHERE id = 1000002",
    ):
        with pytest.raises(DBAPIError, match="append-only"), db.begin_nested():
            db.execute(text(statement))


def test_actions_sharing_a_timestamp_have_stable_order(client: TestClient, db: Connection) -> None:
    ids = (
        db.execute(
            text(
                "INSERT INTO admin_actions (admin_id, action, target_kind, target_id, "
                "reason, outcome, created_at) VALUES "
                "(1000003, 'suspend_account', 'account', 1000002, 'Sample review', 'suspended', "
                " '2099-01-01T00:00:00Z'), "
                "(1000003, 'restore_account', 'account', 1000002, 'Review complete', 'restored', "
                " '2099-01-01T00:00:00Z') RETURNING id"
            )
        )
        .scalars()
        .all()
    )
    db.commit()
    headers = sign_in(client, "admin")
    for _ in range(2):
        response = client.get(PATH, headers=headers)
        assert response.status_code == 200
        result = response.json()["items"]
        assert result[0]["created_at"] == result[1]["created_at"]
        assert [entry["id"] for entry in result[:2]] == sorted(ids, reverse=True)
        assert len({entry["id"] for entry in result}) == len(result)

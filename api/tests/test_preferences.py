from collections.abc import Iterator
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, insert, select

from app.db.domain import users
from app.db.engine import make_engine, make_sync_engine
from app.main import app
from app.notify.queue import enqueue_notification
from app.settings import load_settings

HEADERS = {"Origin": "http://127.0.0.1:3000", "X-CSRF-Protection": "1"}
DEFAULTS = dict.fromkeys(("outbid", "ending_soon", "lost", "unsold", "payment_received"), True)
OPTED_OUT = dict.fromkeys(DEFAULTS, False)
PASSWORD = "Lotline sample account 2026"  # noqa: S105 -- public local fixture.


@pytest.fixture
def accounts() -> Iterator[list[tuple[int, str]]]:
    engine = make_sync_engine(load_settings("api").database_connect_args)
    with engine.begin() as db:
        digest = db.scalar(
            select(users.c.password_hash).where(users.c.email == "demo-bidder@lotline.invalid")
        )
        accounts = []
        for _ in range(2):
            name = uuid4().hex[:16]
            email = f"{name}@lotline.invalid"
            identifier = db.scalar(
                insert(users)
                .values(
                    email=email,
                    display_name=name,
                    password_hash=digest,
                    email_confirmed_at=func.now(),
                )
                .returning(users.c.id)
            )
            accounts.append((identifier, email))
    try:
        yield accounts
    finally:
        with engine.begin() as db:
            db.execute(
                users.delete().where(users.c.id.in_([identifier for identifier, _ in accounts]))
            )
        engine.dispose()


def sign_in(client: TestClient, email: str) -> None:
    assert (
        client.post(
            "/auth/sign-in", json={"email": email, "password": PASSWORD}, headers=HEADERS
        ).status_code
        == 200
    )


async def eligibility(identifier: int, email: str, kinds: list[str]) -> list[bool]:
    engine = make_engine(load_settings("api").database_connect_args)
    try:
        async with engine.connect() as db:
            event = uuid4().hex
            decisions = []
            for kind in kinds:
                queued = await enqueue_notification(
                    db,
                    event_id=event,
                    recipient_key=str(identifier),
                    kind=kind,
                    subject="Preferences test",
                    recipient=email,
                    body="Preferences test",
                    user_id=identifier,
                )
                decisions.append(queued is not None)
            return decisions
    finally:
        await engine.dispose()


def test_preferences_persist_and_control_all_optional_email_kinds(
    accounts: list[tuple[int, str]],
) -> None:
    identifier, email = accounts[0]
    choices = {**OPTED_OUT, "lost": True}
    with TestClient(app, base_url="https://localhost") as client:
        sign_in(client, email)
        assert client.get("/account/settings").json() == DEFAULTS
        saved = client.patch("/account/settings", json=choices, headers=HEADERS)
        assert saved.status_code == 200
        assert saved.json() == choices
    with TestClient(app, base_url="https://localhost") as client:
        sign_in(client, email)
        result = client.get("/account/settings")
        assert result.json() == choices
        assert result.headers["cache-control"] == "no-store"
        assert client.portal.call(eligibility, identifier, email, list(DEFAULTS)) == list(
            choices.values()
        )
        assert client.patch("/account/settings", json=OPTED_OUT, headers=HEADERS).status_code == 200
        assert client.portal.call(eligibility, identifier, email, ["lost"]) == [False]
        assert client.patch("/account/settings", json=DEFAULTS, headers=HEADERS).status_code == 200
        assert client.portal.call(eligibility, identifier, email, list(DEFAULTS)) == [True] * len(
            DEFAULTS
        )


def test_other_account_cannot_be_targeted(accounts: list[tuple[int, str]]) -> None:
    _, owner = accounts[0]
    target, other = accounts[1]
    with TestClient(app, base_url="https://localhost") as client:
        assert client.get("/account/settings").status_code == 401
        assert client.patch("/account/settings", json=OPTED_OUT, headers=HEADERS).status_code == 401
        sign_in(client, other)
        assert client.patch("/account/settings", json=OPTED_OUT, headers=HEADERS).status_code == 200
        sign_in(client, owner)
        for method in ("GET", "PATCH"):
            response = client.request(
                method,
                f"/account/settings?user_id={target}",
                headers=HEADERS,
                json=DEFAULTS if method == "PATCH" else None,
            )
            assert response.status_code in (400, 403, 404, 422)
            assert not DEFAULTS.keys() & response.json().keys()
        response = client.patch(
            "/account/settings", json={**DEFAULTS, "user_id": target}, headers=HEADERS
        )
        assert response.status_code in (400, 403, 404, 422)
        assert not DEFAULTS.keys() & response.json().keys()
        assert client.patch("/account/settings", json=OPTED_OUT).status_code == 403
        assert client.get("/account/settings").json() == DEFAULTS
        sign_in(client, other)
        assert client.get("/account/settings").json() == OPTED_OUT


def test_required_email_stays_eligible_after_attempt_to_disable_it(
    accounts: list[tuple[int, str]],
) -> None:
    identifier, email = accounts[0]
    required = ["won", "sold", "listing_removed", "unpaid_order", "account_access"]
    with TestClient(app, base_url="https://localhost") as client:
        sign_in(client, email)
        assert client.patch("/account/settings", json=OPTED_OUT, headers=HEADERS).status_code == 200
        response = client.patch(
            "/account/settings", json={**OPTED_OUT, "won": False}, headers=HEADERS
        )
        assert response.status_code == 422
        assert client.get("/account/settings").json() == OPTED_OUT
        assert all(client.portal.call(eligibility, identifier, email, required))

from concurrent.futures import ThreadPoolExecutor

from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app.db.domain import watches
from app.db.engine import make_sync_engine
from app.main import app
from app.sample_data.common import BUYER, LIVE, SELLER, SOLD
from app.settings import load_settings

ORIGIN = "https://lotline.example"
CSRF = {"Origin": "http://127.0.0.1:3000", "X-CSRF-Protection": "1"}


def sign_in(client: TestClient, name: str, account: int) -> dict[str, str]:
    response = client.post(
        "/auth/sign-in",
        json={"email": f"demo-{name}@lotline.invalid", "password": "Lotline sample account 2026"},
        headers=CSRF,
    )
    assert response.status_code == 200
    assert response.json()["id"] == account
    return {**CSRF, "X-Watch-Account": str(account)}


def test_watchlist_refuses_signed_out_cross_account_and_unprotected_writes() -> None:
    path = f"/account/watchlist/{LIVE}"
    with TestClient(app, base_url=ORIGIN) as buyer, TestClient(app, base_url=ORIGIN) as seller:
        buyer_headers = sign_in(buyer, "bidder", BUYER)
        assert buyer.put(path, headers=buyer_headers).status_code == 200
        assert seller.get("/account/watchlist").status_code == 401
        assert seller.put(path, headers=buyer_headers).status_code == 401
        seller_headers = sign_in(seller, "seller", SELLER)
        assert seller.delete(path, headers=buyer_headers).status_code == 409
        assert (
            seller.put(
                path, headers={**seller_headers, "Origin": "https://other.example"}
            ).status_code
            == 403
        )
        assert seller.put(f"{path}?user_id={BUYER}", headers=seller_headers).status_code == 422
        assert LIVE not in {
            lot["auction_id"] for lot in seller.get("/account/watchlist").json()["items"]
        }
        result = buyer.get("/account/watchlist")
        assert result.headers["cache-control"] == "no-store"
        assert LIVE in {lot["auction_id"] for lot in result.json()["items"]}


def test_duplicate_writes_are_idempotent_and_latest_confirmed_state_is_persisted() -> None:
    path = f"/account/watchlist/{SOLD}"
    with TestClient(app, base_url=ORIGIN) as client:
        headers = sign_in(client, "seller", SELLER)
        try:
            with ThreadPoolExecutor(max_workers=4) as pool:
                responses = list(pool.map(lambda _: client.put(path, headers=headers), range(4)))
            assert all(response.status_code == 200 for response in responses)
            assert all(
                response.json() == {"auction_id": SOLD, "watching": True} for response in responses
            )
            engine = make_sync_engine(load_settings("api").database_connect_args)
            try:
                with engine.connect() as db:
                    assert (
                        db.scalar(
                            select(func.count())
                            .select_from(watches)
                            .where(watches.c.user_id == SELLER, watches.c.auction_id == SOLD)
                        )
                        == 1
                    )
            finally:
                engine.dispose()
            for _ in range(2):
                response = client.delete(path, headers=headers)
                assert response.status_code == 200
                assert response.json() == {"auction_id": SOLD, "watching": False}
            assert SOLD not in {
                item["auction_id"] for item in client.get("/account/watchlist").json()["items"]
            }
        finally:
            client.delete(path, headers=headers)


def test_watchlist_returns_service_unavailable_when_session_lookup_fails() -> None:
    from unittest.mock import patch

    from sqlalchemy.exc import OperationalError, TimeoutError

    path = f"/account/watchlist/{LIVE}"
    with TestClient(app, base_url=ORIGIN) as client:
        headers = sign_in(client, "bidder", BUYER)
        for failure in (OperationalError(None, None, RuntimeError()), TimeoutError()):
            with patch("app.dependencies.active_account", side_effect=failure):
                responses = (
                    client.get("/account/watchlist"),
                    client.put(path, headers=headers),
                    client.delete(path, headers=headers),
                )
                assert [result.status_code for result in responses] == [503, 503, 503]
                assert all(result.json()["code"] == "database_unavailable" for result in responses)


def test_watchlist_reconciliation_refuses_a_changed_account() -> None:
    with TestClient(app, base_url=ORIGIN) as client:
        headers = sign_in(client, "seller", SELLER)
        confirmed = client.get("/account/watchlist", headers=headers)
        assert confirmed.status_code == 200
        other_account = client.get("/account/watchlist", headers={"X-Watch-Account": str(BUYER)})
        assert other_account.status_code == 409
        assert other_account.json()["code"] == "watch_account_changed"


def test_watch_operation_replay_does_not_undo_a_newer_confirmed_write() -> None:
    from uuid import uuid4

    path = f"/account/watchlist/{SOLD}"
    with TestClient(app, base_url=ORIGIN) as client:
        headers = sign_in(client, "seller", SELLER)
        operation = {**headers, "X-Watch-Operation": str(uuid4())}
        reversal = {**headers, "X-Watch-Operation": str(uuid4())}
        try:
            assert client.put(path, headers=operation).json()["watching"] is True
            assert client.delete(path, headers=reversal).json()["watching"] is False
            assert client.put(path, headers=operation).json()["watching"] is True
            assert client.delete(path, headers=operation).status_code == 409
            assert SOLD not in {
                item["auction_id"] for item in client.get("/account/watchlist").json()["items"]
            }
        finally:
            client.delete(path, headers=headers)

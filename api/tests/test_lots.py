from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError
from sqlalchemy.exc import TimeoutError as PoolTimeout

from app.dependencies import session_for
from app.main import app


def test_public_lot_matches_card_with_ordered_photos() -> None:
    with TestClient(app) as client:
        card = next(
            card
            for card in client.get("/listings").json()["featured"]
            if card["title"] == "1989 Porsche 911 Turbo"
        )
        response = client.get(f"/auctions/{card['auction_id']}")
    assert response.status_code == 200
    lot = response.json()
    assert {field: lot[field] for field in card} == card
    assert lot["photo_urls"] == [
        "/design/placeholders/porsche.svg",
        "/design/placeholders/porsche-wide.svg",
    ]
    assert lot["description"]
    assert lot["starts_at"] < lot["effective_end_at"]
    assert {"seller_id", "email", "maximum_cents"}.isdisjoint(lot)


def test_public_lot_read_distinguishes_missing_from_database_failure() -> None:
    class UnavailableDatabase:
        async def execute(self, *_args: object, **_kwargs: object) -> None:
            raise OperationalError(None, None, RuntimeError("database unavailable"))

    with TestClient(app) as client:
        assert client.get("/auctions/999999999").status_code == 404
        app.dependency_overrides[session_for] = UnavailableDatabase
        try:
            failed = client.get("/auctions/1000005")
        finally:
            del app.dependency_overrides[session_for]
        assert failed.status_code == 503
        assert failed.json()["code"] == "database_unavailable"
        assert client.get("/auctions/1000005").status_code == 200


def test_only_cancelled_lot_includes_its_public_reason() -> None:
    with TestClient(app) as client:
        cancelled = client.get("/auctions/1000002")
        live = client.get("/auctions/1000004")
    assert cancelled.status_code == live.status_code == 200
    assert cancelled.json()["cancellation_reason"] == "Sample ownership review"
    assert live.json()["cancellation_reason"] is None


def test_public_lot_read_reports_database_pool_timeout() -> None:
    class BusyDatabase:
        async def execute(self, *_args: object, **_kwargs: object) -> None:
            raise PoolTimeout("database pool exhausted")

    with TestClient(app, raise_server_exceptions=False) as client:
        app.dependency_overrides[session_for] = BusyDatabase
        try:
            failed = client.get("/auctions/1000005")
        finally:
            del app.dependency_overrides[session_for]
    assert failed.status_code == 503
    assert failed.json()["code"] == "database_unavailable"

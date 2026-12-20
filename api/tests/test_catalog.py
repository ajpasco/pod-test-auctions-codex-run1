from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError

from app.dependencies import session_for
from app.main import app


def test_public_live_catalog_uses_each_lots_own_data() -> None:
    with TestClient(app) as client:
        response = client.get("/listings")
    assert response.status_code == 200
    data = response.json()
    assert data["page"] == 1
    assert data["has_more"]
    cards = {item["title"]: item for item in data["items"]}
    assert len(cards) == 24
    assert {item["status"] for item in cards.values()} == {"live"}
    assert "Sample Porsche 911" not in cards
    for title, image, price, count in (
        ("1989 Porsche 911 Turbo", "porsche", 12_850_000, 47),
        ("Rolex Submariner 5513", "rolex", 510_000, 22),
        ("Eames Lounge Chair and Ottoman in Santos Palisander", "eames", 427_500, 30),
    ):
        card = cards[title]
        assert card["photo_url"] == f"/design/placeholders/{image}.svg"
        assert card["price_cents"] == price
        assert card["bid_count"] == count
        assert any(feature["auction_id"] == card["auction_id"] for feature in data["featured"])
        assert card in data["featured"]


def test_catalog_has_distinct_pages_with_deadline_ties() -> None:
    with TestClient(app) as client:
        responses = [client.get("/listings", params={"page": page}) for page in (1, 2)]
    assert [response.status_code for response in responses] == [200, 200]
    first, second = (response.json() for response in responses)
    assert first["has_more"] is True
    assert second["has_more"] is False
    assert second["featured"] == []
    assert len(first["items"]) == 24
    items = first["items"] + second["items"]
    assert len({item["auction_id"] for item in items}) == len(items)
    assert items == sorted(items, key=lambda item: (item["effective_end_at"], item["auction_id"]))
    assert items[23]["effective_end_at"] == items[24]["effective_end_at"]


def test_catalog_read_failure_recovers_on_retry() -> None:
    class UnavailableDatabase:
        async def execute(self, *_args: object, **_kwargs: object) -> None:
            raise OperationalError(None, None, RuntimeError("database unavailable"))

    app.dependency_overrides[session_for] = UnavailableDatabase
    try:
        with TestClient(app) as client:
            response = client.get("/listings")
    finally:
        del app.dependency_overrides[session_for]
    assert response.status_code == 503
    assert response.json()["code"] == "database_unavailable"
    with TestClient(app) as client:
        assert client.get("/listings").status_code == 200

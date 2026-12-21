from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.exc import OperationalError

from app.db.domain import auction_bidders, auctions, bid_seals, bids, listings, log_entries
from app.db.engine import make_sync_engine
from app.dependencies import session_for
from app.main import app
from app.settings import load_settings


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


def test_catalog_sample_bid_history_reconciles_with_public_totals() -> None:
    with TestClient(app) as client:
        result = client.get("/listings")
    assert result.status_code == 200

    engine = make_sync_engine(load_settings("api").database_connect_args)
    try:
        with engine.connect() as db:
            for card in result.json()["items"]:
                if not card["bid_count"]:
                    continue
                lot_id = card["auction_id"]
                lot = (
                    db.execute(
                        select(auctions.c.leading_bid_id, listings.c.starting_price_cents)
                        .select_from(auctions.join(listings))
                        .where(auctions.c.id == lot_id)
                    )
                    .mappings()
                    .one()
                )
                history = (
                    db.execute(
                        select(bids, auction_bidders.c.bidder_number, bid_seals.c.commitment)
                        .select_from(
                            bids.join(
                                auction_bidders, bids.c.bidder_id == auction_bidders.c.id
                            ).join(bid_seals)
                        )
                        .where(bids.c.auction_id == lot_id)
                        .order_by(bids.c.sequence)
                    )
                    .mappings()
                    .all()
                )
                log = db.execute(
                    select(log_entries.c.kind, log_entries.c.payload)
                    .where(log_entries.c.auction_id == lot_id)
                    .order_by(log_entries.c.sequence)
                ).all()
                assert len(history) == card["bid_count"], card["title"]
                assert log[0].kind == "opened"
                assert log[0].payload["startingPriceCents"] == lot["starting_price_cents"]
                assert len(log) == len(history) + 1
                price = lot["starting_price_cents"]
                maxima: dict[int, int] = {}
                for count, (bid, entry) in enumerate(zip(history, log[1:], strict=True), 1):
                    bidder = bid["bidder_number"]
                    assert entry.kind == "bid_accepted"
                    assert entry.payload == {"bidder": bidder, "seal": bid["commitment"]}
                    minimum = price + (500 if price < 100_000 else 2_500)
                    assert bid["reviewed_minimum_cents"] == minimum
                    assert bid["maximum_cents"] >= minimum
                    assert bid["maximum_cents"] > maxima.get(bidder, 0)
                    maxima[bidder] = bid["maximum_cents"]
                    if len(maxima) > 1:
                        second, first = sorted(maxima.values())
                        price = min(first, second + (500 if second < 100_000 else 2_500))
                    assert bid["accepted_outcome"]["bid_count"] == count
                    assert bid["accepted_outcome"]["price_cents"] == price
                assert lot["leading_bid_id"] == history[-1]["id"]
                assert price == card["price_cents"]
    finally:
        engine.dispose()

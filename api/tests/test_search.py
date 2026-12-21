from collections.abc import AsyncIterator

import pytest
from fastapi import Request
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.dependencies import database_session, session_for
from app.main import app


def test_search_sort_and_page() -> None:
    with TestClient(app) as client:
        for sort in ("ending_soon", "newest", "most_bids", "price_low", "price_high"):
            filters = {"query": "sample live catalog", "sort": sort}
            first = client.get("/listings", params=filters)
            second = client.get("/listings", params={**filters, "page": 2})
            assert first.status_code == second.status_code == 200
            a, b = first.json(), second.json()
            assert a["featured"] == b["featured"] == []
            assert len(a["items"]) == 24 and a["has_more"]
            assert len(b["items"]) == 4 and not b["has_more"]
            items = a["items"] + b["items"]
            assert {lot["auction_id"] for lot in items} == set(range(1_000_100, 1_000_128))
            keys = {
                "ending_soon": [lot["effective_end_at"] for lot in items],
                "newest": [-int(1_000_108 <= lot["auction_id"] < 1_000_118) for lot in items],
                "most_bids": [-lot["bid_count"] for lot in items],
                "price_low": [lot["price_cents"] for lot in items],
                "price_high": [-lot["price_cents"] for lot in items],
            }
            assert keys[sort] == sorted(keys[sort])
            if sort != "newest":
                assert list(zip(keys[sort], [lot["auction_id"] for lot in items], strict=True)) == (
                    sorted(zip(keys[sort], [lot["auction_id"] for lot in items], strict=True))
                )

        for query in ("Porsche Turbo", "Cars 1000106", "Portland Oregon"):
            result = client.get("/listings", params={"query": query})
            assert result.status_code == 200
            assert [lot["auction_id"] for lot in result.json()["items"]] == [1_000_106]
        result = client.get(
            "/listings",
            params={"category": "Watches", "min_price_cents": 365_000, "max_price_cents": 365_000},
        )
        assert result.status_code == 200
        assert [lot["title"] for lot in result.json()["items"]] == ["Omega Speedmaster Professional"]
        for view, statuses in (("scheduled", {"scheduled"}), ("closed", {"sold", "unsold"})):
            result = client.get("/listings", params={"view": view})
            assert result.status_code == 200
            assert {lot["status"] for lot in result.json()["items"]} == statuses
            assert result.json()["featured"] == []


@pytest.mark.parametrize(
    ("params", "field"),
    [
        ({"query": "x" * 101}, "query"),
        ({"min_price_cents": -1}, "min_price_cents"),
        ({"max_price_cents": 100_000_000_000}, "max_price_cents"),
        ({"min_price_cents": 300, "max_price_cents": 200}, "max_price_cents"),
    ],
)
def test_invalid_search_fields(params: dict[str, str | int], field: str) -> None:
    with TestClient(app) as client:
        response = client.get("/listings", params=params)
    assert response.status_code == 422
    assert response.json()["field"] == field


def test_ending_soon_includes_exactly_one_hour_and_excludes_ended_lots() -> None:
    async def fixed_deadlines(request: Request) -> AsyncIterator[AsyncSession]:
        async with database_session(request) as session:
            await session.execute(
                text(
                    """
                    UPDATE auctions SET effective_end_at = now() + CASE id
                      WHEN 1000102 THEN interval '1 hour'
                      WHEN 1000103 THEN interval '1 hour 1 microsecond'
                      ELSE interval '0 seconds'
                    END, ends_at = now() - interval '1 microsecond'
                    WHERE id IN (1000102, 1000103, 1000104)
                    """
                )
            )
            yield session

    app.dependency_overrides[session_for] = fixed_deadlines
    try:
        with TestClient(app) as client:
            result = client.get("/listings", params={"view": "ending_soon"})
    finally:
        del app.dependency_overrides[session_for]
    assert result.status_code == 200
    ids = {lot["auction_id"] for lot in result.json()["items"]}
    assert 1_000_102 in ids
    assert ids.isdisjoint({1_000_103, 1_000_104})


def test_search_uses_public_auction_number_when_listing_id_differs() -> None:
    async def distinct_listing(request: Request) -> AsyncIterator[AsyncSession]:
        async with database_session(request) as session:
            await session.execute(
                text(
                    """
                    INSERT INTO listings (
                        id, title, description, category, starting_price_cents, duration_days
                    ) VALUES (9000106, 'Red sports car', 'Restored in 1989', 'Cars', 100, 1)
                    """
                )
            )
            await session.execute(
                text("UPDATE auctions SET listing_id = 9000106 WHERE id = 1000106")
            )
            yield session

    app.dependency_overrides[session_for] = distinct_listing
    try:
        with TestClient(app) as client:
            for query in ("1000106", "Cars #1000106", "1989 restored"):
                result = client.get("/listings", params={"query": query})
                assert result.status_code == 200
                assert [(lot["auction_id"], lot["title"]) for lot in result.json()["items"]] == [
                    (1_000_106, "Red sports car")
                ]
            for query in ("9000106", "Cameras 1000106"):
                result = client.get("/listings", params={"query": query})
                assert result.status_code == 200
                assert result.json()["items"] == []
    finally:
        del app.dependency_overrides[session_for]


def test_newest_breaks_creation_time_ties_by_public_auction_id_across_pages() -> None:
    async def identical_creation_times(request: Request) -> AsyncIterator[AsyncSession]:
        async with database_session(request) as session:
            await session.execute(
                text("UPDATE auctions SET created_at = now() WHERE id BETWEEN 1000100 AND 1000127")
            )
            yield session

    app.dependency_overrides[session_for] = identical_creation_times
    try:
        with TestClient(app) as client:
            filters = {"query": "sample live catalog", "sort": "newest"}
            for page, expected in (
                (1, range(1_000_100, 1_000_124)),
                (2, range(1_000_124, 1_000_128)),
            ):
                result = client.get("/listings", params={**filters, "page": page})
                assert result.status_code == 200
                assert [lot["auction_id"] for lot in result.json()["items"]] == list(expected)
    finally:
        del app.dependency_overrides[session_for]


@pytest.mark.parametrize("sort", ["newest", "most_bids", "price_low", "price_high"])
def test_sort_only_keeps_featured_and_preserves_grid_order(sort: str) -> None:
    with TestClient(app) as client:
        live = client.get("/listings").json()
        # A zero minimum disables the carousel without excluding any live lots.
        filtered = client.get("/listings", params={"sort": sort, "min_price_cents": 0}).json()
        first = client.get("/listings", params={"sort": sort}).json()
        second = client.get("/listings", params={"sort": sort, "page": 2}).json()

    assert live["featured"]
    assert first["featured"] == live["featured"]
    assert first["items"] == filtered["items"]
    assert first["has_more"]
    assert second["featured"] == []
    assert {lot["auction_id"] for lot in first["items"]}.isdisjoint(
        lot["auction_id"] for lot in second["items"]
    )


def test_camera_example_matches_hasselblad_with_category_and_price() -> None:
    with TestClient(app) as client:
        response = client.get(
            "/listings",
            params={"query": "camera", "category": "Cameras", "max_price_cents": 260_000},
        )

    assert response.status_code == 200
    results = response.json()
    assert results["featured"] == []
    assert any(
        item["title"] == "Hasselblad 500C/M" and item["price_cents"] == 242_500
        for item in results["items"]
    )


@pytest.mark.parametrize("query", ["1000101", "Lot 1000101", "lot #1000101", "Cameras Lot 1000101"])
def test_search_matches_the_displayed_lot_label(query: str) -> None:
    with TestClient(app) as client:
        response = client.get("/listings", params={"query": query})

    assert response.status_code == 200
    assert [item["auction_id"] for item in response.json()["items"]] == [1_000_101]


def test_explicit_lot_label_requires_the_public_auction_number() -> None:
    with TestClient(app) as client:
        for query in ("Lot 1989", "Porsche Lot #1989"):
            response = client.get("/listings", params={"query": query})
            assert response.status_code == 200
            assert response.json()["items"] == []
        for query in ("Porsche Lot #1000106", "Porsche 1989"):
            response = client.get("/listings", params={"query": query})
            assert response.status_code == 200
            assert [item["auction_id"] for item in response.json()["items"]] == [1_000_106]

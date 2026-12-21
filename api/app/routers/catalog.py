from typing import Annotated

from fastapi import Query
from sqlalchemy.exc import OperationalError

from app.auctions.catalog import read_catalog
from app.auctions.search import CatalogSearch, CatalogSort, CatalogView
from app.dependencies import Database
from app.errors import ApiError, Problem
from app.routers.listings import Category, PublicLotCard, PublicLotPage
from app.routers.stubs import feature_router

router = feature_router("listings")


@router.get(
    "/listings",
    operation_id="browseListings",
    responses={422: {"model": Problem}, 503: {"model": Problem}},
)
async def browse(
    session: Database,
    query: Annotated[str | None, Query(max_length=100)] = None,
    category: Category | None = None,
    view: CatalogView = "live",
    sort: CatalogSort = "ending_soon",
    min_price_cents: Annotated[int | None, Query(ge=0, le=99_999_999_999)] = None,
    max_price_cents: Annotated[int | None, Query(ge=0, le=99_999_999_999)] = None,
    page: Annotated[int, Query(ge=1, le=2_147_483_647)] = 1,
) -> PublicLotPage:
    if (
        min_price_cents is not None
        and max_price_cents is not None
        and max_price_cents < min_price_cents
    ):
        raise ApiError(422, "reversed_price_bounds", "max_price_cents")
    search = CatalogSearch(
        view, sort, (query or "").strip(), category, min_price_cents, max_price_cents
    )
    try:
        items, featured, has_more = await read_catalog(session, page, search)
    except OperationalError:
        raise ApiError(503, "database_unavailable") from None
    return PublicLotPage(
        items=[PublicLotCard.model_validate(row) for row in items],
        featured=[PublicLotCard.model_validate(row) for row in featured],
        page=page,
        has_more=has_more,
    )

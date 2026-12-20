from datetime import datetime
from typing import Annotated, Literal

from fastapi import Query
from pydantic import BaseModel, Field

from app.auctions.public import PAGE_SIZE, live_cards
from app.dependencies import Database
from app.routers.stubs import feature_router, unavailable

router = feature_router("listings")

Category = Literal["Cars", "Watches", "Furniture", "Cameras", "Audio", "Other"]
AuctionStatus = Literal["scheduled", "live", "sold", "unsold", "cancelled"]
CatalogView = Literal["live", "ending_soon", "scheduled", "closed"]
CatalogSort = Literal["ending_soon", "newest", "most_bids", "price_low", "price_high"]


class PublicLotCard(BaseModel):
    auction_id: int
    title: str
    category: Category
    status: AuctionStatus
    price_cents: int
    bid_count: int
    effective_end_at: datetime
    photo_url: str | None


class PublicLotPage(BaseModel):
    items: list[PublicLotCard]
    page: int
    has_more: bool


class ListingInput(BaseModel):
    title: str = Field(min_length=1, max_length=80)
    description: str = Field(min_length=1, max_length=2000)
    category: Category
    starting_price_cents: int = Field(ge=100, le=1_000_000)
    duration_days: Literal[1, 3, 5, 7]
    starts_at: datetime | None
    photo_ids: list[int] = Field(min_length=1, max_length=8)


class PrivateListing(ListingInput):
    id: int
    revision: int
    auction_id: int | None
    status: AuctionStatus | None
    order_id: int | None


class PhotoUpload(BaseModel):
    content_type: Literal["image/jpeg", "image/png", "image/heic"]
    bytes: int = Field(ge=1, le=10_000_000)


class PrivatePhotoUpload(BaseModel):
    photo_id: int
    upload_url: str
    expires_at: datetime


@router.get("/listings", operation_id="browseListings")
async def browse(
    db: Database,
    query: Annotated[str | None, Query(max_length=100)] = None,
    category: Category | None = None,
    view: CatalogView = "live",
    sort: CatalogSort = "ending_soon",
    min_price_cents: Annotated[int | None, Query(ge=0, le=99_999_999_999)] = None,
    max_price_cents: Annotated[int | None, Query(ge=0, le=99_999_999_999)] = None,
    page: Annotated[int, Query(ge=1)] = 1,
) -> PublicLotPage:
    if (
        query is not None
        or category is not None
        or view != "live"
        or sort != "ending_soon"
        or min_price_cents is not None
        or max_price_cents is not None
    ):
        unavailable()
    if (page - 1) * PAGE_SIZE > 2**63 - 1:
        return PublicLotPage(items=[], page=page, has_more=False)
    cards = await live_cards(db, page)
    return PublicLotPage(
        items=[PublicLotCard.model_validate(dict(card)) for card in cards[:PAGE_SIZE]],
        page=page,
        has_more=len(cards) > PAGE_SIZE,
    )


@router.get("/seller/listings", operation_id="getMyListings")
async def my_listings() -> list[PrivateListing]:
    unavailable()


@router.post("/seller/listings", operation_id="createListing")
async def create_listing(_input: ListingInput) -> PrivateListing:
    unavailable()


@router.get("/seller/listings/{listing_id}", operation_id="getMyListing")
async def my_listing(listing_id: int) -> PrivateListing:
    unavailable()


@router.patch("/seller/listings/{listing_id}", operation_id="editListing")
async def edit_listing(listing_id: int, _input: ListingInput) -> PrivateListing:
    unavailable()


@router.post("/seller/listings/{listing_id}/publish", operation_id="publishListing")
async def publish_listing(listing_id: int) -> PrivateListing:
    unavailable()


@router.post("/seller/listings/{listing_id}/cancel", operation_id="cancelListing")
async def cancel_listing(listing_id: int) -> PrivateListing:
    unavailable()


@router.post("/seller/listings/{listing_id}/photos", operation_id="preparePhotoUpload")
async def prepare_photo_upload(listing_id: int, _input: PhotoUpload) -> PrivatePhotoUpload:
    unavailable()

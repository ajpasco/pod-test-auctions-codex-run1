from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.dependencies import ConfirmedAccount
from app.errors import Problem
from app.routers.stubs import feature_router, unavailable

router = feature_router("listings")

Category = Literal["Cars", "Watches", "Furniture", "Cameras", "Audio", "Other"]
AuctionStatus = Literal["scheduled", "live", "sold", "unsold", "cancelled"]


class PublicLotCard(BaseModel):
    auction_id: int
    title: str
    category: Category
    status: AuctionStatus
    price_cents: int
    bid_count: int
    starts_at: datetime
    effective_end_at: datetime
    photo_url: str | None


class PublicLotPage(BaseModel):
    items: list[PublicLotCard]
    page: int
    has_more: bool
    featured: list[PublicLotCard] = Field(default_factory=list)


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


@router.get("/seller/listings", operation_id="getMyListings")
async def my_listings() -> list[PrivateListing]:
    unavailable()


@router.post(
    "/seller/listings",
    operation_id="createListing",
    responses={401: {"model": Problem}, 403: {"model": Problem}},
)
async def create_listing(_input: ListingInput, _account: ConfirmedAccount) -> PrivateListing:
    unavailable()


@router.get("/seller/listings/{listing_id}", operation_id="getMyListing")
async def my_listing(listing_id: int) -> PrivateListing:
    unavailable()


@router.patch("/seller/listings/{listing_id}", operation_id="editListing")
async def edit_listing(listing_id: int, _input: ListingInput) -> PrivateListing:
    unavailable()


@router.post(
    "/seller/listings/{listing_id}/publish",
    operation_id="publishListing",
    responses={401: {"model": Problem}, 403: {"model": Problem}},
)
async def publish_listing(listing_id: int, _account: ConfirmedAccount) -> PrivateListing:
    unavailable()


@router.post("/seller/listings/{listing_id}/cancel", operation_id="cancelListing")
async def cancel_listing(listing_id: int) -> PrivateListing:
    unavailable()


@router.post(
    "/seller/listings/{listing_id}/photos",
    operation_id="preparePhotoUpload",
    responses={401: {"model": Problem}, 403: {"model": Problem}},
)
async def prepare_photo_upload(
    listing_id: int, _input: PhotoUpload, _account: ConfirmedAccount
) -> PrivatePhotoUpload:
    unavailable()

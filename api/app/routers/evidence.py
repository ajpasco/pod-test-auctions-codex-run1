from datetime import datetime
from typing import Annotated, Literal

from fastapi import Path
from pydantic import BaseModel, Field, RootModel

from app.dependencies import Database
from app.errors import Problem
from app.log.entries import read_public_log
from app.routers.stubs import feature_router, unavailable

router = feature_router("verification")


class LogEntry(BaseModel):
    lot: int
    sequence: int
    at: str
    previous_fingerprint: str = Field(alias="previousFingerprint")
    fingerprint: str


class Opening(BaseModel):
    seller: int
    starting_price_cents: int = Field(alias="startingPriceCents")
    effective_end_at: str = Field(alias="effectiveEnd")


class OpenedEntry(LogEntry):
    kind: Literal["opened"]
    payload: Opening


class SealedBid(BaseModel):
    bidder: int
    seal: str


class SealedBidEntry(LogEntry):
    kind: Literal["bid_accepted"]
    payload: SealedBid


class Extension(BaseModel):
    effective_end_at: str = Field(alias="effectiveEnd")


class ExtendedEntry(LogEntry):
    kind: Literal["extended"]
    payload: Extension


class CloseOutcome(BaseModel):
    winner: int | None
    final_price_cents: int | None = Field(alias="finalPriceCents")


class ClosedEntry(LogEntry):
    kind: Literal["closed"]
    payload: CloseOutcome


class Cancellation(BaseModel):
    reason: str


class CancelledEntry(LogEntry):
    kind: Literal["cancelled"]
    payload: Cancellation


class ListingUpdate(BaseModel):
    listing_revision: int = Field(alias="listingRevision")


class ListingUpdatedEntry(LogEntry):
    kind: Literal["listing_updated"]
    payload: ListingUpdate


class SoldBidReveal(BaseModel):
    bid_sequence: int = Field(alias="bidSequence")
    revealed_maximum_cents: int = Field(alias="maximumCents")
    revealed_salt: str = Field(alias="salt")


class SoldRevealEntry(LogEntry):
    kind: Literal["revealed"]
    payload: SoldBidReveal


SealedEntry = (
    OpenedEntry | SealedBidEntry | ExtendedEntry | ClosedEntry | CancelledEntry | ListingUpdatedEntry
)


class LogHeader(BaseModel):
    version: Literal[1]
    lot: int
    title: str
    final_fingerprint: str | None = Field(alias="finalFingerprint")


class SealedLog(LogHeader):
    status: Literal["Scheduled", "Live", "Unsold", "Cancelled"]
    entries: list[Annotated[SealedEntry, Field(discriminator="kind")]]


class SoldLog(LogHeader):
    status: Literal["Sold"]
    entries: list[Annotated[SealedEntry | SoldRevealEntry, Field(discriminator="kind")]]


class PublicLog(RootModel[Annotated[SealedLog | SoldLog, Field(discriminator="status")]]):
    pass


class PublicReceipt(BaseModel):
    receipt_code: str
    entry: SealedBidEntry
    effective_end_at: datetime


class PublicPublication(BaseModel):
    auction_id: int
    fingerprint: str
    status: Literal["pending", "published", "mismatch"]
    publication_url: str | None


@router.get(
    "/auctions/{auction_id}/log",
    operation_id="getAuctionLog",
    responses={404: {"model": Problem, "description": "Auction not found"}},
)
async def auction_log(auction_id: int, db: Database) -> PublicLog:
    return PublicLog.model_validate(await read_public_log(db, auction_id))


@router.get(
    "/auctions/{auction_id}/log.json",
    operation_id="downloadAuctionLog",
    responses={404: {"model": Problem, "description": "Auction not found"}},
)
async def download_log(auction_id: int, db: Database) -> PublicLog:
    return await auction_log(auction_id, db)


@router.get("/receipts/{receipt_code}", operation_id="getReceipt")
async def receipt(
    receipt_code: Annotated[str, Path(pattern=r"^\d{1,20}-[0-9A-Fa-f]{12}$")],
) -> PublicReceipt:
    unavailable()


@router.get("/account/receipts", operation_id="getMyReceipts")
async def my_receipts() -> list[PublicReceipt]:
    unavailable()


@router.get("/auctions/{auction_id}/publication", operation_id="getPublication")
async def publication(auction_id: int) -> PublicPublication:
    unavailable()

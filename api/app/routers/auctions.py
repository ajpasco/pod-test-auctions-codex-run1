from datetime import datetime
from typing import Literal
from uuid import UUID

from fastapi import WebSocket
from pydantic import BaseModel, Field
from sqlalchemy.exc import OperationalError
from sqlalchemy.exc import TimeoutError as PoolTimeout

from app.auctions.public import public_lot
from app.dependencies import ConfirmedAccount, Database
from app.errors import ApiError, Problem
from app.routers.listings import PublicLotCard
from app.routers.stubs import feature_router, unavailable

router = feature_router("auctions")


class PublicAuction(PublicLotCard):
    description: str
    published_from_draft: bool
    seller_display_name: str | None
    photo_urls: list[str]
    starts_at: datetime
    closed_at: datetime | None
    cancellation_reason: str | None
    observed_at: datetime
    revision: int
    minimum_cents: int | None
    winner_pseudonym: str | None


class BidInput(BaseModel):
    submission_id: UUID
    maximum_cents: int = Field(gt=0, le=99_999_999_999)
    reviewed_minimum_cents: int = Field(gt=0, le=99_999_999_999)
    reviewed_revision: int = Field(ge=1)


class PrivatePosition(BaseModel):
    auction_id: int
    maximum_cents: int
    position: Literal["leading", "outbid", "won", "lost", "cancelled"]
    auction_revision: int


class PrivateBid(PrivatePosition):
    receipt_code: str
    accepted_at: datetime
    price_cents: int
    bid_count: int
    effective_end_at: datetime


class PrivateSocketTicket(BaseModel):
    ticket: str
    expires_at: datetime


@router.get(
    "/auctions/{auction_id}",
    operation_id="getAuction",
    responses={404: {"model": Problem}, 503: {"model": Problem}},
)
async def auction(auction_id: int, db: Database) -> PublicAuction:
    if 0 < auction_id <= 2**63 - 1:
        try:
            lot = await public_lot(db, auction_id)
        except OperationalError, PoolTimeout:
            raise ApiError(503, "database_unavailable") from None
        if lot is not None:
            return PublicAuction.model_validate(lot)
    raise ApiError(404, "not_found")


@router.get("/auctions/{auction_id}/position", operation_id="getBidPosition")
async def position(auction_id: int) -> PrivatePosition:
    unavailable()


@router.post(
    "/auctions/{auction_id}/bids",
    operation_id="submitBid",
    responses={401: {"model": Problem}, 403: {"model": Problem}},
)
async def submit_bid(auction_id: int, _input: BidInput, _account: ConfirmedAccount) -> PrivateBid:
    unavailable()


@router.get("/account/bids", operation_id="getMyBids")
async def my_bids() -> list[PrivatePosition]:
    unavailable()


@router.post("/auctions/{auction_id}/socket-ticket", operation_id="issueSocketTicket")
async def socket_ticket(auction_id: int) -> PrivateSocketTicket:
    unavailable()


@router.websocket("/ws/auctions/{auction_id}")
async def public_updates(socket: WebSocket, auction_id: int) -> None:
    await socket.close(code=1008, reason="feature_unavailable")


@router.websocket("/ws/auctions/{auction_id}/private")
async def private_updates(socket: WebSocket, auction_id: int) -> None:
    await socket.close(code=1008, reason="feature_unavailable")

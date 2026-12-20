from collections.abc import Sequence

from sqlalchemy import RowMapping, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.domain import auctions, listing_photos, listings

PAGE_SIZE = 24
_auction_listing = auctions.join(listings, auctions.c.listing_id == listings.c.id)
_photos = (
    select(listing_photos.c.public_key)
    .where(
        listing_photos.c.listing_id == listings.c.id,
        listing_photos.c.status == "ready",
        listing_photos.c.public_key.is_not(None),
    )
    .order_by(listing_photos.c.position)
)
_card_fields = (
    auctions.c.id.label("auction_id"),
    listings.c.title,
    listings.c.category,
    auctions.c.status,
    auctions.c.current_price_cents.label("price_cents"),
    auctions.c.bid_count,
    auctions.c.effective_end_at,
    _photos.limit(1).scalar_subquery().label("photo_url"),
)


async def live_cards(db: AsyncSession, page: int) -> Sequence[RowMapping]:
    result = await db.execute(
        select(*_card_fields)
        .select_from(_auction_listing)
        .where(auctions.c.status == "live", auctions.c.effective_end_at > func.now())
        .order_by(auctions.c.effective_end_at, auctions.c.id)
        .limit(PAGE_SIZE + 1)
        .offset((page - 1) * PAGE_SIZE)
    )
    return result.mappings().all()


async def public_lot(db: AsyncSession, auction_id: int) -> dict[str, object] | None:
    result = await db.execute(
        select(
            *_card_fields,
            listings.c.description,
            auctions.c.starts_at,
            auctions.c.revision,
            listings.c.id.label("listing_id"),
            func.now().label("observed_at"),
        )
        .select_from(_auction_listing)
        .where(auctions.c.id == auction_id)
    )
    lot = result.mappings().one_or_none()
    if lot is None:
        return None
    photos = await db.scalars(_photos.where(listings.c.id == lot["listing_id"]))
    live = lot["status"] == "live" and lot["effective_end_at"] > lot["observed_at"]
    minimum = lot["price_cents"] if live and lot["bid_count"] == 0 else None
    return {**lot, "photo_urls": list(photos), "minimum_cents": minimum, "winner_pseudonym": None}

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.domain import (
    auctions,
    listing_photos,
    listing_publications,
    listings,
    log_entries,
    users,
)

_auction_listing = auctions.join(listings, auctions.c.listing_id == listings.c.id)
_photos = (
    select(listing_photos.c.public_key)
    .where(
        listing_photos.c.listing_id == listings.c.id,
        listing_photos.c.status == "ready",
        listing_photos.c.public_key.is_not(None),
    )
    .correlate(listings)
    .order_by(listing_photos.c.position)
)
_cancellation_reason = (
    select(log_entries.c.payload["reason"].as_string())
    .where(
        log_entries.c.auction_id == auctions.c.id,
        log_entries.c.kind == "cancelled",
        auctions.c.status == "cancelled",
    )
    .correlate(auctions)
    .order_by(log_entries.c.sequence.desc())
    .limit(1)
    .scalar_subquery()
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


async def public_lot(db: AsyncSession, auction_id: int) -> dict[str, object] | None:
    result = await db.execute(
        select(
            *_card_fields,
            listings.c.description,
            listing_publications.c.listing_id.is_not(None).label("published_from_draft"),
            users.c.display_name.label("seller_display_name"),
            auctions.c.starts_at,
            auctions.c.revision,
            auctions.c.closed_at,
            _cancellation_reason.label("cancellation_reason"),
            func.array(_photos.scalar_subquery()).label("photo_urls"),
            func.now().label("observed_at"),
        )
        .select_from(
            _auction_listing.outerjoin(listing_publications).outerjoin(
                users,
                (users.c.id == listings.c.seller_id)
                & listing_publications.c.listing_id.is_not(None),
            )
        )
        .where(auctions.c.id == auction_id)
    )
    lot = result.mappings().one_or_none()
    if lot is None:
        return None
    return {**lot, "minimum_cents": None, "winner_pseudonym": None}

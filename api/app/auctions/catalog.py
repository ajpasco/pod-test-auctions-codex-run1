from sqlalchemy import func, literal, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.domain import auctions, listing_photos, listings

PAGE_SIZE = 24
FEATURED_SIZE = 3


async def read_catalog(
    session: AsyncSession, page: int
) -> tuple[list[dict[str, object]], list[dict[str, object]], bool]:
    cover_photo = (
        select(listing_photos.c.public_key)
        .where(
            listing_photos.c.listing_id == listings.c.id,
            listing_photos.c.status == "ready",
            listing_photos.c.public_key.is_not(None),
        )
        .order_by(listing_photos.c.position)
        .limit(1)
        .scalar_subquery()
    )
    live = (
        select(
            auctions.c.id.label("auction_id"),
            listings.c.title,
            listings.c.category,
            auctions.c.status,
            auctions.c.current_price_cents.label("price_cents"),
            auctions.c.bid_count,
            auctions.c.effective_end_at,
            cover_photo.label("photo_url"),
        )
        .select_from(auctions.join(listings, auctions.c.listing_id == listings.c.id))
        .where(
            auctions.c.status == "live",
            auctions.c.starts_at <= func.now(),
            auctions.c.effective_end_at > func.now(),
            listings.c.removed_at.is_(None),
        )
    )
    page_rows = (
        live.add_columns(literal(False).label("featured"))
        .order_by(auctions.c.effective_end_at, auctions.c.id)
        .offset((page - 1) * PAGE_SIZE)
        .limit(PAGE_SIZE + 1)
        .subquery()
    )
    query = select(page_rows)
    if page == 1:
        featured_rows = (
            live.add_columns(literal(True).label("featured"))
            .where(cover_photo.is_not(None))
            .order_by(auctions.c.current_price_cents.desc(), auctions.c.id)
            .limit(FEATURED_SIZE)
            .subquery()
        )
        # A single statement uses one MVCC snapshot for the grid and carousel.
        statement = query.union_all(select(featured_rows)).subquery()
        query = select(statement)
    rows = (await session.execute(query)).mappings().all()
    items = sorted(
        (row for row in rows if not row["featured"]),
        key=lambda row: (row["effective_end_at"], row["auction_id"]),
    )
    featured = sorted(
        (row for row in rows if row["featured"]),
        key=lambda row: (-row["price_cents"], row["auction_id"]),
    )
    return (
        [dict(row) for row in items[:PAGE_SIZE]],
        [dict(row) for row in featured],
        len(items) > PAGE_SIZE,
    )

from sqlalchemy import asc, desc, literal, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auctions.search import SORT_ORDER, CatalogSearch
from app.db.domain import auctions, listing_photos, listings

PAGE_SIZE = 24
FEATURED_SIZE = 3


async def read_catalog(
    session: AsyncSession, page: int, search: CatalogSearch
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
    matching = (
        select(
            auctions.c.id.label("auction_id"),
            listings.c.title,
            listings.c.category,
            auctions.c.status,
            auctions.c.current_price_cents.label("price_cents"),
            auctions.c.bid_count,
            auctions.c.starts_at,
            auctions.c.effective_end_at,
            cover_photo.label("photo_url"),
        )
        .select_from(auctions.join(listings, auctions.c.listing_id == listings.c.id))
        .where(*search.conditions())
    )
    sort_column, descending = SORT_ORDER[search.sort]
    order = desc if descending else asc
    page_rows = (
        matching.add_columns(literal(False).label("featured"))
        .order_by(order(sort_column), auctions.c.id)
        .offset((page - 1) * PAGE_SIZE)
        .limit(PAGE_SIZE + 1)
    )
    if page != 1 or not search.is_unfiltered_live():
        rows = (await session.execute(page_rows)).mappings().all()
        return [dict(row) for row in rows[:PAGE_SIZE]], [], len(rows) > PAGE_SIZE

    featured_rows = (
        matching.add_columns(literal(True).label("featured"), sort_column.label("sort_value"))
        .where(cover_photo.is_not(None))
        .order_by(auctions.c.current_price_cents.desc(), auctions.c.id)
        .limit(FEATURED_SIZE)
        .subquery()
    )
    # A single statement uses one MVCC snapshot for the grid and carousel.
    grid = page_rows.add_columns(sort_column.label("sort_value")).subquery()
    statement = select(grid).union_all(select(featured_rows)).subquery()
    query = select(statement).order_by(order(statement.c.sort_value), statement.c.auction_id)
    rows = (await session.execute(query)).mappings().all()
    items = [row for row in rows if not row["featured"]]
    featured = sorted(
        (row for row in rows if row["featured"]),
        key=lambda row: (-row["price_cents"], row["auction_id"]),
    )
    return (
        [dict(row) for row in items[:PAGE_SIZE]],
        [dict(row) for row in featured],
        len(items) > PAGE_SIZE,
    )

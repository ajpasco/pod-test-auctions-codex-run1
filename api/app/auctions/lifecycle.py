from datetime import datetime

from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.domain import auctions
from app.log.entries import append_opening


async def database_now(db: AsyncSession) -> datetime:
    now: datetime = (await db.execute(select(func.clock_timestamp()))).scalar_one()
    return now


async def open_auction(
    db: AsyncSession,
    auction_id: int,
    at: datetime,
    seller: int,
    starting_price_cents: int,
    effective_end_at: datetime,
) -> None:
    """Record the opening of a newly inserted or locked auction."""
    await append_opening(db, auction_id, at, seller, starting_price_cents, effective_end_at)
    await db.execute(select(func.pg_notify("lotline_auction_revisions", str(auction_id))))


async def activate_auction(
    db: AsyncSession,
    auction_id: int,
    now: datetime,
    seller: int,
    starting_price_cents: int,
    effective_end_at: datetime,
) -> None:
    await db.execute(
        update(auctions)
        .where(auctions.c.id == auction_id)
        .values(status="live", revision=auctions.c.revision + 1)
    )
    await open_auction(db, auction_id, now, seller, starting_price_cents, effective_end_at)

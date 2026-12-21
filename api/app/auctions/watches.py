from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.auctions.catalog import lot_cards
from app.db.domain import auctions, watches


async def watched_lots(db: AsyncSession, account_id: int) -> list[dict[str, object]]:
    result = await db.execute(
        lot_cards()
        .join(watches, watches.c.auction_id == auctions.c.id)
        .where(watches.c.user_id == account_id)
        .order_by(watches.c.created_at.desc(), auctions.c.id)
    )
    return [dict(row) for row in result.mappings()]


async def set_watch(db: AsyncSession, account_id: int, auction_id: int, watching: bool) -> bool:
    if not 0 < auction_id <= 2**63 - 1:
        return False

    if watching:
        lot = await db.scalar(select(auctions.c.id).where(auctions.c.id == auction_id))
        if lot is None:
            return False
        await db.execute(
            insert(watches)
            .values(user_id=account_id, auction_id=auction_id)
            .on_conflict_do_nothing(index_elements=[watches.c.user_id, watches.c.auction_id])
        )
    else:
        await db.execute(
            delete(watches).where(
                watches.c.user_id == account_id, watches.c.auction_id == auction_id
            )
        )

    await db.commit()
    return True

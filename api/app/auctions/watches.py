from uuid import UUID

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.auctions.catalog import lot_cards
from app.db.domain import auctions, watch_operations, watches


class WatchOperationConflict(Exception):
    pass


async def watched_lots(db: AsyncSession, account_id: int) -> list[dict[str, object]]:
    result = await db.execute(
        lot_cards()
        .join(watches, watches.c.auction_id == auctions.c.id)
        .where(watches.c.user_id == account_id)
        .order_by(watches.c.created_at.desc(), auctions.c.id)
    )
    return [dict(row) for row in result.mappings()]


async def set_watch(
    db: AsyncSession,
    account_id: int,
    auction_id: int,
    watching: bool,
    operation_id: UUID | None = None,
) -> bool:
    if not 0 < auction_id <= 2**63 - 1:
        return False

    if operation_id is not None:
        # The unique insert waits for an in-flight copy. Its receipt and the
        # watch row commit together, so a replay never re-applies an old intent.
        claimed = await db.scalar(
            insert(watch_operations)
            .values(
                user_id=account_id,
                operation_id=operation_id,
                auction_id=auction_id,
                watching=watching,
            )
            .on_conflict_do_nothing()
            .returning(watch_operations.c.operation_id)
        )
        if claimed is None:
            original = (
                await db.execute(
                    select(watch_operations.c.auction_id, watch_operations.c.watching).where(
                        watch_operations.c.user_id == account_id,
                        watch_operations.c.operation_id == operation_id,
                    )
                )
            ).one()
            if (original.auction_id, original.watching) != (auction_id, watching):
                raise WatchOperationConflict
            return True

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

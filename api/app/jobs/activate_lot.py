import asyncio

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession

from app.auctions.lifecycle import activate_auction, database_now
from app.db.domain import auctions


async def activate_due_lots(engine: AsyncEngine) -> None:
    # Scheduled rows are durable work. Concurrent workers skip claims held by other replicas.
    async with AsyncSession(engine) as db, db.begin():
        lot = auctions.c
        due = (
            await db.execute(
                select(
                    lot.id,
                    lot.starts_at,
                    lot.effective_end_at,
                    lot.seller_pseudonym,
                    lot.current_price_cents,
                )
                .where(
                    lot.status == "scheduled",
                    lot.starts_at <= func.statement_timestamp(),
                    lot.effective_end_at > func.statement_timestamp(),
                )
                .order_by(lot.starts_at, lot.id)
                .limit(50)
                .with_for_update(skip_locked=True)
            )
        ).all()
        if due:
            now = await database_now(db)
            for row in due:
                if row.starts_at <= now < row.effective_end_at:
                    await activate_auction(
                        db,
                        row.id,
                        now,
                        int(row.seller_pseudonym),
                        row.current_price_cents,
                        row.effective_end_at,
                    )


async def scan_scheduled_lots(engine: AsyncEngine) -> None:
    while True:
        await activate_due_lots(engine)
        await asyncio.sleep(0.25)

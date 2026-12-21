from sqlalchemy.ext.asyncio import AsyncConnection

from app.db.domain import admin_actions


async def append_admin_action(
    db: AsyncConnection,
    *,
    admin_id: int,
    action: str,
    target_kind: str,
    target_id: int,
    reason: str,
    outcome: str,
) -> None:
    await db.execute(
        admin_actions.insert().values(
            admin_id=admin_id,
            action=action,
            target_kind=target_kind,
            target_id=target_id,
            reason=reason,
            outcome=outcome,
        )
    )

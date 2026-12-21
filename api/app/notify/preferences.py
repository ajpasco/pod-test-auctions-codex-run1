from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncConnection

from app.accounts.preferences import OPTIONAL_EMAIL_KINDS
from app.db.domain import user_settings


async def delivery_eligible(db: AsyncConnection, kind: str, user_id: int | None) -> bool:
    if kind not in OPTIONAL_EMAIL_KINDS:
        return True
    if user_id is None:
        return False
    columns = user_settings.c
    enabled = await db.scalar(select(columns[kind]).where(columns.user_id == user_id))
    return enabled is not False

from pydantic import BaseModel, ConfigDict
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.domain import user_settings


class PrivateSettings(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    outbid: bool
    ending_soon: bool
    lost: bool
    unsold: bool
    payment_received: bool


OPTIONAL_EMAIL_KINDS = frozenset(PrivateSettings.model_fields)
columns = user_settings.c


async def read_preferences(db: AsyncSession, user_id: int) -> PrivateSettings:
    query = select(*(columns[name] for name in PrivateSettings.model_fields)).where(
        columns.user_id == user_id
    )
    row = (await db.execute(query)).mappings().one_or_none()
    if row is None:
        return PrivateSettings.model_validate(dict.fromkeys(OPTIONAL_EMAIL_KINDS, True))
    return PrivateSettings.model_validate(dict(row))


async def save_preferences(db: AsyncSession, user_id: int, preferences: PrivateSettings) -> None:
    values = preferences.model_dump()
    await db.execute(
        insert(user_settings)
        .values(user_id=user_id, **values)
        .on_conflict_do_update(index_elements=[columns.user_id], set_=values)
    )
    await db.commit()

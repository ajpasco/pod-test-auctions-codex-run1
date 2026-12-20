from collections.abc import AsyncIterator
from typing import Annotated, cast

from fastapi import Cookie, Depends, Request
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession

from app.baseline import fingerprint
from app.db.models import BaselineSession
from app.errors import ApiError
from app.settings import Settings

SESSION_COOKIE = "lotline_sample"


def settings_for(request: Request) -> Settings:
    return cast(Settings, request.app.state.settings)


async def session_for(request: Request) -> AsyncIterator[AsyncSession]:
    engine = cast(AsyncEngine, request.app.state.engine)
    async with AsyncSession(engine) as session:
        yield session


Database = Annotated[AsyncSession, Depends(session_for)]


async def current_account(
    session: Database, sample: Annotated[str | None, Cookie(alias=SESSION_COOKIE)] = None
) -> int:
    if sample is None or len(sample) != 43:
        raise ApiError(401, "sign_in_required")
    account = await session.scalar(
        select(BaselineSession.account_id).where(
            BaselineSession.digest == fingerprint(sample),
            BaselineSession.expires_at > func.now(),
        )
    )
    if account is None:
        raise ApiError(401, "sign_in_required")
    return account


Account = Annotated[int, Depends(current_account)]
RuntimeSettings = Annotated[Settings, Depends(settings_for)]

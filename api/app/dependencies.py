from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Annotated, cast

from anyio import CapacityLimiter
from fastapi import Cookie, Depends, Request
from sqlalchemy import RowMapping, func, select
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession

from app.accounts.sessions import active_account
from app.accounts.tokens import OPAQUE_TOKEN
from app.baseline import fingerprint
from app.db.models import BaselineSession
from app.errors import ApiError
from app.settings import Settings

SESSION_COOKIE = "lotline_sample"


def settings_for(request: Request) -> Settings:
    return cast(Settings, request.app.state.settings)


@asynccontextmanager
async def database_session(
    request: Request, *, engine: AsyncEngine | None = None
) -> AsyncIterator[AsyncSession]:
    if engine is None:
        engine = cast(AsyncEngine, request.state.engine)
    async with AsyncSession(engine) as session:
        yield session


def sign_in_slots(request: Request) -> CapacityLimiter:
    return cast(CapacityLimiter, request.state.sign_in_slots)


async def session_for(request: Request) -> AsyncIterator[AsyncSession]:
    async with database_session(request) as session:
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


MARKETPLACE_SESSION_COOKIE = "__Host-lotline_session"


def session_token(request: Request) -> str | None:
    token = request.cookies.get(MARKETPLACE_SESSION_COOKIE)
    return token if token and OPAQUE_TOKEN.fullmatch(token) else None


async def require_account(request: Request, db: Database) -> RowMapping:
    token = session_token(request)
    if token is not None:
        account = await active_account(db, token)
        if account is not None:
            return account
    raise ApiError(401, "sign_in_required")


CurrentAccount = Annotated[RowMapping, Depends(require_account)]


async def require_admin(account: CurrentAccount) -> RowMapping:
    if not account["is_admin"]:
        raise ApiError(403, "admin_required")
    return account


AdminAccount = Annotated[RowMapping, Depends(require_admin)]


async def require_confirmed_account(account: CurrentAccount) -> RowMapping:
    if not account["email_confirmed"]:
        raise ApiError(403, "email_confirmation_required")
    return account


ConfirmedAccount = Annotated[RowMapping, Depends(require_confirmed_account)]

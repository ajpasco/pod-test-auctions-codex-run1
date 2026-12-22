from datetime import UTC, datetime, timedelta
from hashlib import sha256
from secrets import token_urlsafe
from typing import cast

from anyio import to_thread
from pwdlib import PasswordHash
from sqlalchemy import RowMapping, delete, func, or_, select, tuple_
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncSession

from app.db.domain import rate_limits, sessions, users
from app.errors import ApiError

SESSION_LIFETIME = timedelta(days=30)
ATTEMPT_WINDOW = timedelta(minutes=15)
ATTEMPT_LIMIT = 5
ATTEMPT_KIND = "sign_in"
ATTEMPT_CLEANUP_BATCH = 1000

_hasher = PasswordHash.recommended()
_dummy_hash = _hasher.hash(token_urlsafe(32))


def fingerprint(value: str) -> str:
    return sha256(value.encode()).hexdigest()


account_details = (
    users.c.id,
    users.c.email,
    users.c.display_name,
    users.c.is_admin,
    users.c.email_confirmed_at.is_not(None).label("email_confirmed"),
    users.c.suspended_at.is_not(None).label("suspended"),
)


async def active_account(db: AsyncSession, token: str) -> RowMapping | None:
    result = await db.execute(
        select(*account_details)
        .select_from(sessions.join(users, sessions.c.user_id == users.c.id))
        .where(
            sessions.c.token_hash == fingerprint(token),
            sessions.c.expires_at > func.clock_timestamp(),
            users.c.suspended_at.is_(None),
        )
    )
    return result.mappings().one_or_none()


async def revoke(db: AsyncSession, token: str) -> None:
    await db.execute(delete(sessions).where(sessions.c.token_hash == fingerprint(token)))


async def purge_expired_attempts(db: AsyncConnection) -> None:
    now = func.statement_timestamp()
    key_columns = (rate_limits.c.kind, rate_limits.c.key, rate_limits.c.window_start)
    expired = (
        select(*key_columns)
        .where(
            or_(
                (rate_limits.c.kind == ATTEMPT_KIND)
                & (rate_limits.c.window_start <= now - ATTEMPT_WINDOW)
                & or_(rate_limits.c.blocked_until.is_(None), rate_limits.c.blocked_until <= now),
                (rate_limits.c.kind == "reset_password") & (rate_limits.c.blocked_until <= now),
            ),
        )
        .order_by(rate_limits.c.window_start)
        .limit(ATTEMPT_CLEANUP_BATCH)
        .with_for_update(skip_locked=True)
    )
    await db.execute(delete(rate_limits).where(tuple_(*key_columns).in_(expired)))


async def sign_in(
    db: AsyncSession,
    email: str,
    password: str,
    previous: str | None,
) -> tuple[RowMapping, str]:
    key = fingerprint(email)
    # Lock the normalized email across API processes, including unknown addresses.
    await db.execute(select(func.pg_advisory_xact_lock(func.hashtextextended(key, 0))))
    now = cast(datetime, await db.scalar(select(func.clock_timestamp())))
    attempts = (rate_limits.c.kind == ATTEMPT_KIND, rate_limits.c.key == key)
    paused = await db.scalar(
        select(rate_limits.c.blocked_until).where(*attempts, rate_limits.c.blocked_until > now)
    )
    if paused is not None:
        raise ApiError(429, "sign_in_paused")

    result = await db.execute(
        select(*account_details, users.c.password_hash)
        .where(func.lower(users.c.email) == email)
        .with_for_update()
    )
    account = result.mappings().one_or_none()
    stored_hash = _dummy_hash if account is None else account["password_hash"]
    verified = await to_thread.run_sync(_hasher.verify, password, stored_hash)
    now = cast(datetime, await db.scalar(select(func.clock_timestamp())))
    if not verified or account is None or account["suspended"]:
        await db.execute(
            delete(rate_limits).where(*attempts, rate_limits.c.window_start <= now - ATTEMPT_WINDOW)
        )
        count = await db.scalar(select(func.count()).select_from(rate_limits).where(*attempts))
        paused = now + ATTEMPT_WINDOW if (count or 0) + 1 >= ATTEMPT_LIMIT else None
        await db.execute(
            rate_limits.insert().values(
                kind=ATTEMPT_KIND, key=key, window_start=now, count=1, blocked_until=paused
            )
        )
        await db.commit()
        if paused is not None:
            raise ApiError(429, "sign_in_paused")
        raise ApiError(401, "invalid_credentials")

    token = await create_marketplace_session(db, account["id"], previous)
    await db.commit()
    return account, token


async def create_marketplace_session(db: AsyncSession, user_id: int, previous: str | None) -> str:
    if previous is not None:
        await revoke(db, previous)
    token = token_urlsafe(32)
    now = cast(datetime, await db.scalar(select(func.clock_timestamp()))).astimezone(UTC)
    await db.execute(
        sessions.insert().values(
            token_hash=fingerprint(token),
            user_id=user_id,
            created_at=now,
            expires_at=now + SESSION_LIFETIME,
        )
    )
    return token

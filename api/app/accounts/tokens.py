import re
from datetime import timedelta
from secrets import token_urlsafe

from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.accounts.sessions import fingerprint
from app.db.domain import auth_tokens, users
from app.errors import ApiError

OPAQUE_TOKEN = re.compile(r"[a-zA-Z0-9_-]{43}")
CONFIRMATION_LIFETIME = timedelta(days=7)


async def issue_confirmation(db: AsyncSession, user_id: int) -> str:
    token = token_urlsafe(32)
    await db.execute(
        auth_tokens.insert().values(
            token_hash=fingerprint(token),
            user_id=user_id,
            kind="confirm_email",
            expires_at=func.clock_timestamp() + CONFIRMATION_LIFETIME,
        )
    )
    return token


async def has_active_confirmation(db: AsyncSession, user_id: int) -> bool:
    return (
        await db.scalar(
            select(auth_tokens.c.user_id)
            .where(
                auth_tokens.c.user_id == user_id,
                auth_tokens.c.kind == "confirm_email",
                auth_tokens.c.used_at.is_(None),
                auth_tokens.c.expires_at > func.clock_timestamp(),
            )
            .limit(1)
        )
        is not None
    )


async def consume_confirmation(db: AsyncSession, token: str) -> int:
    if OPAQUE_TOKEN.fullmatch(token) is None:
        raise ApiError(404, "confirmation_unavailable")
    digest = fingerprint(token)
    # Lock the user first so eligibility and all of their confirmation tokens
    # are serialized, including across password resets and admin changes.
    user_id: int | None = await db.scalar(
        select(users.c.id)
        .join(auth_tokens, auth_tokens.c.user_id == users.c.id)
        .where(
            auth_tokens.c.token_hash == digest,
            auth_tokens.c.kind == "confirm_email",
            users.c.suspended_at.is_(None),
            users.c.email_confirmed_at.is_(None),
        )
        .with_for_update(of=users)
    )
    if user_id is not None:
        consumed = await db.scalar(
            update(auth_tokens)
            .where(
                auth_tokens.c.token_hash == digest,
                auth_tokens.c.used_at.is_(None),
                auth_tokens.c.expires_at > func.clock_timestamp(),
            )
            .values(used_at=func.clock_timestamp())
            .returning(auth_tokens.c.user_id)
        )
        if consumed is not None:
            return user_id
    raise ApiError(404, "confirmation_unavailable")

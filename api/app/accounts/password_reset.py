from datetime import timedelta
from secrets import token_urlsafe
from uuid import uuid4

from anyio import to_thread
from pwdlib import PasswordHash
from sqlalchemy import delete, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.accounts.registration import normalized_email, validate_password
from app.accounts.sessions import fingerprint
from app.accounts.tokens import OPAQUE_TOKEN
from app.db.domain import auth_tokens, sessions, users
from app.errors import ApiError
from app.notify.queue import enqueue_notification
from app.notify.templates.reset_password import SUBJECT, reset_message
from app.settings import Settings

KIND = "reset_password"
LIFETIME = timedelta(hours=1)
_hasher = PasswordHash.recommended()


async def request_reset(db: AsyncSession, value: str, origin: str, settings: Settings) -> None:
    if not value.strip():
        raise ApiError(422, "email_required", "email")
    try:
        email = normalized_email(value)
    except ApiError:
        raise ApiError(422, "email_invalid", "email") from None

    account = (
        await db.execute(
            select(users.c.id, users.c.email)
            .where(func.lower(users.c.email) == email)
            .with_for_update()
        )
    ).one_or_none()
    if account is None:
        return

    if settings.seal_key is None:
        raise RuntimeError("Password reset sealing must be configured")
    token = token_urlsafe(32)
    await db.execute(
        auth_tokens.insert().values(
            token_hash=fingerprint(token),
            user_id=account.id,
            kind=KIND,
            expires_at=func.clock_timestamp() + LIFETIME,
        )
    )
    body, html = reset_message(origin, token, account.email)
    await enqueue_notification(
        await db.connection(),
        event_id=f"password-reset:{uuid4()}",
        recipient_key=fingerprint(email),
        kind=KIND,
        subject=SUBJECT,
        recipient=account.email,
        body=body,
        html=html,
        user_id=account.id,
        seal_key=settings.seal_key,
    )
    await db.commit()


async def available_reset(db: AsyncSession, token: str, *, lock: bool = False) -> int:
    if OPAQUE_TOKEN.fullmatch(token) is None:
        raise ApiError(404, "reset_unavailable")
    query = (
        select(users.c.id)
        .join(auth_tokens, auth_tokens.c.user_id == users.c.id)
        .where(
            auth_tokens.c.token_hash == fingerprint(token),
            auth_tokens.c.kind == KIND,
            auth_tokens.c.used_at.is_(None),
            auth_tokens.c.expires_at > func.clock_timestamp(),
        )
    )
    user_id: int | None = await db.scalar(query.with_for_update(of=users) if lock else query)
    if user_id is None:
        raise ApiError(404, "reset_unavailable")
    return user_id


async def reset_password(db: AsyncSession, token: str, password: str, repeat: str) -> None:
    user_id = await available_reset(db, token, lock=True)
    # Recheck the token after acquiring the user lock. A concurrent reset can
    # invalidate the token while the joined SELECT is waiting for that lock.
    await available_reset(db, token)
    validate_password(password, repeat)
    password_hash = await to_thread.run_sync(_hasher.hash, password)
    consumed = await db.scalar(
        update(auth_tokens)
        .where(
            auth_tokens.c.token_hash == fingerprint(token),
            auth_tokens.c.used_at.is_(None),
            auth_tokens.c.expires_at > func.clock_timestamp(),
        )
        .values(used_at=func.clock_timestamp())
        .returning(auth_tokens.c.user_id)
    )
    if consumed is None:
        raise ApiError(404, "reset_unavailable")

    await db.execute(update(users).where(users.c.id == user_id).values(password_hash=password_hash))
    await db.execute(
        update(auth_tokens)
        .where(
            auth_tokens.c.user_id == user_id,
            auth_tokens.c.kind == KIND,
            auth_tokens.c.used_at.is_(None),
        )
        .values(used_at=func.clock_timestamp())
    )
    await db.execute(delete(sessions).where(sessions.c.user_id == user_id))
    await db.commit()

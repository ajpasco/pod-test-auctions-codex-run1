import asyncio
from base64 import urlsafe_b64decode, urlsafe_b64encode
from datetime import datetime, timedelta
from secrets import token_urlsafe
from typing import cast
from uuid import uuid4

from anyio import to_thread
from cryptography.fernet import Fernet, InvalidToken
from psycopg.errors import LockNotAvailable
from pwdlib import PasswordHash
from sqlalchemy import ColumnElement, delete, func, or_, select, text, update
from sqlalchemy.exc import OperationalError
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncEngine, AsyncSession

from app.accounts.registration import normalized_email, validate_password
from app.accounts.sessions import fingerprint
from app.accounts.tokens import OPAQUE_TOKEN
from app.db.domain import auth_tokens, password_reset_requests, rate_limits, sessions, users
from app.errors import ApiError
from app.notify.queue import delivery_transaction, enqueue_notification
from app.notify.templates.reset_password import SUBJECT, reset_message
from app.settings import Settings
from app.telemetry import log_event, report_error

KIND = "reset_password"
LIFETIME = timedelta(hours=1)
COOLDOWN = timedelta(minutes=5)
RETRY_DELAY = timedelta(seconds=30)
MAX_PENDING_RESETS = 120
SCAN_BATCH_SIZE = 20
_hasher = PasswordHash.recommended()


def reset_email(value: str) -> str:
    if not value.strip():
        raise ApiError(422, "email_required", "email")
    try:
        return normalized_email(value)
    except ApiError:
        raise ApiError(422, "email_invalid", "email") from None


def reset_address_key(email: str) -> str:
    # Windows opened by legacy intake cannot suppress account-bound requests.
    return fingerprint(f"account-bound-reset:{email}")


async def request_reset(db: AsyncSession, email: str, origin: str, settings: Settings) -> None:
    if settings.seal_key is None:
        raise RuntimeError("Password reset sealing must be configured")
    key = reset_address_key(email)
    # Serialize admission across API processes, including address deduplication.
    # Only reset intake uses this lock and its dedicated connection pool.
    await db.execute(text("SET LOCAL statement_timeout = '4s'"))
    await db.execute(select(func.pg_advisory_xact_lock(func.hashtextextended(f"{KIND}:intake", 0))))
    now = cast(datetime, await db.scalar(select(func.clock_timestamp())))
    address = (rate_limits.c.kind == KIND, rate_limits.c.key == key)
    active_window = (
        await db.execute(
            select(rate_limits.c.window_start, rate_limits.c.count.label("accepted")).where(
                *address, rate_limits.c.blocked_until > now
            )
        )
    ).one_or_none()
    if active_window is not None and active_window.accepted >= 2:
        return

    # Quarantined requests must leave room for requests the worker can open.
    pending = await db.scalar(
        select(func.count())
        .select_from(password_reset_requests)
        .where(password_reset_requests.c.retry_at.is_(None))
    )
    if pending is not None and pending >= MAX_PENDING_RESETS:
        return
    if active_window is None:
        await db.execute(
            rate_limits.insert().values(
                kind=KIND, key=key, window_start=now, count=1, blocked_until=now + COOLDOWN
            )
        )
    else:
        # Keep one replacement in this window regardless of account visibility.
        await db.execute(
            update(rate_limits)
            .where(*address, rate_limits.c.window_start == active_window.window_start)
            .values(count=2)
        )
    # An ordinary MVCC read sees only committed accounts, without waiting for
    # account row locks. Keep the same queue write and response for either result.
    account_id = await db.scalar(select(users.c.id).where(func.lower(users.c.email) == email))
    await db.execute(
        password_reset_requests.insert().values(
            sealed_destination=settings.seal_key.encrypt(
                f"{account_id if account_id is not None else ''}\n{email}\n{origin}".encode()
            ).decode(),
            created_at=now,
        )
    )
    await db.commit()


def is_fernet_envelope(sealed: bytes) -> bool:
    try:
        envelope = urlsafe_b64decode(sealed)
    except ValueError:
        return False
    # Fernet v0x80 has 57 bytes of framing around one or more 16-byte blocks.
    return (
        len(envelope) >= 73
        and (len(envelope) - 57) % 16 == 0
        and envelope[0] == 0x80
        and urlsafe_b64encode(envelope) == sealed
    )


async def issue_pending_resets(engine: AsyncEngine, settings: Settings) -> None:
    if settings.seal_key is None:
        raise RuntimeError("Password reset sealing must be configured")
    requests = password_reset_requests
    stale = requests.c.created_at <= func.clock_timestamp() - LIFETIME
    retrying = requests.c.retry_at.is_not(None)
    for slot in range(SCAN_BATCH_SIZE):
        # Reserve half the scan for each group, borrowing unused slots from the other.
        prefer_retry = slot % 2 == 1
        unreadable = False
        retry_at: datetime | ColumnElement[datetime] | None = None
        async with delivery_transaction(engine) as db:
            request = (
                await db.execute(
                    select(requests, stale.label("stale"))
                    .where(
                        or_(
                            requests.c.retry_at.is_(None),
                            requests.c.retry_at <= func.clock_timestamp(),
                            stale,
                        )
                    )
                    .order_by(
                        retrying != prefer_retry,
                        func.coalesce(requests.c.retry_at, requests.c.created_at),
                        requests.c.id,
                    )
                    .limit(1)
                    .with_for_update(skip_locked=True, of=requests)
                )
            ).one_or_none()
            if request is None:
                return
            if not request.stale:
                sealed = request.sealed_destination.encode()
                try:
                    destination = settings.seal_key.decrypt(sealed)
                    parts = destination.decode().split("\n", 2)
                    legacy = len(parts) == 2
                    if legacy:
                        email, origin = parts
                        account_id = None
                    else:
                        captured_id, email, origin = parts
                        account_id = int(captured_id) if captured_id else None
                except InvalidToken:
                    unreadable = request.retry_at is None
                    if is_fernet_envelope(sealed):
                        retry_at = func.clock_timestamp() + RETRY_DELAY
                except ValueError:
                    unreadable = request.retry_at is None
                else:
                    # Roll back the failed issuance while keeping the request row locked.
                    try:
                        async with db.begin_nested():
                            if legacy:
                                # Legacy intake did not capture an account. A current
                                # match warrants retention only, never link issuance.
                                match = await db.scalar(
                                    select(users.c.id).where(func.lower(users.c.email) == email)
                                )
                                if match is not None:
                                    retry_at = request.created_at + LIFETIME
                            elif account_id is None:
                                await release_replacement_slot(db, email, request.created_at)
                            else:
                                retry_at = await issue_reset(
                                    db,
                                    request.created_at,
                                    email,
                                    origin,
                                    settings.seal_key,
                                    account_id=account_id,
                                )
                    except OperationalError as error:
                        if not isinstance(error.orig, LockNotAvailable):
                            raise
                        retry_at = func.clock_timestamp() + RETRY_DELAY

            if retry_at is not None:
                await db.execute(
                    update(requests)
                    .where(requests.c.id == request.id)
                    .values(
                        retry_at=func.least(
                            retry_at,
                            request.created_at + LIFETIME,
                        )
                    )
                )
            else:
                await db.execute(delete(requests).where(requests.c.id == request.id))
        if unreadable:
            log_event("password_reset_request_unreadable")
            report_error("password_reset_request_unreadable")


async def scan_password_resets(engine: AsyncEngine, settings: Settings) -> None:
    while True:
        try:
            await issue_pending_resets(engine, settings)
        except OperationalError, TimeoutError:
            log_event("password_reset_scan_stalled")
            report_error("password_reset_scan_stalled")
        await asyncio.sleep(5)


async def issue_reset(
    db: AsyncConnection,
    created_at: datetime,
    email: str,
    origin: str,
    seal_key: Fernet,
    *,
    account_id: int,
) -> datetime | None:
    account = (
        await db.execute(
            select(users.c.id, users.c.email)
            .where(users.c.id == account_id, func.lower(users.c.email) == email)
            .with_for_update(nowait=True)
        )
    ).one_or_none()
    if account is None:
        await release_replacement_slot(db, email, created_at)
        return None

    # Recheck under the account lock so all workers share the same cooldown.
    latest = (
        await db.execute(
            select(auth_tokens.c.created_at, auth_tokens.c.used_at, auth_tokens.c.expires_at)
            .where(auth_tokens.c.user_id == account.id, auth_tokens.c.kind == KIND)
            .order_by(auth_tokens.c.created_at.desc())
            .limit(1)
        )
    ).one_or_none()
    if latest is not None:
        now = cast(datetime, await db.scalar(select(func.clock_timestamp())))
        retry_at = cast(datetime, latest.created_at) + COOLDOWN
        if latest.used_at is None and latest.expires_at > now:
            # A usable link covers duplicate requests. Free the replacement slot so
            # a later request can still be retained if the link has since been used.
            released = await release_replacement_slot(db, email, created_at)
            if released or latest.created_at >= created_at:
                return None
        if retry_at > now:
            return retry_at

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
        db,
        event_id=f"password-reset:{uuid4()}",
        recipient_key=fingerprint(email),
        kind=KIND,
        subject=SUBJECT,
        recipient=account.email,
        body=body,
        html=html,
        user_id=account.id,
        seal_key=seal_key,
    )
    return None


async def release_replacement_slot(db: AsyncConnection, email: str, created_at: datetime) -> bool:
    released = await db.scalar(
        update(rate_limits)
        .where(
            rate_limits.c.kind == KIND,
            rate_limits.c.key == reset_address_key(email),
            rate_limits.c.count == 2,
            rate_limits.c.window_start < created_at,
            rate_limits.c.blocked_until > created_at,
        )
        .values(count=1)
        .returning(rate_limits.c.window_start)
    )
    return released is not None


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

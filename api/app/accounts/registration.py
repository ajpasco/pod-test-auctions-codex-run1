import re
from datetime import datetime
from typing import cast
from uuid import uuid4

from anyio import to_thread
from cryptography.fernet import Fernet
from pwdlib import PasswordHash
from sqlalchemy import RowMapping, func, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.accounts.sessions import account_details, create_marketplace_session, fingerprint
from app.accounts.tokens import consume_confirmation, has_active_confirmation, issue_confirmation
from app.db.domain import invites, users
from app.errors import ApiError
from app.notify.queue import enqueue_notification
from app.notify.templates.confirm_email import SUBJECT, confirmation_message
from app.settings import Settings

EMAIL_ATOM = r"[a-zA-Z0-9!#$%&'*+/=?^_`{|}~-]+"
EMAIL_LABEL = r"[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?"
EMAIL_ADDRESS = re.compile(rf"{EMAIL_ATOM}(?:\.{EMAIL_ATOM})*@{EMAIL_LABEL}(?:\.{EMAIL_LABEL})+")
INVITE_TOKEN = re.compile(r"[A-Za-z0-9_-]{1,128}")
_hasher = PasswordHash.recommended()


class RegistrationValidationError(ApiError):
    def __init__(self, first: ApiError, additional: list[ApiError]):
        super().__init__(first.status, first.code, first.field)
        self.additional = additional


def normalized_email(value: str) -> str:
    email = value.strip()
    if (
        len(email) > 254
        or EMAIL_ADDRESS.fullmatch(email) is None
        or len(email.split("@", 1)[0]) > 64
    ):
        raise ApiError(422, "invalid_input", "email")
    return email.lower()


async def available_invite(db: AsyncSession, token: str, *, lock: bool = False) -> RowMapping:
    if INVITE_TOKEN.fullmatch(token) is None:
        raise ApiError(404, "invite_unavailable")
    query = select(invites).where(invites.c.token_hash == fingerprint(token))
    result = await db.execute(query.with_for_update() if lock else query)
    invite = result.mappings().one_or_none()
    now = cast(datetime, await db.scalar(select(func.clock_timestamp())))
    if invite is None or invite.used_at is not None or invite.expires_at <= now:
        raise ApiError(404, "invite_unavailable")
    return invite


def validate_display_name(name: str) -> None:
    if not name:
        raise ApiError(422, "name_required", "display_name")
    letters_and_digits = name.replace(" ", "")
    if not (
        2 <= len(name) <= 30
        and letters_and_digits
        and all(char.isalpha() or char.isdecimal() for char in letters_and_digits)
    ):
        raise ApiError(422, "name_invalid", "display_name")


def validate_invited_email(email: str, invited_email: str) -> str:
    if not email.strip():
        raise ApiError(422, "email_required", "email")
    try:
        normalized = normalized_email(email)
    except ApiError:
        raise ApiError(422, "email_invalid", "email") from None
    if normalized != invited_email.lower():
        raise ApiError(422, "email_mismatch", "email")
    return normalized


def validate_password(password: str, repeat: str) -> None:
    if not password:
        raise ApiError(422, "password_required", "password")
    if not 12 <= len(password) <= 128:
        raise ApiError(422, "password_length", "password")
    if not repeat:
        raise ApiError(422, "password_repeat_required", "repeat_password")
    if not 12 <= len(repeat) <= 128:
        raise ApiError(422, "password_length", "repeat_password")
    if password != repeat:
        raise ApiError(422, "password_mismatch", "repeat_password")


async def validate_fields(
    db: AsyncSession, name: str, email: str, invited_email: str, password: str, repeat: str
) -> str:
    errors: list[ApiError] = []
    normalized = email
    try:
        validate_display_name(name)
    except ApiError as error:
        errors.append(error)
    try:
        normalized = validate_invited_email(email, invited_email)
    except ApiError as error:
        errors.append(error)
    try:
        validate_password(password, repeat)
    except ApiError as error:
        if (
            not errors
            and await db.scalar(
                select(users.c.id).where(func.lower(users.c.display_name) == func.lower(name))
            )
            is not None
        ):
            errors.append(ApiError(422, "name_taken", "display_name"))
        errors.append(error)

    if errors:
        first, *additional = errors
        if additional:
            raise RegistrationValidationError(first, additional)
        raise first
    return normalized


async def register(
    db: AsyncSession,
    invite_token: str,
    name: str,
    email: str,
    password: str,
    repeat: str,
    origin: str,
    settings: Settings,
    previous: str | None,
) -> tuple[RowMapping, str]:
    invite = await available_invite(db, invite_token, lock=True)
    email = await validate_fields(db, name, email, invite.email, password, repeat)
    password_hash = await to_thread.run_sync(_hasher.hash, password)
    result = await db.execute(
        insert(users)
        .values(
            email=email,
            display_name=name,
            password_hash=password_hash,
            # Deferred reset issuance compares against when the account was inserted.
            created_at=func.clock_timestamp(),
        )
        .on_conflict_do_nothing()
        .returning(*account_details)
    )
    account = result.mappings().one_or_none()
    if account is None:
        if await db.scalar(select(users.c.id).where(func.lower(users.c.email) == email)) is not None:
            raise ApiError(422, "email_registered", "email")
        raise ApiError(422, "name_taken", "display_name")

    consumed = await db.scalar(
        update(invites)
        .where(invites.c.id == invite.id, invites.c.expires_at > func.clock_timestamp())
        .values(used_at=func.clock_timestamp())
        .returning(invites.c.id)
    )
    if consumed is None:
        raise ApiError(404, "invite_unavailable")

    user_id = account["id"]
    if settings.seal_key is None:
        raise RuntimeError("Confirmation sealing must be configured")
    await queue_confirmation(
        db, user_id, email, origin, settings.seal_key, f"confirm-email:{user_id}"
    )
    token = await create_marketplace_session(db, user_id, previous)
    await db.commit()
    return account, token


async def queue_confirmation(
    db: AsyncSession, user_id: int, email: str, origin: str, seal_key: Fernet, event_id: str
) -> None:
    confirmation = await issue_confirmation(db, user_id)
    body, html = confirmation_message(origin, confirmation, email)
    await enqueue_notification(
        await db.connection(),
        event_id=event_id,
        recipient_key=fingerprint(email),
        kind="confirm_email",
        subject=SUBJECT,
        recipient=email,
        body=body,
        html=html,
        user_id=user_id,
        seal_key=seal_key,
    )


async def reissue_confirmation(
    db: AsyncSession, user_id: int, origin: str, settings: Settings
) -> None:
    result = await db.execute(
        select(users.c.email, users.c.email_confirmed_at)
        .where(users.c.id == user_id, users.c.suspended_at.is_(None))
        .with_for_update()
    )
    account = result.one_or_none()
    if account is None:
        raise ApiError(401, "sign_in_required")
    if account.email_confirmed_at is not None or await has_active_confirmation(db, user_id):
        return
    if settings.seal_key is None:
        raise RuntimeError("Confirmation sealing must be configured")
    await queue_confirmation(
        db, user_id, account.email, origin, settings.seal_key, f"confirm-email:{user_id}:{uuid4()}"
    )
    await db.commit()


async def confirm_email(
    db: AsyncSession, token: str, previous: str | None
) -> tuple[RowMapping, str]:
    user_id = await consume_confirmation(db, token)
    result = await db.execute(
        update(users)
        .where(users.c.id == user_id)
        .values(email_confirmed_at=func.clock_timestamp())
        .returning(*account_details)
    )
    session = await create_marketplace_session(db, user_id, previous)
    await db.commit()
    return result.mappings().one(), session

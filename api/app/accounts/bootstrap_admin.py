"""Founder-operated creation of the first confirmed marketplace administrator."""

import asyncio
from datetime import timedelta
from secrets import token_urlsafe
from uuid import uuid4

from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.accounts.admin_audit import append_admin_action
from app.accounts.registration import normalized_email, queue_confirmation
from app.accounts.sessions import fingerprint
from app.db.domain import admin_actions, auth_tokens, invites, notifications, users
from app.db.engine import make_engine
from app.errors import ApiError
from app.notify.queue import enqueue_notification
from app.notify.templates.invite import SUBJECT, invite_message
from app.settings import Settings, load_settings

AUDIT_ACTION = "bootstrap_admin"
EVENT_PREFIX = "first-admin-invite:"


async def bootstrap(db: AsyncSession, settings: Settings, origin: str) -> str:
    if settings.admin_email is None or settings.seal_key is None:
        raise ValueError("First-admin setup requires ADMIN_EMAIL and an email sealing key")
    email = normalized_email(settings.admin_email)
    async with db.begin():
        await db.execute(select(func.pg_advisory_xact_lock(func.hashtextextended(AUDIT_ACTION, 0))))
        if await db.scalar(
            select(admin_actions.c.id).where(admin_actions.c.action == AUDIT_ACTION).limit(1)
        ):
            return "already_initialized"
        if await db.scalar(select(users.c.id).where(users.c.is_admin.is_(True)).limit(1)):
            raise ValueError("First-admin setup requires an environment without an administrator")

        result = await db.execute(
            select(invites, (invites.c.expires_at > func.clock_timestamp()).label("active"))
            .join(notifications, notifications.c.event_id == func.concat(EVENT_PREFIX, invites.c.id))
            .where(notifications.c.kind == "invite")
            .order_by(invites.c.id.desc())
            .limit(1)
            .with_for_update(of=invites)
        )
        invite = result.mappings().one_or_none()
        if invite is not None and invite.email != email:
            raise ValueError(
                "ADMIN_EMAIL differs from the address used to initialize this environment"
            )

        result = await db.execute(
            select(users).where(func.lower(users.c.email) == email).with_for_update()
        )
        account = result.mappings().one_or_none()
        if account is not None:
            if (
                invite is None
                or invite.used_at is None
                or account.created_at < invite.created_at
                or account.suspended_at is not None
            ):
                raise ValueError(
                    "The configured account must register from the first-admin invitation"
                )
            if account.email_confirmed_at is None:
                if await db.scalar(
                    select(auth_tokens.c.user_id)
                    .where(
                        auth_tokens.c.user_id == account.id,
                        auth_tokens.c.kind == "confirm_email",
                        auth_tokens.c.used_at.is_(None),
                        auth_tokens.c.expires_at > func.clock_timestamp(),
                    )
                    .limit(1)
                ):
                    return "awaiting_confirmation"
                await queue_confirmation(
                    db,
                    account.id,
                    email,
                    origin,
                    settings.seal_key,
                    f"first-admin-confirmation:{uuid4()}",
                )
                return "confirmation_reissued"
            await db.execute(update(users).where(users.c.id == account.id).values(is_admin=True))
            await append_admin_action(
                await db.connection(),
                admin_id=account.id,
                action=AUDIT_ACTION,
                target_kind="user",
                target_id=account.id,
                reason="Initialize the first administrator",
                outcome="granted",
            )
            return "granted"

        if await db.scalar(select(users.c.id).limit(1)):
            raise ValueError("First-admin setup requires an empty account database")
        if invite is not None and invite.used_at is not None:
            raise ValueError("The original first-admin account is missing")
        if invite is not None and invite.active:
            return "awaiting_registration"
        if invite is None and await db.scalar(select(invites.c.id).limit(1)):
            raise ValueError("First-admin setup requires an empty invitation database")

        token = token_urlsafe(32)
        invite_id = await db.scalar(
            invites.insert()
            .values(
                email=email,
                token_hash=fingerprint(token),
                expires_at=func.clock_timestamp() + timedelta(days=7),
            )
            .returning(invites.c.id)
        )
        body, html = invite_message(origin, token, email)
        await enqueue_notification(
            await db.connection(),
            event_id=f"{EVENT_PREFIX}{invite_id}",
            recipient_key=fingerprint(email),
            kind="invite",
            subject=SUBJECT,
            recipient=email,
            body=body,
            html=html,
            seal_key=settings.seal_key,
        )
        return "invited"


async def main() -> None:
    try:
        settings = load_settings("api")
        if settings.local or settings.app_host is None:
            raise ValueError("Run first-admin setup with staging or production API settings")
        engine = make_engine(settings.database_connect_args)
        try:
            async with AsyncSession(engine) as db:
                print(await bootstrap(db, settings, settings.app_host))
        finally:
            await engine.dispose()
    except ApiError:
        raise SystemExit("ADMIN_EMAIL must be a valid email address") from None
    except ValueError as error:
        raise SystemExit(str(error)) from None


if __name__ == "__main__":
    asyncio.run(main())

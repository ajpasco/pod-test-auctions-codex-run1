from datetime import UTC, datetime, timedelta
from secrets import token_urlsafe
from typing import cast

from sqlalchemy import RowMapping, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.accounts.admin_audit import append_admin_action
from app.accounts.sessions import fingerprint
from app.db.domain import invites, users
from app.errors import ApiError
from app.notify.queue import enqueue_notification
from app.notify.templates.invite import SUBJECT, invite_message


async def issue_invite(db: AsyncSession, admin_id: int, email: str, origin: str) -> RowMapping:
    # The issuer's row serializes this check and write across API replicas.
    # Recheck permission after a concurrent update to the issuer has committed.
    issuer = await db.scalar(
        select(users.c.id)
        .where(users.c.id == admin_id, users.c.is_admin.is_(True), users.c.suspended_at.is_(None))
        .with_for_update()
    )
    if issuer is None:
        raise ApiError(403, "admin_required")

    now = cast(datetime, await db.scalar(select(func.clock_timestamp()))).astimezone(UTC)
    day = now.replace(hour=0, minute=0, second=0, microsecond=0)
    count = await db.scalar(
        select(func.count())
        .select_from(invites)
        .where(invites.c.issuer_id == admin_id, invites.c.created_at >= day)
    )
    if count is not None and count >= 20:
        raise ApiError(429, "invite_limit_reached")
    if await db.scalar(select(users.c.id).where(func.lower(users.c.email) == email)) is not None:
        raise ApiError(422, "email_registered", "email")

    token = token_urlsafe(32)
    result = await db.execute(
        invites.insert()
        .values(
            issuer_id=admin_id,
            email=email,
            token_hash=fingerprint(token),
            created_at=now,
            expires_at=now + timedelta(days=7),
        )
        .returning(invites.c.id, invites.c.email, invites.c.expires_at, invites.c.used_at)
    )
    invite = result.mappings().one()
    connection = await db.connection()
    await enqueue_notification(
        connection,
        event_id=f"invite:{invite.id}",
        recipient_key=fingerprint(email),
        kind="invite",
        subject=SUBJECT,
        recipient=email,
        body=invite_message(origin, token),
    )
    await append_admin_action(
        connection,
        admin_id=admin_id,
        action="invite",
        target_kind="invite",
        target_id=invite.id,
        reason="Send invitation",
        outcome="queued",
    )
    await db.commit()
    return invite

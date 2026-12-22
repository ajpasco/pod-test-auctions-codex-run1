from asyncio import timeout
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import dataclass
from datetime import datetime
from typing import Literal
from uuid import UUID, uuid4

from cryptography.fernet import Fernet
from sqlalchemy import and_, case, func, or_, select, text, true, update
from sqlalchemy.dialects.postgresql import Insert, insert
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncEngine
from sqlalchemy.sql.elements import ColumnElement

from app.db.domain import auth_tokens, notifications
from app.notify.preferences import delivery_eligible
from app.telemetry import log_event, report_error

LEASE = text("interval '30 seconds'")
RETRY_DELAY = text("interval '1 minute'")
columns = notifications.c


@asynccontextmanager
async def delivery_transaction(engine: AsyncEngine) -> AsyncIterator[AsyncConnection]:
    # Let PostgreSQL cancel a blocked statement before the client deadline
    # for the whole transaction, including checkout and commit.
    async with timeout(5), engine.begin() as db:
        await db.execute(text("SET LOCAL statement_timeout = '4s'"))
        yield db


def notification_insert(
    *,
    event_id: str,
    recipient_key: str,
    kind: str,
    subject: str,
    recipient: str,
    body: str,
    html: str | None = None,
    user_id: int | None = None,
    seal_key: Fernet | None = None,
    submission_id: UUID | None = None,
) -> Insert:
    payload = {"recipient": recipient}
    parts = {"body": body}
    if html is not None:
        parts["html"] = html
    if seal_key is not None:
        parts = {
            f"sealed_{part}": seal_key.encrypt(value.encode()).decode()
            for part, value in parts.items()
        }
    payload.update(parts)
    if submission_id is not None:
        payload["submission_id"] = str(submission_id)
    return (
        insert(notifications)
        .values(
            event_id=event_id,
            recipient_key=recipient_key,
            user_id=user_id,
            kind=kind,
            subject=subject,
            payload=payload,
        )
        .on_conflict_do_nothing(
            index_elements=[
                notifications.c.event_id,
                notifications.c.recipient_key,
                notifications.c.kind,
            ]
        )
    )


async def enqueue_notification(
    db: AsyncConnection,
    *,
    event_id: str,
    recipient_key: str,
    kind: str,
    subject: str,
    recipient: str,
    body: str,
    html: str | None = None,
    user_id: int | None = None,
    seal_key: Fernet | None = None,
    submission_id: UUID | None = None,
) -> int | None:
    """Write eligible mail in the caller's transaction. Skip opt-outs and duplicate events."""
    if not await delivery_eligible(db, kind, user_id):
        return None
    identifier: int | None = await db.scalar(
        notification_insert(
            event_id=event_id,
            recipient_key=recipient_key,
            kind=kind,
            subject=subject,
            recipient=recipient,
            body=body,
            html=html,
            user_id=user_id,
            seal_key=seal_key,
            submission_id=submission_id,
        ).returning(columns.id)
    )
    return identifier


@dataclass(frozen=True)
class Claim:
    notification_id: int
    delivery_id: UUID
    attempt: int
    submitted_at: datetime | None
    submission_scope: str | None
    kind: str
    subject: str
    payload: object


async def claim_delivery(engine: AsyncEngine, *, notification_id: int | None = None) -> Claim | None:
    due = or_(
        columns.lease_expires_at.is_(None),
        columns.lease_expires_at <= func.clock_timestamp(),
    )
    select_due = (
        select(columns.id)
        .where(columns.status.in_(("pending", "claimed", "reconcile")), due)
        .order_by(func.coalesce(columns.lease_expires_at, columns.created_at), columns.id)
        .limit(1)
        .with_for_update(skip_locked=True)
    )
    if notification_id is not None:
        select_due = select_due.where(columns.id == notification_id)
    async with delivery_transaction(engine) as db:
        result = await db.execute(
            update(notifications)
            .where(columns.id == select_due.scalar_subquery())
            .values(
                status="claimed",
                attempts=columns.attempts + 1,
                delivery_id=func.coalesce(columns.delivery_id, uuid4()),
                claimed_at=func.clock_timestamp(),
                lease_expires_at=func.clock_timestamp() + LEASE,
            )
            .returning(
                columns.id,
                columns.delivery_id,
                columns.attempts,
                columns.submitted_at,
                columns.payload["_submission_scope"].astext.label("submission_scope"),
                columns.kind,
                columns.subject,
                columns.payload,
            )
        )
        row = result.one_or_none()
        if row is None:
            return None
        return Claim(
            row.id,
            row.delivery_id,
            row.attempts,
            row.submitted_at,
            row.submission_scope,
            row.kind,
            row.subject,
            row.payload,
        )


def owned_by(claim: Claim) -> ColumnElement[bool]:
    return and_(
        columns.id == claim.notification_id,
        columns.delivery_id == claim.delivery_id,
        columns.attempts == claim.attempt,
        columns.status == "claimed",
    )


async def mark_submitted(
    engine: AsyncEngine,
    claim: Claim,
    scope: str,
    *,
    reset_token_hash: str | None,
    prior_rejected: bool,
) -> datetime | None:
    needs_reconciliation = False
    async with delivery_transaction(engine) as db:
        owned_lease = and_(owned_by(claim), columns.lease_expires_at > func.clock_timestamp())
        token_active: ColumnElement[bool] = true()
        if claim.kind == "reset_password":
            user_id = await db.scalar(select(columns.user_id).where(owned_lease).with_for_update())
            token_active = (
                select(auth_tokens.c.token_hash).where(
                    auth_tokens.c.token_hash == reset_token_hash,
                    auth_tokens.c.user_id == user_id,
                    auth_tokens.c.kind == "reset_password",
                    auth_tokens.c.used_at.is_(None),
                    auth_tokens.c.expires_at > func.clock_timestamp(),
                )
            ).exists()

        submitted_at: datetime | None = await db.scalar(
            update(notifications)
            .where(owned_lease, token_active)
            .values(
                submitted_at=func.coalesce(columns.submitted_at, func.clock_timestamp()),
                payload=columns.payload.op("||")({"_submission_scope": scope}),
                lease_expires_at=func.clock_timestamp() + LEASE,
            )
            .returning(columns.submitted_at)
        )
        if submitted_at is None and claim.kind == "reset_password":
            # Preserve uncertain submissions for provider reconciliation.
            cancelled = claim.submitted_at is None or prior_rejected
            expired = await db.scalar(
                update(notifications)
                .where(owned_lease, ~token_active)
                .values(
                    status="cancelled" if cancelled else "reconcile",
                    payload=sent_payload() if cancelled else columns.payload,
                    lease_expires_at=None if cancelled else func.clock_timestamp() + RETRY_DELAY,
                    submitted_at=None if cancelled else columns.submitted_at,
                )
                .returning(columns.id)
            )
            needs_reconciliation = expired is not None and not cancelled
    if needs_reconciliation:
        log_event("email_reconciliation_required")
        report_error("email_reconciliation_required")
    return submitted_at


def sent_payload() -> ColumnElement[object]:
    without_sealed = columns.payload.delete_path(["sealed_body"]).delete_path(["sealed_html"])
    return case(
        # Clear plaintext bodies for invitations queued by the previous API too.
        (
            and_(columns.kind == "invite", columns.event_id.like("invite:%")),
            without_sealed.delete_path(["body"]).delete_path(["html"]),
        ),
        else_=without_sealed,
    )


async def finish_delivery(
    engine: AsyncEngine,
    claim: Claim,
    status: Literal["pending", "reconcile", "sent"],
    *,
    receipt: str | None = None,
) -> bool:
    async with delivery_transaction(engine) as db:
        identifier = await db.scalar(
            update(notifications)
            .where(owned_by(claim))
            .values(
                status=status,
                payload=sent_payload() if status == "sent" else columns.payload,
                submitted_at=None if status == "pending" else columns.submitted_at,
                provider_receipt=receipt,
                sent_at=func.clock_timestamp() if status == "sent" else None,
                lease_expires_at=(
                    None if status == "sent" else func.clock_timestamp() + RETRY_DELAY
                ),
            )
            .returning(columns.id)
        )
        return identifier is not None


async def resolve_delivery(
    engine: AsyncEngine,
    *,
    notification_id: int,
    delivery_id: UUID,
    attempt: int,
    outcome: UUID | Literal["definitive-rejection"],
) -> bool:
    """Apply provider evidence to the same unresolved attempt the operator inspected."""
    accepted = isinstance(outcome, UUID)
    async with engine.begin() as db:
        identifier = await db.scalar(
            update(notifications)
            .where(
                columns.id == notification_id,
                columns.delivery_id == delivery_id,
                columns.attempts == attempt,
                columns.submitted_at.is_not(None),
                or_(
                    columns.status == "reconcile",
                    and_(
                        columns.status == "claimed",
                        columns.lease_expires_at <= func.clock_timestamp(),
                    ),
                ),
            )
            .values(
                status="sent" if accepted else "pending",
                payload=sent_payload() if accepted else columns.payload,
                provider_receipt=str(outcome) if accepted else None,
                submitted_at=columns.submitted_at if accepted else None,
                sent_at=func.clock_timestamp() if accepted else None,
                lease_expires_at=None,
            )
            .returning(columns.id)
        )
        return identifier is not None

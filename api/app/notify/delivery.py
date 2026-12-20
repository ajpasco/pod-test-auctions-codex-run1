from dataclasses import replace
from typing import Literal

from sqlalchemy.exc import OperationalError
from sqlalchemy.exc import TimeoutError as PoolTimeout
from sqlalchemy.ext.asyncio import AsyncEngine

from app.notify.provider import Delivery, DeliveryResult, Provider
from app.notify.queue import Claim, claim_delivery, finish_delivery, mark_submitted
from app.telemetry import log_event, report_error


async def deliver_one(
    engine: AsyncEngine, provider: Provider, *, notification_id: int | None = None
) -> bool:
    claim = None
    try:
        claim = await claim_delivery(engine, notification_id=notification_id)
        if claim is not None:
            await deliver_claim(engine, provider, claim)
    except OperationalError, PoolTimeout, TimeoutError:
        # The claim and any submission marker are durable. Leave recovery to
        # the next lease and let this scan advance to other eligible rows.
        log_event("email_delivery_database_stalled")
        report_error("email_delivery_database_stalled")
    return claim is not None


async def deliver_claim(engine: AsyncEngine, provider: Provider, claim: Claim) -> None:
    message = delivery_message(claim)
    if message is None:
        await record_outcome(engine, claim, DeliveryResult("unknown"))
        return

    if claim.submitted_at is not None:
        previous = await provider.lookup(message)
        if previous.status not in {"rejected", "retry_safe"}:
            await record_outcome(engine, claim, previous)
            return

    submitted_at = await mark_submitted(engine, claim, provider.submission_scope)
    if submitted_at is not None:
        result = await provider.submit(replace(message, submitted_at=submitted_at))
        await record_outcome(engine, claim, result)


def delivery_message(claim: Claim) -> Delivery | None:
    if isinstance(claim.payload, dict):
        recipient = claim.payload.get("recipient")
        body = claim.payload.get("body")
        if isinstance(recipient, str) and recipient and isinstance(body, str) and body:
            return Delivery(
                claim.notification_id,
                claim.delivery_id,
                recipient,
                claim.subject,
                body,
                claim.submitted_at,
                claim.submission_scope,
            )
    return None


async def record_outcome(engine: AsyncEngine, claim: Claim, result: DeliveryResult) -> None:
    if result.status == "accepted" and result.receipt:
        await finish_delivery(engine, claim, "sent", receipt=result.receipt)
        return

    status: Literal["pending", "reconcile"]
    if result.status == "rejected":
        status = "pending"
        event = "email_delivery_rejected"
    else:
        status = "reconcile"
        event = "email_reconciliation_required"
    if await finish_delivery(engine, claim, status):
        log_event(event)
        report_error(event)

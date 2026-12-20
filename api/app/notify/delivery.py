from typing import Literal

from sqlalchemy.ext.asyncio import AsyncEngine

from app.notify.provider import Delivery, DeliveryResult, Provider
from app.notify.queue import Claim, claim_delivery, finish_delivery, mark_submitted
from app.telemetry import log_event, report_error


async def deliver_one(
    engine: AsyncEngine, provider: Provider, *, notification_id: int | None = None
) -> bool:
    claim = await claim_delivery(engine, notification_id=notification_id)
    if claim is None:
        return False

    message = delivery_message(claim)
    if message is None:
        await record_outcome(engine, claim, DeliveryResult("unknown"))
        return True

    if claim.needs_lookup:
        previous = await provider.lookup(message)
        if previous.status not in {"rejected", "retry_safe"}:
            await record_outcome(engine, claim, previous)
            return True

    if await mark_submitted(engine, claim):
        await record_outcome(engine, claim, await provider.submit(message))
    return True


def delivery_message(claim: Claim) -> Delivery | None:
    if isinstance(claim.payload, dict):
        recipient = claim.payload.get("recipient")
        body = claim.payload.get("body")
        if isinstance(recipient, str) and recipient and isinstance(body, str) and body:
            return Delivery(claim.notification_id, claim.delivery_id, recipient, claim.subject, body)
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

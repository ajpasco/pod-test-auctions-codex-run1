from dataclasses import replace
from typing import Literal

from cryptography.fernet import Fernet, InvalidToken
from sqlalchemy.exc import OperationalError
from sqlalchemy.exc import TimeoutError as PoolTimeout
from sqlalchemy.ext.asyncio import AsyncEngine

from app.accounts.sessions import fingerprint
from app.notify.provider import Delivery, DeliveryResult, Provider
from app.notify.queue import Claim, claim_delivery, finish_delivery, mark_submitted
from app.notify.templates.reset_password import reset_message_token
from app.telemetry import log_event, report_error


class PayloadDecryptionError(ValueError):
    pass


async def deliver_one(
    engine: AsyncEngine,
    provider: Provider,
    *,
    notification_id: int | None = None,
    seal_key: Fernet | None = None,
) -> bool:
    claim = None
    try:
        claim = await claim_delivery(engine, notification_id=notification_id)
        if claim is not None:
            await deliver_claim(engine, provider, claim, seal_key)
    except OperationalError, PoolTimeout, TimeoutError:
        # The claim and any submission marker are durable. Leave recovery to
        # the next lease and let this scan advance to other eligible rows.
        log_event("email_delivery_database_stalled")
        report_error("email_delivery_database_stalled")
    return claim is not None


async def deliver_claim(
    engine: AsyncEngine, provider: Provider, claim: Claim, seal_key: Fernet | None
) -> None:
    try:
        message = delivery_message(claim, seal_key)
    except PayloadDecryptionError:
        if await finish_delivery(
            engine, claim, "pending" if claim.submitted_at is None else "reconcile"
        ):
            log_event("email_payload_decryption_failed")
            report_error("email_payload_decryption_failed")
        return
    if message is None:
        await record_outcome(engine, claim, DeliveryResult("unknown"))
        return

    prior_rejected = False
    if claim.submitted_at is not None:
        previous = await provider.lookup(message)
        if previous.status not in {"rejected", "retry_safe"}:
            await record_outcome(engine, claim, previous)
            return
        prior_rejected = previous.status == "rejected"

    token = reset_message_token(message.body) if claim.kind == "reset_password" else None
    submitted_at = await mark_submitted(
        engine,
        claim,
        provider.submission_scope,
        reset_token_hash=fingerprint(token) if token is not None else None,
        prior_rejected=prior_rejected,
    )
    if submitted_at is not None:
        result = await provider.submit(replace(message, submitted_at=submitted_at))
        await record_outcome(engine, claim, result)


def delivery_message(claim: Claim, seal_key: Fernet | None) -> Delivery | None:
    if isinstance(claim.payload, dict):
        recipient = claim.payload.get("recipient")
        body = message_part(claim.payload, "body", seal_key)
        html = message_part(claim.payload, "html", seal_key)
        if isinstance(recipient, str) and recipient and isinstance(body, str) and body:
            return Delivery(
                claim.notification_id,
                claim.delivery_id,
                recipient,
                claim.subject,
                body,
                claim.submitted_at,
                claim.submission_scope,
                html=html if isinstance(html, str) else None,
            )
    return None


def message_part(payload: dict[str, object], part: str, seal_key: Fernet | None) -> object:
    sealed_part = f"sealed_{part}"
    if sealed_part not in payload:
        return payload.get(part)
    sealed = payload[sealed_part]
    if seal_key is None or not isinstance(sealed, str):
        raise PayloadDecryptionError
    try:
        return seal_key.decrypt(sealed.encode()).decode()
    except (InvalidToken, UnicodeDecodeError) as error:
        raise PayloadDecryptionError from error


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

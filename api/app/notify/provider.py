import asyncio
import json
from dataclasses import dataclass
from http.client import HTTPException
from typing import Literal, Protocol
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, Request, build_opener
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncEngine

from app.db.models import BaselineMessage
from app.settings import Settings


@dataclass(frozen=True)
class Delivery:
    notification_id: int
    delivery_id: UUID
    recipient: str
    subject: str
    body: str


@dataclass(frozen=True)
class DeliveryResult:
    status: Literal["accepted", "rejected", "retry_safe", "unknown"]
    receipt: str | None = None


class Provider(Protocol):
    async def submit(self, message: Delivery) -> DeliveryResult: ...

    async def lookup(self, message: Delivery) -> DeliveryResult:
        """Return rejected only when the earlier submission cannot be accepted later."""
        ...


class LocalSink:
    def __init__(self, engine: AsyncEngine) -> None:
        self._engine = engine

    # Generated Story 0 sink IDs are positive. The negative ID is reserved for
    # this local notification and lets the same insert survive a replay.
    async def submit(self, message: Delivery) -> DeliveryResult:
        async with self._engine.begin() as db:
            await db.execute(
                insert(BaselineMessage)
                .values(id=-message.notification_id, subject=message.subject)
                .on_conflict_do_nothing(index_elements=[BaselineMessage.id])
            )
        return DeliveryResult("accepted", f"local:{message.delivery_id}")

    async def lookup(self, message: Delivery) -> DeliveryResult:
        async with self._engine.connect() as db:
            identifier = await db.scalar(
                select(BaselineMessage.id).where(BaselineMessage.id == -message.notification_id)
            )
        if identifier is None:
            # The sink insert is idempotent even if an earlier worker is still running.
            return DeliveryResult("retry_safe")
        return DeliveryResult("accepted", f"local:{message.delivery_id}")


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(
        self,
        req: Request,
        fp: object,
        code: int,
        msg: str,
        headers: object,
        newurl: str,
    ) -> None:
        return None


class Postmark:
    def __init__(self, sender: str, token: str) -> None:
        self._sender = sender
        self._token = token

    def _request(self, path: str, payload: dict[str, object] | None = None) -> tuple[int, object]:
        request = Request(
            f"https://api.postmarkapp.com{path}",
            data=json.dumps(payload).encode() if payload is not None else None,
            headers={
                "Accept": "application/json",
                "Content-Type": "application/json",
                "X-Postmark-Server-Token": self._token,
            },
        )
        opener = build_opener(NoRedirect())
        try:
            try:
                response = opener.open(request, timeout=10)  # noqa: S310
            except HTTPError as error:
                response = error
            with response:
                return response.code, json.loads(response.read(262_144))
        except OSError, HTTPException, ValueError:
            return 0, None

    async def submit(self, message: Delivery) -> DeliveryResult:
        code, response = await asyncio.to_thread(
            self._request,
            "/email",
            {
                "From": self._sender,
                "To": message.recipient,
                "Subject": message.subject,
                "TextBody": message.body,
                "MessageStream": "outbound",
                "Metadata": {"delivery_id": str(message.delivery_id)},
                "TrackOpens": False,
                "TrackLinks": "None",
            },
        )
        if isinstance(response, dict):
            error = response.get("ErrorCode")
            if code == 200 and type(error) is int and error == 0:
                return accepted_receipt(response.get("MessageID"))
            # A structured Postmark 422 is a synchronous rejection of this submission.
            if code == 422 and type(error) is int and error > 0:
                return DeliveryResult("rejected")
        return DeliveryResult("unknown")

    async def lookup(self, message: Delivery) -> DeliveryResult:
        query = urlencode(
            {"count": 2, "offset": 0, "metadata_delivery_id": str(message.delivery_id)}
        )
        code, response = await asyncio.to_thread(self._request, f"/messages/outbound?{query}")
        if code != 200 or not isinstance(response, dict) or response.get("TotalCount") != 1:
            return DeliveryResult("unknown")
        messages = response.get("Messages")
        if not isinstance(messages, list) or len(messages) != 1 or not isinstance(messages[0], dict):
            return DeliveryResult("unknown")
        record = messages[0]
        metadata = record.get("Metadata")
        if isinstance(metadata, dict) and metadata.get("delivery_id") == str(message.delivery_id):
            return accepted_receipt(record.get("MessageID"))
        return DeliveryResult("unknown")


def accepted_receipt(receipt: object) -> DeliveryResult:
    if isinstance(receipt, str):
        try:
            identifier = UUID(receipt)
        except ValueError:
            pass
        else:
            return DeliveryResult("accepted", str(identifier))
    return DeliveryResult("unknown")


def select_provider(settings: Settings, engine: AsyncEngine) -> Provider:
    if settings.local:
        return LocalSink(engine)
    if settings.mail_from is None or settings.postmark_api_token is None:
        raise ValueError("Hosted delivery requires worker mail settings")
    return Postmark(settings.mail_from, settings.postmark_api_token)

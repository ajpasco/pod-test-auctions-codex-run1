import asyncio
import json
from collections.abc import Awaitable, Callable
from contextlib import suppress
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from hashlib import sha256
from typing import Literal, Protocol
from urllib.parse import urlencode
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncEngine

from app.db.models import BaselineMessage
from app.notify.queue import delivery_transaction
from app.settings import Settings

PROVIDER_DEADLINE = 10
MAX_PROVIDER_RESPONSE = 262_144


@dataclass(frozen=True)
class Delivery:
    notification_id: int
    delivery_id: UUID
    recipient: str
    subject: str
    body: str
    submitted_at: datetime | None = None
    submission_scope: str | None = None
    html: str | None = None


@dataclass(frozen=True)
class DeliveryResult:
    status: Literal["accepted", "rejected", "retry_safe", "unknown"]
    receipt: str | None = None


class Provider(Protocol):
    @property
    def submission_scope(self) -> str: ...

    async def submit(self, message: Delivery) -> DeliveryResult: ...

    async def lookup(self, message: Delivery) -> DeliveryResult:
        """Return rejected only when the earlier submission cannot be accepted later."""
        ...


class LocalSink:
    submission_scope = "local"

    def __init__(self, engine: AsyncEngine) -> None:
        self._engine = engine

    # Generated Story 0 sink IDs are positive. The negative ID is reserved for
    # this local notification and lets the same insert survive a replay.
    async def submit(self, message: Delivery) -> DeliveryResult:
        async with delivery_transaction(self._engine) as db:
            await db.execute(
                insert(BaselineMessage)
                .values(id=-message.notification_id, subject=message.subject)
                .on_conflict_do_nothing(index_elements=[BaselineMessage.id])
            )
        return DeliveryResult("accepted", f"local:{message.delivery_id}")

    async def lookup(self, message: Delivery) -> DeliveryResult:
        if message.submission_scope not in {None, self.submission_scope}:
            return DeliveryResult("unknown")
        async with delivery_transaction(self._engine) as db:
            identifier = await db.scalar(
                select(BaselineMessage.id).where(BaselineMessage.id == -message.notification_id)
            )
        if identifier is None:
            # The sink insert is idempotent even if an earlier worker is still running.
            return DeliveryResult("retry_safe")
        return DeliveryResult("accepted", f"local:{message.delivery_id}")


async def request_json(
    url: str, headers: dict[str, str], payload: dict[str, object] | None
) -> tuple[int, object]:
    if not url.startswith(("https://api.resend.com/", "https://api.postmarkapp.com/")):
        raise ValueError("Unsupported mail API endpoint")
    if any("\r" in value or "\n" in value for value in headers.values()):
        return 0, None

    # Pass private headers and message fields on stdin so they stay out of process arguments.
    config = [f"url = {json.dumps(url)}"]
    request_headers = {"Accept": "application/json", "Content-Type": "application/json", **headers}
    for name, value in request_headers.items():
        config.append(f"header = {json.dumps(f'{name}: {value}', ensure_ascii=False)}")
    if payload is not None:
        config.append(f"data-binary = {json.dumps(json.dumps(payload))}")

    try:
        process = await asyncio.create_subprocess_exec(  # noqa: S603, S607
            "curl",
            "--disable",
            "--silent",
            "--proto",
            "=https",
            "--max-time",
            str(PROVIDER_DEADLINE),
            "--max-filesize",
            str(MAX_PROVIDER_RESPONSE),
            "--write-out",
            "\n%{http_code}",
            "--config",
            "-",
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.DEVNULL,
        )
        try:
            output, _ = await process.communicate("\n".join(config).encode())
        except asyncio.CancelledError, OSError:
            # Stalled DNS, connections and response reads all end with this process.
            with suppress(ProcessLookupError):
                process.kill()
            await process.communicate()
            raise
        if process.returncode != 0:
            return 0, None
        body, _, status = output.rpartition(b"\n")
        return int(status), json.loads(body)
    except OSError, ValueError:
        return 0, None


async def provider_call[**P, T](
    call: Callable[P, Awaitable[T]], *args: P.args, **kwargs: P.kwargs
) -> T | None:
    try:
        async with asyncio.timeout(PROVIDER_DEADLINE):
            return await call(*args, **kwargs)
    except TimeoutError:
        # The underlying request may still reach the provider or have been accepted.
        return None


class Resend:
    def __init__(self, sender: str, api_key: str) -> None:
        self._sender = sender
        self._api_key = api_key
        self.submission_scope = f"resend:{sha256(api_key.encode()).hexdigest()}"

    @staticmethod
    def within_replay_window(message: Delivery) -> bool:
        # Resend retains keys for 24 hours. Allow an hour for clock skew and request latency.
        return message.submitted_at is not None and datetime.now(
            UTC
        ) < message.submitted_at + timedelta(hours=23)

    async def lookup(self, message: Delivery) -> DeliveryResult:
        if message.submission_scope == self.submission_scope and self.within_replay_window(message):
            return DeliveryResult("retry_safe")
        return DeliveryResult("unknown")

    async def submit(self, message: Delivery) -> DeliveryResult:
        return await provider_call(self._submit, message) or DeliveryResult("unknown")

    async def _submit(self, message: Delivery) -> DeliveryResult:
        if not self.within_replay_window(message):
            return DeliveryResult("unknown")
        key = str(message.delivery_id)
        code, response = await request_json(
            "https://api.resend.com/emails",
            {"Authorization": f"Bearer {self._api_key}", "Idempotency-Key": key},
            {
                "from": self._sender,
                "to": [message.recipient],
                "subject": message.subject,
                "text": message.body,
                **({"html": message.html} if message.html else {}),
                "tags": [{"name": "delivery_id", "value": key}],
            },
        )
        if code == 200 and isinstance(response, dict):
            return accepted_receipt(response.get("id"))
        # A failed replay cannot establish that the earlier request was rejected.
        return DeliveryResult("unknown")


class Postmark:
    submission_scope = "postmark"

    def __init__(self, sender: str, token: str) -> None:
        self._sender = sender
        self._token = token

    async def _request(
        self, path: str, payload: dict[str, object] | None = None
    ) -> tuple[int, object]:
        return await request_json(
            f"https://api.postmarkapp.com{path}",
            {"X-Postmark-Server-Token": self._token},
            payload,
        )

    async def submit(self, message: Delivery) -> DeliveryResult:
        result = await provider_call(
            self._request,
            "/email",
            {
                "From": self._sender,
                "To": message.recipient,
                "Subject": message.subject,
                "TextBody": message.body,
                **({"HtmlBody": message.html} if message.html else {}),
                "MessageStream": "outbound",
                "Metadata": {"delivery_id": str(message.delivery_id)},
                "TrackOpens": False,
                "TrackLinks": "None",
            },
        )
        if result is None:
            return DeliveryResult("unknown")
        code, response = result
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
        result = await provider_call(self._request, f"/messages/outbound?{query}")
        if result is None:
            return DeliveryResult("unknown")
        code, response = result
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
    if settings.mail_from is None or settings.resend_api_key is None:
        raise ValueError("Hosted delivery requires worker mail settings")
    return Resend(settings.mail_from, settings.resend_api_key)

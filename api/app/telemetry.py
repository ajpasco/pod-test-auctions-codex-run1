import json
import logging

import sentry_sdk
from sentry_sdk.types import Event, Hint

LOGGER = logging.getLogger("uvicorn.error")
EVENT_NAMES = frozenset(
    {
        "request_failed",
        "worker_failed",
        "worker_stale",
        "controlled_error",
        "email_delivery_rejected",
        "email_delivery_database_stalled",
        "email_payload_decryption_failed",
        "email_reconciliation_required",
        "email_scan_scheduling_stalled",
        "password_reset_request_unreadable",
        "password_reset_scan_stalled",
    }
)


def scrub_event(event: Event, _hint: Hint) -> Event:
    # Build from a short allowlist so URLs, bodies and exception messages cannot escape.
    clean: Event = {}
    for key in ("event_id", "timestamp", "level", "environment", "platform"):
        if key in event:
            clean[key] = event[key]
    name = event.get("message")
    if not isinstance(name, str) or name not in EVENT_NAMES:
        name = "request_failed"
    clean["message"] = name
    clean["fingerprint"] = [name]
    return clean


def configure_telemetry(dsn: str | None, environment: str) -> None:
    if dsn:
        sentry_sdk.init(
            dsn=dsn,
            environment=environment,
            default_integrations=False,
            before_send=scrub_event,
        )


def report_error(name: str) -> None:
    if name in EVENT_NAMES:
        sentry_sdk.capture_message(name, level="error")


def log_request(request_id: str, status: int) -> None:
    LOGGER.info(json.dumps({"event": "http_request", "request_id": request_id, "status": status}))


def log_event(name: str) -> None:
    if name in EVENT_NAMES:
        LOGGER.error(json.dumps({"event": name}))

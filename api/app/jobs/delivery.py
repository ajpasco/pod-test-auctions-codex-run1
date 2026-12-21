import argparse
import asyncio
import time
from asyncio import timeout
from contextlib import suppress
from typing import Literal
from uuid import UUID

from cryptography.fernet import Fernet
from procrastinate import App, JobContext, exceptions
from psycopg import OperationalError
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncEngine

from app.db.engine import make_engine
from app.notify.delivery import deliver_one
from app.notify.provider import Provider
from app.notify.queue import resolve_delivery
from app.settings import load_settings
from app.telemetry import log_event, report_error

EMAIL_QUEUE = "email"
SCAN_TASK = "scan_email_deliveries"
SCAN_LOCK = "email-delivery-scan"
SCAN_DEFER_TIMEOUT = 5
SCAN_STALL_ALERT_AFTER = 60


async def discard_stalled_delivery_jobs(engine: AsyncEngine) -> None:
    # Notification leases carry the work. Removing a dead job releases its scan lock.
    async with engine.begin() as db:
        # Procrastinate's delete trigger resolves its tables on the search path.
        await db.execute(text("SET LOCAL search_path TO lotline_queue"))
        await db.execute(
            text("""
                DELETE FROM lotline_queue.procrastinate_jobs AS job
                WHERE job.queue_name = :queue AND job.status = 'doing'
                  AND NOT EXISTS (
                      SELECT 1 FROM lotline_queue.procrastinate_workers AS worker
                      WHERE worker.id = job.worker_id
                        AND worker.last_heartbeat >= now() - interval '30 seconds'
                  )
            """),
            {"queue": EMAIL_QUEUE},
        )


async def drain_deliveries(
    engine: AsyncEngine, provider: Provider, *, seal_key: Fernet | None = None
) -> None:
    for _ in range(20):
        if not await deliver_one(engine, provider, seal_key=seal_key):
            return


async def schedule_email_scans(queue: App) -> None:
    scan = queue.tasks[SCAN_TASK]
    first_failure: float | None = None
    alerted = False
    while True:
        attempt_started = time.monotonic()
        try:
            # A waiting scan covers the same rows. Keep the timestamp for older workers.
            with suppress(exceptions.AlreadyEnqueued):
                async with timeout(SCAN_DEFER_TIMEOUT):
                    await scan.defer_async(timestamp=int(time.time()))
        except (TimeoutError, exceptions.ConnectorException) as error:
            if isinstance(error, exceptions.ConnectorException) and not isinstance(
                error.__cause__, OperationalError
            ):
                raise
            if first_failure is None:
                first_failure = attempt_started
            if not alerted and time.monotonic() - first_failure >= SCAN_STALL_ALERT_AFTER:
                log_event("email_scan_scheduling_stalled")
                report_error("email_scan_scheduling_stalled")
                alerted = True
        else:
            first_failure = None
            alerted = False
        await asyncio.sleep(5)


def register_delivery_jobs(
    queue: App, engine: AsyncEngine, provider: Provider, *, seal_key: Fernet | None = None
) -> None:
    @queue.task(name="deliver_notification", queue=EMAIL_QUEUE, pass_context=True)
    async def deliver_notification(context: JobContext, notification_id: int) -> None:
        if context.job.queue == EMAIL_QUEUE:
            await deliver_one(engine, provider, notification_id=notification_id, seal_key=seal_key)

    @queue.task(
        name=SCAN_TASK,
        queue=EMAIL_QUEUE,
        lock=SCAN_LOCK,
        queueing_lock=SCAN_LOCK,
        pass_context=True,
    )
    async def scan_email_deliveries(context: JobContext, timestamp: int) -> None:
        # The new scanner also recovers rows behind jobs queued by older workers.
        if context.job.queue == EMAIL_QUEUE:
            await drain_deliveries(engine, provider, seal_key=seal_key)


async def apply_operator_resolution(
    notification_id: int,
    delivery_id: UUID,
    attempt: int,
    outcome: UUID | Literal["definitive-rejection"],
) -> bool:
    settings = load_settings("worker")
    engine = make_engine(settings.database_connect_args)
    try:
        return await resolve_delivery(
            engine,
            notification_id=notification_id,
            delivery_id=delivery_id,
            attempt=attempt,
            outcome=outcome,
        )
    finally:
        await engine.dispose()


def main() -> None:
    parser = argparse.ArgumentParser(description="Record a definitive provider email outcome.")
    parser.add_argument("notification_id", type=int)
    parser.add_argument("delivery_id", type=UUID)
    parser.add_argument("attempt", type=int)
    outcome = parser.add_mutually_exclusive_group(required=True)
    outcome.add_argument("--accepted-receipt", type=UUID, metavar="UUID")
    outcome.add_argument("--definitively-rejected", action="store_true")
    args = parser.parse_args()
    receipt: UUID | None = args.accepted_receipt
    evidence: UUID | Literal["definitive-rejection"] = receipt or "definitive-rejection"
    try:
        resolved = asyncio.run(
            apply_operator_resolution(args.notification_id, args.delivery_id, args.attempt, evidence)
        )
    except IntegrityError:
        raise SystemExit("Resolution conflicts with existing delivery records.") from None
    if not resolved:
        raise SystemExit("No matching unresolved attempt without an active lease.")
    print("Delivery outcome recorded.")


if __name__ == "__main__":
    main()

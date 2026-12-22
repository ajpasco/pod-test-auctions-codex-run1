import argparse
import asyncio
import logging
from uuid import uuid4

import sentry_sdk
from procrastinate import App, PsycopgConnector
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncEngine

from app.accounts.password_reset import scan_password_resets
from app.accounts.sessions import purge_expired_attempts
from app.auctions.photos import PHOTO_QUEUE
from app.auctions.tasks import close_due_auctions as close_due_auctions
from app.auctions.tasks import prepare_photo
from app.db.engine import make_engine
from app.jobs.activate_lot import scan_scheduled_lots
from app.jobs.delivery import (
    EMAIL_QUEUE,
    discard_stalled_delivery_jobs,
    register_delivery_jobs,
    schedule_email_scans,
)
from app.jobs.photos import recover_stalled_photo_jobs, register_photo_jobs
from app.log.tasks import publish_fingerprint
from app.maintenance_tasks import nightly_backup
from app.notify.provider import select_provider
from app.notify.tasks import queue_ending_soon_reminders
from app.payments.tasks import (
    expire_order,
    prepare_final_checkout,
    process_payment_event,
    reconcile_checkout,
)
from app.settings import load_settings
from app.telemetry import configure_telemetry, log_event, report_error


async def heartbeat(engine: AsyncEngine) -> None:
    worker_id = str(uuid4())
    while True:
        async with engine.begin() as connection:
            await connection.execute(
                text(
                    "INSERT INTO worker_heartbeats (worker_id, seen_at) VALUES (:id, now()) "
                    "ON CONFLICT (worker_id) DO UPDATE SET seen_at = excluded.seen_at"
                ),
                {"id": worker_id},
            )
            await connection.execute(
                text("DELETE FROM worker_heartbeats WHERE seen_at < now() - interval '1 day'")
            )
            await purge_expired_attempts(connection)
        await discard_stalled_delivery_jobs(engine)
        await recover_stalled_photo_jobs(engine)
        await asyncio.sleep(10)


def register_tasks(queue: App) -> None:
    queue.task(name="prepare_photo")(prepare_photo)
    queue.task(name="queue_ending_soon_reminders")(queue_ending_soon_reminders)
    queue.task(name="publish_fingerprint")(publish_fingerprint)
    queue.task(name="process_payment_event")(process_payment_event)
    queue.task(name="prepare_final_checkout")(prepare_final_checkout)
    queue.task(name="reconcile_checkout")(reconcile_checkout)
    queue.task(name="expire_order")(expire_order)
    queue.task(name="nightly_backup")(nightly_backup)


async def run(*, photos_only: bool = False) -> None:
    settings = load_settings("worker")
    if photos_only and settings.environment != "test":
        raise ValueError("--photos-only requires APP_ENV=test")
    configure_telemetry(settings.sentry_dsn, settings.environment)
    engine = make_engine(settings.database_connect_args)
    queue = App(
        connector=PsycopgConnector(
            kwargs={**settings.database_connect_args, "options": "-c search_path=lotline_queue"},
        )
    )
    register_photo_jobs(queue, engine, settings.photo_storage)
    if not photos_only:
        register_tasks(queue)
        register_delivery_jobs(
            queue, engine, select_provider(settings, engine), seal_key=settings.seal_key
        )
    try:
        async with queue.open_async(), asyncio.TaskGroup() as tasks:
            background = [tasks.create_task(heartbeat(engine))]
            queues = [PHOTO_QUEUE]
            if not photos_only:
                queues.append("default")
                background.append(tasks.create_task(scan_scheduled_lots(engine)))
                background.append(tasks.create_task(scan_password_resets(engine, settings)))
                background.append(tasks.create_task(schedule_email_scans(queue)))
                background.append(
                    tasks.create_task(
                        queue.run_worker_async(
                            queues=[EMAIL_QUEUE],
                            install_signal_handlers=False,
                            shutdown_graceful_timeout=10,
                            delete_jobs="successful",
                        )
                    )
                )
            try:
                await queue.run_worker_async(queues=queues, shutdown_graceful_timeout=10)
            finally:
                for task in background:
                    task.cancel()
    finally:
        await engine.dispose()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--photos-only", action="store_true", help="Run only photo jobs in tests.")
    args = parser.parse_args()
    logging.basicConfig(level=logging.ERROR)
    for logger_name in ("procrastinate", "psycopg", "psycopg.pool"):
        logger = logging.getLogger(logger_name)
        logger.addHandler(logging.NullHandler())
        logger.propagate = False
    finished = False
    try:
        asyncio.run(run(photos_only=args.photos_only))
        finished = True
    finally:
        if not finished:
            log_event("worker_failed")
            report_error("worker_failed")
            sentry_sdk.flush(timeout=2)
            # Exit with a status without displaying exception data.
            raise SystemExit(1)


if __name__ == "__main__":
    main()

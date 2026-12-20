import asyncio
import logging
from uuid import uuid4

import sentry_sdk
from procrastinate import App, PsycopgConnector
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncEngine

from app.db.engine import make_engine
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
        await asyncio.sleep(10)


async def run() -> None:
    settings = load_settings("worker")
    configure_telemetry(settings.sentry_dsn, settings.environment)
    engine = make_engine(settings.database_url)
    queue = App(
        connector=PsycopgConnector(
            conninfo=settings.database_url,
            kwargs={"options": "-c search_path=lotline_queue"},
        )
    )
    try:
        async with queue.open_async(), asyncio.TaskGroup() as tasks:
            next_heartbeat = tasks.create_task(heartbeat(engine))
            try:
                await queue.run_worker_async(shutdown_graceful_timeout=10)
            finally:
                next_heartbeat.cancel()
    finally:
        await engine.dispose()


def main() -> None:
    logging.basicConfig(level=logging.ERROR)
    for logger_name in ("procrastinate", "psycopg", "psycopg.pool"):
        logger = logging.getLogger(logger_name)
        logger.addHandler(logging.NullHandler())
        logger.propagate = False
    finished = False
    try:
        asyncio.run(run())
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

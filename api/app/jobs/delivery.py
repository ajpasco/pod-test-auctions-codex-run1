from procrastinate import App, JobContext
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncEngine

from app.notify.delivery import deliver_one
from app.notify.provider import Provider

EMAIL_QUEUE = "email"
SCAN_LOCK = "email-delivery-scan"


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


async def drain_deliveries(engine: AsyncEngine, provider: Provider) -> None:
    for _ in range(20):
        if not await deliver_one(engine, provider):
            return


def register_delivery_jobs(queue: App, engine: AsyncEngine, provider: Provider) -> None:
    @queue.task(name="deliver_notification", queue=EMAIL_QUEUE, pass_context=True)
    async def deliver_notification(context: JobContext, notification_id: int) -> None:
        if context.job.queue == EMAIL_QUEUE:
            await deliver_one(engine, provider, notification_id=notification_id)

    @queue.task(
        name="scan_email_deliveries",
        queue=EMAIL_QUEUE,
        lock=SCAN_LOCK,
        queueing_lock=SCAN_LOCK,
        pass_context=True,
    )
    async def scan_email_deliveries(context: JobContext, timestamp: int) -> None:
        # The new scanner also recovers rows behind jobs queued by older workers.
        if context.job.queue == EMAIL_QUEUE:
            await drain_deliveries(engine, provider)

    queue.periodic(cron="* * * * * */5", periodic_id="email")(scan_email_deliveries)

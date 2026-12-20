from procrastinate import App
from sqlalchemy.ext.asyncio import AsyncEngine

from app.notify.delivery import deliver_one
from app.notify.provider import Provider


async def drain_deliveries(engine: AsyncEngine, provider: Provider) -> None:
    for _ in range(20):
        if not await deliver_one(engine, provider):
            return


def register_delivery_jobs(queue: App, engine: AsyncEngine, provider: Provider) -> None:
    @queue.task(name="deliver_notification")
    async def deliver_notification(notification_id: int) -> None:
        await deliver_one(engine, provider, notification_id=notification_id)

    async def scan_email_deliveries(timestamp: int) -> None:
        await drain_deliveries(engine, provider)

    scan = queue.task(name="scan_email_deliveries")(scan_email_deliveries)
    queue.periodic(cron="* * * * * */5", periodic_id="email")(scan)

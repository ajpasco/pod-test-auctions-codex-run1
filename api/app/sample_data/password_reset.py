"""Seed the disposable reset account and deliver its reset mail to the local sink."""

import asyncio

from sqlalchemy import Connection, select

from app.accounts.password_reset import issue_pending_resets
from app.db.domain import notifications, users
from app.db.engine import make_engine
from app.notify.delivery import deliver_one
from app.notify.provider import Delivery, DeliveryResult, LocalSink
from app.sample_data.accounts import DEMO_ARGON2_DIGEST
from app.sample_data.common import DEMO, database_time, put
from app.settings import load_settings, require_developer_environment

EMAIL = "demo-reset@lotline.invalid"


def seed(db: Connection) -> None:
    put(
        db,
        users,
        id=DEMO + 30,
        email=EMAIL,
        display_name="Sample Password Reset",
        password_hash=DEMO_ARGON2_DIGEST,
        email_confirmed_at=database_time(db),
    )


class SampleResetSink(LocalSink):
    message: Delivery | None = None

    async def submit(self, message: Delivery) -> DeliveryResult:
        result = await super().submit(message)
        if result.status == "accepted":
            self.message = message
        return result


async def deliver_sample_reset() -> Delivery:
    settings = load_settings("worker")
    engine = make_engine(settings.database_connect_args)
    try:
        await issue_pending_resets(engine, settings)
        async with engine.connect() as db:
            notification_id = await db.scalar(
                select(notifications.c.id)
                .where(
                    notifications.c.kind == "reset_password",
                    notifications.c.payload["recipient"].astext == EMAIL,
                    notifications.c.status == "pending",
                )
                .order_by(notifications.c.id.desc())
                .limit(1)
            )
        sink = SampleResetSink(engine)
        if notification_id is not None:
            await deliver_one(
                engine, sink, notification_id=notification_id, seal_key=settings.seal_key
            )
        if sink.message is None:
            raise SystemExit("No sample reset email was delivered to the local sink")
        if sink.message.recipient != EMAIL:
            raise SystemExit("Sample reset email was delivered to an unexpected recipient")
        return sink.message
    finally:
        await engine.dispose()


def main() -> None:
    require_developer_environment()
    message = asyncio.run(deliver_sample_reset())
    link = next(word for word in message.body.split() if word.startswith("http"))
    print(link)


if __name__ == "__main__":
    main()

from sqlalchemy import Connection

from app.notify.queue import notification_insert


def seed(db: Connection) -> None:
    db.execute(
        notification_insert(
            event_id="sample:delivery",
            recipient_key="sample:operator",
            kind="proof",
            subject="Sample durable Lotline delivery",
            recipient="delivery@lotline.invalid",
            body="This message demonstrates the local delivery queue and message sink.",
        )
    )

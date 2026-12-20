from sqlalchemy import Connection, cast, func
from sqlalchemy.dialects.postgresql import JSONB, insert

from app.db.domain import notifications
from app.sample_data.common import BUYER, SELLER, SOLD


def seed(db: Connection) -> None:
    for identifier, recipient, label, kind, subject in (
        (SOLD, BUYER, "bidder", "won", "You won the sample lot"),
        (SOLD + 1, SELLER, "seller", "sold", "Your sample lot sold"),
    ):
        event_id = f"auction:{SOLD}:closed"
        recipient_key = f"demo:{recipient}"
        message = {"recipient": f"demo-{label}@lotline.invalid", "body": subject}
        sample = insert(notifications).values(
            id=identifier,
            event_id=event_id,
            recipient_key=recipient_key,
            user_id=recipient,
            kind=kind,
            subject=subject,
            payload={
                "order_id": SOLD,
                "auction_id": SOLD,
                **message,
            },
        )
        existing = notifications.c
        db.execute(
            sample.on_conflict_do_update(
                index_elements=[existing.id],
                set_={
                    "payload": func.coalesce(existing.payload, cast({}, JSONB)).op("||")(
                        cast(message, JSONB)
                    )
                },
                where=(existing.event_id == event_id)
                & (existing.recipient_key == recipient_key)
                & (existing.kind == kind),
            )
        )

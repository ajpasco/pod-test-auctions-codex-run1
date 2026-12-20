from sqlalchemy import Connection

from app.db.domain import notifications
from app.sample_data.common import BUYER, SELLER, SOLD, put


def seed(db: Connection) -> None:
    for identifier, recipient, label, kind, subject in (
        (SOLD, BUYER, "bidder", "won", "You won the sample lot"),
        (SOLD + 1, SELLER, "seller", "sold", "Your sample lot sold"),
    ):
        put(
            db,
            notifications,
            id=identifier,
            event_id=f"auction:{SOLD}:closed",
            recipient_key=f"demo:{recipient}",
            user_id=recipient,
            kind=kind,
            subject=subject,
            payload={
                "order_id": SOLD,
                "auction_id": SOLD,
                "recipient": f"demo-{label}@lotline.invalid",
                "body": subject,
            },
        )

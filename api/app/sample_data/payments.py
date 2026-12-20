from datetime import timedelta
from uuid import UUID

from sqlalchemy import Connection

from app.db.domain import orders, payment_events, payment_sessions
from app.sample_data.common import BUYER, CLOSED_AT, SELLER, SOLD, put


def seed(db: Connection) -> None:
    deadline = CLOSED_AT + timedelta(hours=48)
    paid_at = CLOSED_AT + timedelta(hours=1)
    put(
        db,
        orders,
        id=SOLD,
        auction_id=SOLD,
        buyer_id=BUYER,
        seller_id=SELLER,
        final_price_cents=84_500,
        fee_cents=4_225,
        seller_amount_cents=80_275,
        status="paid",
        closed_at=CLOSED_AT,
        deadline_at=deadline,
        paid_at=paid_at,
        provider_payment_id="demo-payment",
    )
    put(
        db,
        payment_sessions,
        id=SOLD,
        order_id=SOLD,
        reservation_id=UUID(int=SOLD),
        provider_session_id="demo-checkout",
        expires_at=deadline - timedelta(hours=2),
        status="complete",
        created_at=CLOSED_AT,
    )
    put(
        db,
        payment_events,
        provider_event_id="demo-payment-event",
        order_id=SOLD,
        kind="checkout.session.completed",
        payload={"session_id": "demo-checkout", "livemode": False},
        processed_at=paid_at,
        created_at=paid_at,
    )

from datetime import timedelta
from uuid import UUID

from sqlalchemy import Connection, select

from app.db.domain import auctions, orders, payment_events, payment_sessions
from app.sample_data.common import BUYER, CHECKOUT_LOT, CLOSED_AT, SELLER, SOLD, put


def seed(db: Connection) -> None:
    checkout_close, checkout_price = db.execute(
        select(auctions.c.closed_at, auctions.c.current_price_cents).where(
            auctions.c.id == CHECKOUT_LOT
        )
    ).one()
    checkout_fee = (checkout_price * 5 + 50) // 100
    put(
        db,
        orders,
        id=CHECKOUT_LOT,
        auction_id=CHECKOUT_LOT,
        buyer_id=BUYER,
        seller_id=SELLER,
        final_price_cents=checkout_price,
        fee_cents=checkout_fee,
        seller_amount_cents=checkout_price - checkout_fee,
        status="awaiting_payment",
        closed_at=checkout_close,
        deadline_at=checkout_close + timedelta(hours=48),
        created_at=checkout_close,
    )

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

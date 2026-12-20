from datetime import datetime
from typing import Literal

from pydantic import BaseModel

from app.routers.stubs import feature_router, unavailable

router = feature_router("payments")


class PrivateOrder(BaseModel):
    id: int
    auction_id: int
    role: Literal["buyer", "seller"]
    status: Literal["awaiting_payment", "paid", "unpaid"]
    final_price_cents: int
    seller_fee_cents: int | None
    seller_amount_cents: int | None
    deadline_at: datetime
    paid_at: datetime | None


class PrivateCheckout(BaseModel):
    url: str
    expires_at: datetime
    test_mode: Literal[True]


@router.get("/orders", operation_id="getMyOrders")
async def orders() -> list[PrivateOrder]:
    unavailable()


@router.get("/orders/{order_id}", operation_id="getOrder")
async def order(order_id: int) -> PrivateOrder:
    unavailable()


@router.post("/orders/{order_id}/checkout", operation_id="openCheckout")
async def checkout(order_id: int) -> PrivateCheckout:
    unavailable()


@router.post("/webhooks/stripe", operation_id="receivePaymentEvent", status_code=204)
async def stripe_webhook() -> None:
    unavailable()

async def process_payment_event(provider_event_id: str) -> None:
    raise RuntimeError("feature_unavailable")


async def prepare_final_checkout(order_id: int) -> None:
    raise RuntimeError("feature_unavailable")


async def reconcile_checkout(session_id: int) -> None:
    raise RuntimeError("feature_unavailable")


async def expire_order(order_id: int) -> None:
    raise RuntimeError("feature_unavailable")

from pydantic import BaseModel

from app.routers.listings import PublicLotPage
from app.routers.stubs import feature_router, unavailable

router = feature_router("watchlist")


class PrivateWatch(BaseModel):
    auction_id: int
    watching: bool


@router.get("/account/watchlist", operation_id="getWatchlist")
async def watchlist() -> PublicLotPage:
    unavailable()


@router.put("/account/watchlist/{auction_id}", operation_id="watchAuction")
async def watch(auction_id: int) -> PrivateWatch:
    unavailable()


@router.delete("/account/watchlist/{auction_id}", operation_id="unwatchAuction")
async def unwatch(auction_id: int) -> PrivateWatch:
    unavailable()

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Request
from pydantic import BaseModel
from sqlalchemy import RowMapping
from sqlalchemy.exc import OperationalError
from sqlalchemy.exc import TimeoutError as PoolTimeout

from app.auctions.watches import WatchOperationConflict, set_watch, watched_lots
from app.dependencies import Database, RuntimeSettings, require_account
from app.errors import ApiError, Problem
from app.routers.listings import PublicLotCard, PublicLotPage
from app.routers.sessions import check_csrf

router = APIRouter(
    tags=["watchlist"],
    responses={401: {"model": Problem}, 422: {"model": Problem}, 503: {"model": Problem}},
)
write_responses: dict[int | str, dict[str, type[Problem]]] = {
    403: {"model": Problem},
    404: {"model": Problem},
    409: {"model": Problem},
}
WatchAccount = Annotated[str, Header(alias="X-Watch-Account")]
WatchOperation = Annotated[UUID | None, Header(alias="X-Watch-Operation")]


async def require_watch_viewer(request: Request, db: Database) -> RowMapping:
    try:
        return await require_account(request, db)
    except OperationalError, PoolTimeout:
        raise ApiError(503, "database_unavailable") from None


WatchViewer = Annotated[RowMapping, Depends(require_watch_viewer)]


class PrivateWatch(BaseModel):
    auction_id: int
    watching: bool


@router.get("/account/watchlist", operation_id="getWatchlist", responses={409: {"model": Problem}})
async def watchlist(
    account: WatchViewer,
    db: Database,
    expected_account: Annotated[str | None, Header(alias="X-Watch-Account")] = None,
) -> PublicLotPage:
    if expected_account is not None and expected_account != str(account.id):
        raise ApiError(409, "watch_account_changed")
    try:
        items = await watched_lots(db, account.id)
    except OperationalError, PoolTimeout:
        raise ApiError(503, "database_unavailable") from None
    return PublicLotPage(
        items=[PublicLotCard.model_validate(row) for row in items],
        featured=[],
        page=1,
        has_more=False,
    )


async def update_watch(
    auction_id: int,
    watching: bool,
    request: Request,
    account: WatchViewer,
    db: Database,
    settings: RuntimeSettings,
    expected_account: WatchAccount,
    operation_id: UUID | None,
) -> PrivateWatch:
    check_csrf(request, settings)
    if request.query_params:
        raise ApiError(422, "invalid_input")
    if expected_account != str(account.id):
        raise ApiError(409, "watch_account_changed")
    try:
        found = await set_watch(db, account.id, auction_id, watching, operation_id)
    except WatchOperationConflict:
        raise ApiError(409, "watch_operation_conflict") from None
    except OperationalError, PoolTimeout:
        raise ApiError(
            503, "watch_outcome_unknown" if operation_id else "database_unavailable"
        ) from None
    if not found:
        raise ApiError(404, "not_found")
    return PrivateWatch(auction_id=auction_id, watching=watching)


@router.put(
    "/account/watchlist/{auction_id}", operation_id="watchAuction", responses=write_responses
)
async def watch(
    auction_id: int,
    request: Request,
    account: WatchViewer,
    db: Database,
    settings: RuntimeSettings,
    expected_account: WatchAccount,
    operation_id: WatchOperation = None,
) -> PrivateWatch:
    return await update_watch(
        auction_id, True, request, account, db, settings, expected_account, operation_id
    )


@router.delete(
    "/account/watchlist/{auction_id}", operation_id="unwatchAuction", responses=write_responses
)
async def unwatch(
    auction_id: int,
    request: Request,
    account: WatchViewer,
    db: Database,
    settings: RuntimeSettings,
    expected_account: WatchAccount,
    operation_id: WatchOperation = None,
) -> PrivateWatch:
    return await update_watch(
        auction_id, False, request, account, db, settings, expected_account, operation_id
    )

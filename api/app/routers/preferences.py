from typing import Annotated

from fastapi import APIRouter, Header, Request, Response

from app.accounts.preferences import PrivateSettings, read_preferences, save_preferences
from app.dependencies import CurrentAccount, Database, RuntimeSettings
from app.errors import ApiError, Problem
from app.routers.sessions import check_csrf

router = APIRouter(tags=["accounts"])


def reject_target(request: Request) -> None:
    if request.query_params:
        raise ApiError(422, "invalid_input")


@router.get(
    "/account/settings",
    operation_id="getSettings",
    responses={
        200: {
            "headers": {
                "X-Settings-Account": {
                    "description": "Account identity to echo when saving a displayed form",
                    "schema": {"type": "string"},
                }
            }
        },
        401: {"model": Problem},
        422: {"model": Problem},
    },
)
async def settings(
    request: Request, response: Response, account: CurrentAccount, db: Database
) -> PrivateSettings:
    reject_target(request)
    response.headers["X-Settings-Account"] = str(account.id)
    return await read_preferences(db, account.id)


@router.patch(
    "/account/settings",
    operation_id="updateSettings",
    responses={
        401: {"model": Problem},
        403: {"model": Problem},
        409: {"model": Problem},
        415: {"model": Problem},
        422: {"model": Problem},
    },
)
async def update_settings(
    payload: PrivateSettings,
    request: Request,
    account: CurrentAccount,
    db: Database,
    settings: RuntimeSettings,
    expected_account: Annotated[str | None, Header(alias="X-Settings-Account")] = None,
) -> PrivateSettings:
    check_csrf(request, settings)
    reject_target(request)
    if request.headers.get("content-type", "").split(";", 1)[0] != "application/json":
        raise ApiError(415, "invalid_input")
    if expected_account is not None and expected_account != str(account.id):
        raise ApiError(409, "settings_account_changed")
    await save_preferences(db, account.id, payload)
    return payload

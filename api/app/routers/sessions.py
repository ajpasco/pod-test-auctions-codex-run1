import re
from typing import cast

from anyio import CapacityLimiter
from fastapi import APIRouter, Request, Response
from pydantic import AnyHttpUrl, ValidationError

from app.accounts.sessions import SESSION_LIFETIME, revoke, sign_in
from app.dependencies import (
    MARKETPLACE_SESSION_COOKIE,
    CurrentAccount,
    Database,
    RuntimeSettings,
    database_session,
    session_token,
)
from app.errors import ApiError, Problem
from app.routers.accounts import PrivateAccount, SignIn, normalized_email

router = APIRouter(tags=["accounts"])

LOCAL_ORIGIN = re.compile(r"https?://(?:localhost|127\.0\.0\.1)(?::[0-9]{1,5})?")


def check_csrf(request: Request, settings: RuntimeSettings) -> None:
    # Browsers cannot supply this header cross-origin without a CORS preflight.
    origin = request.headers.get("origin", "")
    if settings.local:
        valid_origin = LOCAL_ORIGIN.fullmatch(origin) is not None
    elif settings.app_host is None:
        valid_origin = False
    else:
        try:
            url = AnyHttpUrl(settings.app_host)
        except ValidationError:
            raise ApiError(403, "origin_refused") from None
        port = "" if url.port == 443 else f":{url.port}"
        valid_origin = url.scheme == "https" and origin == f"https://{url.host}{port}"
    if not valid_origin or request.headers.get("x-csrf-protection") != "1":
        raise ApiError(403, "origin_refused")


@router.post(
    "/auth/sign-in",
    operation_id="signIn",
    responses={
        401: {"model": Problem},
        403: {"model": Problem},
        415: {"model": Problem},
        422: {"model": Problem},
        429: {"model": Problem},
    },
)
async def create_session(
    payload: SignIn,
    request: Request,
    response: Response,
    settings: RuntimeSettings,
) -> PrivateAccount:
    check_csrf(request, settings)
    email = normalized_email(payload.email)
    if request.headers.get("content-type", "").split(";", 1)[0] != "application/json":
        raise ApiError(415, "invalid_input")

    # Keep queued sign-ins out of the shared database pool.
    slots = cast(CapacityLimiter, request.app.state.sign_in_slots)
    async with slots, database_session(request) as db:
        account, token = await sign_in(db, email, payload.password, session_token(request))
    set_session_cookie(response, token)
    return PrivateAccount.model_validate(dict(account))


def set_session_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key=MARKETPLACE_SESSION_COOKIE,
        value=token,
        max_age=int(SESSION_LIFETIME.total_seconds()),
        secure=True,
        httponly=True,
        samesite="lax",
    )


@router.post(
    "/auth/sign-out", operation_id="signOut", status_code=204, responses={403: {"model": Problem}}
)
async def delete_session(request: Request, db: Database, settings: RuntimeSettings) -> Response:
    check_csrf(request, settings)
    token = session_token(request)
    if token is not None:
        await revoke(db, token)
        await db.commit()
    response = Response(status_code=204)
    response.delete_cookie(
        key=MARKETPLACE_SESSION_COOKIE, secure=True, httponly=True, samesite="lax"
    )
    return response


@router.get("/account", operation_id="getAccount", responses={401: {"model": Problem}})
async def get_account(account: CurrentAccount) -> PrivateAccount:
    return PrivateAccount.model_validate(dict(account))

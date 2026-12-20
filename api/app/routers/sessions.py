import re
from typing import cast
from urllib.parse import urlsplit

from anyio import CapacityLimiter
from fastapi import APIRouter, Request, Response

from app.accounts.sessions import SESSION_LIFETIME, revoke, sign_in
from app.dependencies import (
    MARKETPLACE_SESSION_COOKIE,
    CurrentAccount,
    Database,
    RuntimeSettings,
    session_token,
)
from app.errors import ApiError, Problem
from app.routers.accounts import PrivateAccount, SignIn

router = APIRouter(tags=["accounts"])

EMAIL_ATOM = r"[a-zA-Z0-9!#$%&'*+/=?^_`{|}~-]+"
EMAIL_LABEL = r"[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?"
EMAIL_ADDRESS = re.compile(rf"{EMAIL_ATOM}(?:\.{EMAIL_ATOM})*@{EMAIL_LABEL}(?:\.{EMAIL_LABEL})+")
LOCAL_ORIGIN = re.compile(r"https?://(?:localhost|127\.0\.0\.1)(?::[0-9]{1,5})?")


def check_csrf(request: Request, settings: RuntimeSettings) -> None:
    # Browsers cannot supply this header cross-origin without a CORS preflight.
    origin = request.headers.get("origin", "")
    if settings.local:
        valid_origin = LOCAL_ORIGIN.fullmatch(origin) is not None
    else:
        host = urlsplit(settings.app_host or "")
        valid_origin = origin == f"{host.scheme}://{host.netloc}"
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
    db: Database,
    settings: RuntimeSettings,
) -> PrivateAccount:
    check_csrf(request, settings)
    email = payload.email.strip()
    if EMAIL_ADDRESS.fullmatch(email) is None or len(email.split("@", 1)[0]) > 64:
        raise ApiError(422, "invalid_input", "email")
    if request.headers.get("content-type", "").split(";", 1)[0] != "application/json":
        raise ApiError(415, "invalid_input")

    account, token = await sign_in(
        db,
        email.lower(),
        payload.password,
        session_token(request),
        cast(CapacityLimiter, request.app.state.password_verifiers),
    )
    response.set_cookie(
        key=MARKETPLACE_SESSION_COOKIE,
        value=token,
        max_age=int(SESSION_LIFETIME.total_seconds()),
        secure=True,
        httponly=True,
        samesite="lax",
    )
    return PrivateAccount.model_validate(dict(account))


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

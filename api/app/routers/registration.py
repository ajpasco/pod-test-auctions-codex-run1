from fastapi import APIRouter, Request, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from app.accounts import registration
from app.dependencies import (
    CurrentAccount,
    Database,
    RuntimeSettings,
    database_session,
    session_token,
    sign_in_slots,
)
from app.errors import ApiError, Problem
from app.routers.accounts import PrivateAccount
from app.routers.sessions import check_csrf, set_session_cookie

router = APIRouter(tags=["accounts"])
PROBLEMS: dict[int | str, dict[str, type[Problem]]] = {
    status: {"model": Problem} for status in (403, 404, 415, 422)
}


class Register(BaseModel):
    display_name: str = ""
    email: str = ""
    password: str = ""
    repeat_password: str = ""
    invite_token: str = ""


class RegistrationToken(BaseModel):
    token: str = ""


class RegistrationProblems(Problem):
    additional_errors: list[Problem]


def validate_request(request: Request, settings: RuntimeSettings) -> None:
    check_csrf(request, settings)
    if request.headers.get("content-type", "").split(";", 1)[0] != "application/json":
        raise ApiError(415, "invalid_input")


@router.post(
    "/auth/invite/check", operation_id="checkInvitation", status_code=204, responses=PROBLEMS
)
async def check_invitation(
    payload: RegistrationToken, request: Request, db: Database, settings: RuntimeSettings
) -> None:
    validate_request(request, settings)
    await registration.available_invite(db, payload.token)


@router.post(
    "/auth/register",
    operation_id="registerAccount",
    response_model=PrivateAccount,
    responses={**PROBLEMS, 422: {"model": RegistrationProblems | Problem}},
)
async def register(
    payload: Register, request: Request, response: Response, settings: RuntimeSettings
) -> PrivateAccount | JSONResponse:
    validate_request(request, settings)
    async with sign_in_slots(request), database_session(request) as db:
        try:
            account, token = await registration.register(
                db,
                payload.invite_token,
                payload.display_name,
                payload.email,
                payload.password,
                payload.repeat_password,
                settings.app_host or request.headers["origin"],
                settings,
                session_token(request),
            )
        except registration.RegistrationValidationError as error:
            problem = RegistrationProblems(
                code=error.code,
                field=error.field,
                additional_errors=[
                    Problem(code=item.code, field=item.field) for item in error.additional
                ],
            )
            return JSONResponse(problem.model_dump(), status_code=error.status)
    set_session_cookie(response, token)
    return PrivateAccount.model_validate(dict(account))


@router.post("/auth/confirm-email", operation_id="confirmEmail", responses=PROBLEMS)
async def confirm_email(
    payload: RegistrationToken,
    request: Request,
    response: Response,
    db: Database,
    settings: RuntimeSettings,
) -> PrivateAccount:
    validate_request(request, settings)
    account, token = await registration.confirm_email(db, payload.token, session_token(request))
    set_session_cookie(response, token)
    return PrivateAccount.model_validate(dict(account))


@router.post(
    "/auth/confirm-email/reissue",
    operation_id="reissueConfirmation",
    status_code=204,
    responses={401: {"model": Problem}, **PROBLEMS},
)
async def reissue_confirmation(
    request: Request, account: CurrentAccount, db: Database, settings: RuntimeSettings
) -> None:
    validate_request(request, settings)
    await registration.reissue_confirmation(
        db, account["id"], settings.app_host or request.headers["origin"], settings
    )

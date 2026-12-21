from fastapi import APIRouter, Request
from pydantic import BaseModel

from app.accounts import password_reset
from app.dependencies import Database, RuntimeSettings, database_session, sign_in_slots
from app.routers.registration import PROBLEMS, RegistrationToken, validate_request

router = APIRouter(tags=["accounts"])


class ResetRequest(BaseModel):
    email: str = ""


class PasswordReset(RegistrationToken):
    password: str = ""
    repeat_password: str = ""


@router.post(
    "/auth/password-reset", operation_id="requestPasswordReset", status_code=204, responses=PROBLEMS
)
async def request_password_reset(
    payload: ResetRequest, request: Request, db: Database, settings: RuntimeSettings
) -> None:
    validate_request(request, settings)
    await password_reset.request_reset(
        db, payload.email, settings.app_host or request.headers["origin"], settings
    )


@router.post(
    "/auth/password-reset/check",
    operation_id="checkPasswordReset",
    status_code=204,
    responses=PROBLEMS,
)
async def check_password_reset(
    payload: RegistrationToken, request: Request, db: Database, settings: RuntimeSettings
) -> None:
    validate_request(request, settings)
    await password_reset.available_reset(db, payload.token)


@router.post(
    "/auth/password-reset/confirm", operation_id="resetPassword", status_code=204, responses=PROBLEMS
)
async def reset_password(
    payload: PasswordReset, request: Request, settings: RuntimeSettings
) -> None:
    validate_request(request, settings)
    async with sign_in_slots(request), database_session(request) as db:
        await password_reset.reset_password(
            db, payload.token, payload.password, payload.repeat_password
        )

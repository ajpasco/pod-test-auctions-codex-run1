from time import monotonic
from typing import cast

from anyio import Lock, move_on_after
from fastapi import APIRouter, Request
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncEngine

from app.accounts import password_reset
from app.dependencies import Database, RuntimeSettings, database_session, sign_in_slots
from app.routers.registration import PROBLEMS, RegistrationToken, validate_request

router = APIRouter(tags=["accounts"])

# Admit one request per second per process with room for short bursts.
RESET_BURST = 12


class ResetIntake:
    def __init__(self) -> None:
        self.credit: float = RESET_BURST
        self.updated_at = monotonic()
        self.slot = Lock()

    def admit(self) -> bool:
        now = monotonic()
        self.credit = min(RESET_BURST, self.credit + now - self.updated_at)
        self.updated_at = now
        if self.credit < 1:
            return False
        self.credit -= 1
        return True


class ResetRequest(BaseModel):
    email: str = ""


class PasswordReset(RegistrationToken):
    password: str = ""
    repeat_password: str = ""


@router.post(
    "/auth/password-reset", operation_id="requestPasswordReset", status_code=204, responses=PROBLEMS
)
async def request_password_reset(
    payload: ResetRequest, request: Request, settings: RuntimeSettings
) -> None:
    validate_request(request, settings)
    email = password_reset.reset_email(payload.email)
    intake = cast(ResetIntake, request.state.reset_intake)
    if not intake.admit():
        return

    # Wait outside the database pool and drop excess work without a lookup.
    with move_on_after(1) as timeout:
        await intake.slot.acquire()
    if timeout.cancelled_caught:
        return
    try:
        engine = cast(AsyncEngine, request.state.reset_engine)
        async with database_session(request, engine=engine) as db:
            await password_reset.request_reset(
                db, email, settings.app_host or request.headers["origin"], settings
            )
    finally:
        intake.slot.release()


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

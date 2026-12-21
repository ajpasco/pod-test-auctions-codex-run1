from asyncio import timeout
from collections import OrderedDict
from time import monotonic
from typing import cast

from anyio import Lock
from fastapi import APIRouter, Request
from pydantic import BaseModel
from sqlalchemy.exc import OperationalError

from app.accounts import password_reset
from app.dependencies import Database, RuntimeSettings, database_session, sign_in_slots
from app.errors import ApiError, Problem
from app.routers.registration import PROBLEMS, RegistrationToken, validate_request

router = APIRouter(tags=["accounts"])

# Admit one request per second per process with room for short bursts.
RESET_BURST = 12
CLIENT_BURST = 3
CLIENT_REFILL_SECONDS = 12
INTAKE_TIMEOUT = 5
CONFIRM_TIMEOUT = 5


class ResetIntake:
    def __init__(self) -> None:
        self.credit: float = RESET_BURST
        self.updated_at = monotonic()
        self.clients: OrderedDict[str, tuple[float, float]] = OrderedDict()
        self.slot = Lock()

    def admit(self, client: str) -> bool:
        now = monotonic()
        while self.clients:
            oldest, (_, updated_at) = next(iter(self.clients.items()))
            if now - updated_at < CLIENT_BURST * CLIENT_REFILL_SECONDS:
                break
            del self.clients[oldest]

        credit, updated_at = self.clients.get(client, (CLIENT_BURST, now))
        credit = min(CLIENT_BURST, credit + (now - updated_at) / CLIENT_REFILL_SECONDS)
        if credit < 1:
            return False

        self.credit = min(RESET_BURST, self.credit + now - self.updated_at)
        self.updated_at = now
        if self.credit < 1:
            return False
        self.credit -= 1
        # Only shared admissions create entries, bounding the number kept during a refill.
        self.clients[client] = (credit - 1, now)
        self.clients.move_to_end(client)
        return True

    def refund_client(self, client: str) -> None:
        entry = self.clients.get(client)
        if entry is not None:
            credit, updated_at = entry
            self.clients[client] = (min(CLIENT_BURST, credit + 1), updated_at)


class ResetRequest(BaseModel):
    email: str = ""


class PasswordReset(RegistrationToken):
    password: str = ""
    repeat_password: str = ""


@router.post(
    "/auth/password-reset",
    operation_id="requestPasswordReset",
    status_code=204,
    responses={**PROBLEMS, 503: {"model": Problem}},
)
async def request_password_reset(
    payload: ResetRequest, request: Request, settings: RuntimeSettings
) -> None:
    validate_request(request, settings)
    email = password_reset.reset_email(payload.email)
    intake = cast(ResetIntake, request.state.reset_intake)
    client = request.client.host if request.client else ""
    if not intake.admit(client):
        return

    original_engine = request.state.engine
    try:
        # Bound slot wait, checkout and the transaction with a single deadline.
        async with timeout(INTAKE_TIMEOUT), intake.slot:
            request.state.engine = request.state.reset_engine
            async with database_session(request) as db:
                await password_reset.request_reset(
                    db, email, settings.app_host or request.headers["origin"], settings
                )
    except OperationalError, TimeoutError:
        # Failed work still uses shared capacity, but the client can retry.
        intake.refund_client(client)
        raise ApiError(503, "database_unavailable") from None
    finally:
        request.state.engine = original_engine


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
    "/auth/password-reset/confirm",
    operation_id="resetPassword",
    status_code=204,
    responses={**PROBLEMS, 503: {"model": Problem}},
)
async def reset_password(
    payload: PasswordReset, request: Request, settings: RuntimeSettings
) -> None:
    validate_request(request, settings)
    try:
        async with timeout(CONFIRM_TIMEOUT), sign_in_slots(request), database_session(request) as db:
            await password_reset.reset_password(
                db, payload.token, payload.password, payload.repeat_password
            )
    except OperationalError, TimeoutError:
        raise ApiError(503, "database_unavailable") from None

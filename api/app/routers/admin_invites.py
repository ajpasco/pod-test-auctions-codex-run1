from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, Request
from pydantic import BaseModel

from app.accounts.invites import issue_invite
from app.dependencies import AdminAccount, Database, RuntimeSettings
from app.errors import ApiError, Problem
from app.routers.accounts import Email, normalized_email
from app.routers.sessions import check_csrf

router = APIRouter(prefix="/admin", tags=["admin"])


class InviteInput(BaseModel):
    email: Email
    submission_id: UUID | None = None
    expected_account_id: int | None = None


class AdminInvite(BaseModel):
    id: int
    email: Email
    expires_at: datetime
    used_at: datetime | None


@router.post(
    "/invites",
    operation_id="createInvite",
    responses={status: {"model": Problem} for status in (401, 403, 409, 415, 422, 429)},
)
async def create_invite(
    payload: InviteInput,
    request: Request,
    db: Database,
    settings: RuntimeSettings,
    admin: AdminAccount,
) -> AdminInvite:
    check_csrf(request, settings)
    if request.headers.get("content-type", "").split(";", 1)[0] != "application/json":
        raise ApiError(415, "invalid_input")
    if payload.expected_account_id is not None and payload.expected_account_id != admin["id"]:
        raise ApiError(409, "invite_account_changed")
    # The CSRF check validates the local origin. Hosted links use the configured app host.
    origin = settings.app_host or request.headers["origin"]
    if settings.seal_key is None:
        raise RuntimeError("Invitation sealing must be configured")
    invite = await issue_invite(
        db,
        admin["id"],
        normalized_email(payload.email),
        origin,
        settings.seal_key,
        payload.submission_id,
    )
    return AdminInvite.model_validate(dict(invite))

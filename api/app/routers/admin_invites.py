from datetime import datetime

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


class AdminInvite(BaseModel):
    id: int
    email: Email
    expires_at: datetime
    used_at: datetime | None


@router.post(
    "/invites",
    operation_id="createInvite",
    responses={status: {"model": Problem} for status in (401, 403, 415, 422, 429)},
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
    # The CSRF check validates the local origin. Hosted links use the configured app host.
    origin = settings.app_host or request.headers["origin"]
    invite = await issue_invite(db, admin["id"], normalized_email(payload.email), origin)
    return AdminInvite.model_validate(dict(invite))

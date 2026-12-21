from typing import Annotated

from fastapi import APIRouter, Query
from pydantic import BaseModel

from app.accounts.admin_audit import read_admin_actions
from app.dependencies import AdminAccount, Database
from app.errors import ApiError, Problem
from app.routers.admin import AdminAuditEntry

router = APIRouter(prefix="/admin", tags=["admin"])


class AdminAuditItem(AdminAuditEntry):
    actor_name: str | None
    target_label: str | None


class AdminAuditPage(BaseModel):
    items: list[AdminAuditItem]
    newer_than: str | None
    older_than: str | None


AuditCursor = Annotated[int | None, Query(ge=1, le=9_223_372_036_854_775_807)]


@router.get(
    "/actions",
    operation_id="getAdminActions",
    responses={status: {"model": Problem} for status in (401, 403, 422)},
)
async def actions(
    db: Database,
    _admin: AdminAccount,
    older_than: AuditCursor = None,
    newer_than: AuditCursor = None,
) -> AdminAuditPage:
    if older_than is not None and newer_than is not None:
        raise ApiError(422, "invalid_input")

    newer = newer_than is not None
    rows, has_more = await read_admin_actions(db, cursor=newer_than or older_than, newer=newer)
    return AdminAuditPage(
        items=[AdminAuditItem.model_validate(row) for row in rows],
        newer_than=str(rows[0]["id"])
        if rows and (older_than is not None or newer and has_more)
        else None,
        older_than=str(rows[-1]["id"]) if rows and (newer or has_more) else None,
    )

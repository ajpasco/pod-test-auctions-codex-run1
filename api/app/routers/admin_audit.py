from typing import Annotated

from fastapi import APIRouter, Query
from pydantic import BaseModel

from app.accounts.admin_audit import read_admin_actions
from app.dependencies import AdminAccount, Database
from app.errors import Problem
from app.routers.admin import AdminAuditEntry

router = APIRouter(prefix="/admin", tags=["admin"])


class AdminAuditItem(AdminAuditEntry):
    actor_name: str | None
    target_label: str | None


class AdminAuditPage(BaseModel):
    items: list[AdminAuditItem]
    page: int
    has_more: bool


@router.get(
    "/actions",
    operation_id="getAdminActions",
    responses={status: {"model": Problem} for status in (401, 403, 422)},
)
async def actions(
    db: Database,
    _admin: AdminAccount,
    page: Annotated[int, Query(ge=1, le=2_147_483_647)] = 1,
) -> AdminAuditPage:
    rows, has_more = await read_admin_actions(db, page)
    return AdminAuditPage(
        items=[AdminAuditItem.model_validate(row) for row in rows],
        page=page,
        has_more=has_more,
    )

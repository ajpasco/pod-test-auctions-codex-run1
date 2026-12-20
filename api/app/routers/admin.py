from datetime import datetime

from pydantic import BaseModel, Field

from app.routers.accounts import Email, PrivateAccount
from app.routers.listings import PublicLotPage
from app.routers.ratings import PublicRating
from app.routers.stubs import feature_router, unavailable

router = feature_router("admin", "/admin")


class InviteInput(BaseModel):
    email: Email


class AdminInvite(BaseModel):
    id: int
    email: Email
    expires_at: datetime
    used_at: datetime | None


class ModerationInput(BaseModel):
    reason: str = Field(min_length=1, max_length=500)


class AdminAuditEntry(BaseModel):
    id: int
    admin_id: int
    action: str
    target_kind: str
    target_id: int
    reason: str
    outcome: str
    created_at: datetime


class AdminAuditPage(BaseModel):
    items: list[AdminAuditEntry]
    page: int
    has_more: bool


class AdminRating(PublicRating):
    order_id: int
    author_id: int | None
    rated_user_id: int | None


@router.post("/invites", operation_id="createInvite")
async def create_invite(_input: InviteInput) -> AdminInvite:
    unavailable()


@router.get("/invites", operation_id="getInvites")
async def invites() -> list[AdminInvite]:
    unavailable()


@router.get("/listings", operation_id="getModerationListings")
async def listings() -> PublicLotPage:
    unavailable()


@router.post("/listings/{listing_id}/remove", operation_id="removeListing")
async def remove_listing(listing_id: int, _input: ModerationInput) -> AdminAuditEntry:
    unavailable()


@router.get("/accounts", operation_id="getModerationAccounts")
async def accounts() -> list[PrivateAccount]:
    unavailable()


@router.post("/accounts/{user_id}/suspend", operation_id="suspendAccount")
async def suspend_account(user_id: int, _input: ModerationInput) -> AdminAuditEntry:
    unavailable()


@router.post("/accounts/{user_id}/restore", operation_id="restoreAccount")
async def restore_account(user_id: int, _input: ModerationInput) -> AdminAuditEntry:
    unavailable()


@router.get("/ratings/{rating_id}", operation_id="getModerationRating")
async def rating(rating_id: int) -> AdminRating:
    unavailable()


@router.post("/ratings/{rating_id}/remove", operation_id="removeRating")
async def remove_rating(rating_id: int, _input: ModerationInput) -> AdminAuditEntry:
    unavailable()


@router.get("/actions", operation_id="getAdminActions")
async def actions(page: int = 1) -> AdminAuditPage:
    unavailable()

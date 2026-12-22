from uuid import UUID

from fastapi import APIRouter, Request, Response

from app.auctions.drafts import (
    DraftDetails,
    DraftPhoto,
    DraftSnapshot,
    SavedDraftPreview,
    read_draft,
    save_draft,
)
from app.auctions.photos import (
    UploadDetails,
    UploadReservation,
    Variant,
    complete_upload,
    lookup_photo,
    photo_variant,
    prepare_upload,
    receive_photo,
    remove_photo,
    stage_photo,
)
from app.dependencies import ConfirmedAccount, Database, RuntimeSettings
from app.errors import ApiError, Problem
from app.routers.sessions import check_csrf

router = APIRouter(prefix="/seller/draft", tags=["listing drafts"])
VALIDATION_PROBLEM: dict[int | str, dict[str, str | type[Problem]]] = {
    422: {"model": Problem, "description": "Invalid input"}
}


def check_expected_seller(request: Request, account: ConfirmedAccount) -> None:
    expected = request.headers.get("x-draft-seller")
    if expected is not None and expected != str(account.id):
        raise ApiError(409, "draft_account_changed")


@router.get("", operation_id="getSellerDraft")
async def seller_draft(
    request: Request, account: ConfirmedAccount, db: Database
) -> SavedDraftPreview | DraftSnapshot:
    check_expected_seller(request, account)
    return await read_draft(db, account.id)


@router.post("", operation_id="saveSellerDraft", responses=VALIDATION_PROBLEM)
async def save_seller_draft(
    request: Request,
    account: ConfirmedAccount,
    db: Database,
    settings: RuntimeSettings,
    details: DraftDetails,
) -> SavedDraftPreview:
    check_csrf(request, settings)
    check_expected_seller(request, account)
    return await save_draft(db, account.id, details)


@router.post(
    "/photos/{photo_id}",
    operation_id="uploadDraftPhoto",
    responses=VALIDATION_PROBLEM,
    openapi_extra={
        "requestBody": {
            "required": True,
            "content": {
                media: {"schema": {"type": "string", "format": "binary"}}
                for media in ("image/jpeg", "image/png", "image/heic")
            },
        },
    },
)
async def upload_photo(
    photo_id: UUID,
    request: Request,
    account: ConfirmedAccount,
    db: Database,
    settings: RuntimeSettings,
) -> DraftPhoto:
    check_csrf(request, settings)
    check_expected_seller(request, account)
    if not settings.local:
        raise ApiError(415, "presigned_upload_required")
    content_type = request.headers.get("content-type", "")
    data = await receive_photo(request.stream(), content_type)
    return await stage_photo(db, account.id, photo_id, data, content_type)


@router.post(
    "/photos/{photo_id}/prepare", operation_id="prepareDraftPhoto", responses=VALIDATION_PROBLEM
)
async def prepare_photo(
    photo_id: UUID,
    details: UploadDetails,
    request: Request,
    account: ConfirmedAccount,
    db: Database,
    settings: RuntimeSettings,
) -> UploadReservation:
    check_csrf(request, settings)
    check_expected_seller(request, account)
    return await prepare_upload(db, account.id, photo_id, details, settings.photo_storage)


@router.post(
    "/photos/{photo_id}/complete", operation_id="completeDraftPhoto", responses=VALIDATION_PROBLEM
)
async def complete_photo(
    photo_id: UUID,
    request: Request,
    account: ConfirmedAccount,
    db: Database,
    settings: RuntimeSettings,
) -> DraftPhoto:
    check_csrf(request, settings)
    check_expected_seller(request, account)
    return await complete_upload(db, account.id, photo_id, settings.photo_storage)


@router.get("/photos/{photo_id}", operation_id="getDraftPhoto", responses=VALIDATION_PROBLEM)
async def draft_photo(photo_id: UUID, account: ConfirmedAccount, db: Database) -> DraftPhoto:
    return await lookup_photo(db, account.id, photo_id)


@router.delete(
    "/photos/{photo_id}",
    operation_id="removeDraftPhoto",
    status_code=204,
    responses=VALIDATION_PROBLEM,
)
async def delete_photo(
    photo_id: UUID,
    request: Request,
    account: ConfirmedAccount,
    db: Database,
    settings: RuntimeSettings,
) -> Response:
    check_csrf(request, settings)
    check_expected_seller(request, account)
    await remove_photo(db, account.id, photo_id)
    return Response(status_code=204)


@router.get(
    "/photos/{photo_id}/{variant}",
    operation_id="getDraftPhotoVariant",
    response_class=Response,
    responses={
        200: {"content": {"image/webp": {"schema": {"type": "string", "format": "binary"}}}},
        **VALIDATION_PROBLEM,
    },
)
async def draft_photo_variant(
    photo_id: UUID,
    variant: Variant,
    account: ConfirmedAccount,
    db: Database,
    settings: RuntimeSettings,
) -> Response:
    data = await photo_variant(db, account.id, photo_id, variant, settings.photo_storage)
    return Response(data, media_type="image/webp")

from uuid import UUID

from fastapi import APIRouter, Request, Response
from pydantic import BaseModel

from app.auctions.publish import PublishedListing, publish_draft, published_photo
from app.dependencies import ConfirmedAccount, Database, RuntimeSettings
from app.errors import Problem
from app.routers.listing_drafts import VALIDATION_PROBLEM, check_expected_seller
from app.routers.sessions import check_csrf

router = APIRouter(tags=["listings"])


class DraftPublication(BaseModel):
    version: UUID


@router.post(
    "/seller/draft/publish",
    operation_id="publishListing",
    responses={status: {"model": Problem} for status in (401, 403, 409, 422)},
)
async def publish_listing(
    publication: DraftPublication,
    request: Request,
    account: ConfirmedAccount,
    db: Database,
    settings: RuntimeSettings,
) -> PublishedListing:
    check_csrf(request, settings)
    check_expected_seller(request, account)
    return await publish_draft(db, account.id, publication.version, settings.photo_storage)


@router.get(
    "/listing-photos/{photo_id}",
    operation_id="getPublishedPhoto",
    response_class=Response,
    responses={
        200: {"content": {"image/webp": {"schema": {"type": "string", "format": "binary"}}}},
        404: {"model": Problem},
        503: {"model": Problem},
        **VALIDATION_PROBLEM,
    },
)
async def listing_photo(photo_id: UUID, db: Database, settings: RuntimeSettings) -> Response:
    data = await published_photo(db, photo_id, settings.photo_storage)
    return Response(data, media_type="image/webp")

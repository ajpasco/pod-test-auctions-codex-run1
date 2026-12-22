import re
from datetime import datetime, timedelta
from typing import Literal
from uuid import UUID, uuid4

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import RowMapping, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.domain import seller_draft_photos, seller_drafts, users
from app.errors import ApiError

Category = Literal["Cars", "Watches", "Furniture", "Cameras", "Audio", "Other"]


class SavedDraftDetails(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    title: str = Field(min_length=1, max_length=80)
    description: str = Field(min_length=1, max_length=2000)
    category: Category
    starting_price_cents: int = Field(strict=True, ge=100, le=1_000_000)
    duration_days: Literal[1, 3, 5, 7]
    starts_at: AwareDatetime | None
    photo_ids: list[UUID] = Field(max_length=8)

    @field_validator("starts_at", mode="before")
    @classmethod
    def require_iso_start(cls, value: object) -> object:
        if value is None or isinstance(value, datetime):
            return value
        if (
            not isinstance(value, str)
            or re.fullmatch(
                r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})", value
            )
            is None
        ):
            raise ValueError("Expected an ISO date and time with an offset")
        return value

    @field_validator("duration_days", mode="before")
    @classmethod
    def require_integer_duration(cls, value: object) -> object:
        if type(value) is not int:
            raise ValueError("Expected an integer duration")
        return value


class DraftDetails(SavedDraftDetails):
    photo_ids: list[UUID] = Field(min_length=1, max_length=8)


class DraftPhoto(BaseModel):
    id: UUID
    status: Literal["uploading", "pending", "ready", "rejected"]


class DraftSnapshot(BaseModel):
    details: SavedDraftDetails | None
    photos: list[DraftPhoto]


class SavedDraftPreview(DraftSnapshot):
    version: UUID


async def lock_seller(db: AsyncSession, seller_id: int) -> None:
    row = (
        await db.execute(
            select(users.c.email_confirmed_at, users.c.suspended_at)
            .where(users.c.id == seller_id)
            .with_for_update()
        )
    ).one_or_none()
    if row is None or row.suspended_at is not None:
        raise ApiError(401, "sign_in_required")
    if row.email_confirmed_at is None:
        raise ApiError(403, "email_confirmation_required")


async def read_draft(db: AsyncSession, seller_id: int) -> SavedDraftPreview | DraftSnapshot:
    # One statement gives a consistent snapshot if a photo is removed in another tab.
    draft = seller_drafts.alias()
    photos = seller_draft_photos.c
    rows = (
        (
            await db.execute(
                select(draft, photos.id, photos.status)
                .select_from(
                    users.outerjoin(draft, draft.c.seller_id == users.c.id).outerjoin(
                        seller_draft_photos,
                        (photos.seller_id == users.c.id) & (photos.status != "rejected"),
                    )
                )
                .where(users.c.id == seller_id)
                .order_by(photos.created_at, photos.id)
            )
        )
        .mappings()
        .all()
    )
    row = rows[0] if rows else None
    selected = [DraftPhoto.model_validate(dict(item)) for item in rows if item["id"] is not None]
    details = None
    version = None
    if row and row["title"] is not None:
        # Older drafts can still contain IDs removed before updates became atomic.
        ready = {photo.id for photo in selected if photo.status == "ready"}
        values = dict(row)
        values["photo_ids"] = [photo_id for photo_id in row["photo_ids"] if photo_id in ready]
        details = SavedDraftDetails.model_validate(values)
        if values["photo_ids"] == row["photo_ids"]:
            version = row["preview_version"]
    ordered = {
        identifier: index for index, identifier in enumerate(details.photo_ids if details else [])
    }
    selected.sort(key=lambda photo: ordered.get(photo.id, len(ordered)))
    if version is not None:
        return SavedDraftPreview(details=details, photos=selected, version=version)
    return DraftSnapshot(details=details, photos=selected)


async def save_draft(db: AsyncSession, seller_id: int, details: DraftDetails) -> SavedDraftPreview:
    await lock_seller(db, seller_id)
    if details.starts_at is not None:
        now: datetime = (await db.execute(select(func.clock_timestamp()))).scalar_one()
        validate_start(details.starts_at, now)

    photos = seller_draft_photos.c
    approved = set(
        await db.scalars(
            select(photos.id).where(
                photos.seller_id == seller_id,
                photos.id.in_(details.photo_ids),
                photos.status == "ready",
            )
        )
    )
    if len(approved) != len(details.photo_ids):
        raise ApiError(422, "invalid_photos", "photo_ids")

    version = uuid4()
    values = details.model_dump() | {"preview_version": version}
    await db.execute(
        insert(seller_drafts)
        .values(seller_id=seller_id, **values)
        .on_conflict_do_update(index_elements=[seller_drafts.c.seller_id], set_=values)
    )
    snapshot = await read_draft(db, seller_id)
    await db.commit()
    return SavedDraftPreview(details=snapshot.details, photos=snapshot.photos, version=version)


def validate_start(starts_at: datetime | None, now: datetime) -> None:
    if starts_at is not None and not now < starts_at <= now + timedelta(days=7):
        raise ApiError(422, "invalid_start", "starts_at")


def photo_status(row: RowMapping) -> DraftPhoto:
    return DraftPhoto(id=row["id"], status=row["status"])

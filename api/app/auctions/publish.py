from datetime import datetime, timedelta
from secrets import randbelow
from typing import Literal, cast
from uuid import UUID, uuid4

from anyio import to_thread
from pydantic import BaseModel, ValidationError
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auctions.drafts import DraftDetails, lock_seller, validate_start
from app.auctions.lifecycle import database_now, open_auction
from app.auctions.photos import MAX_BYTES, read_object
from app.db.domain import (
    auctions,
    listing_photos,
    listing_publications,
    listings,
    published_listing_photos,
    seller_draft_photos,
    seller_drafts,
)
from app.errors import ApiError
from app.settings import PhotoStorage


class PublishedListing(BaseModel):
    id: int
    auction_id: int
    title: str
    status: Literal["scheduled", "live"]


class SellerListingRow(BaseModel):
    id: int
    auction_id: int
    title: str
    status: Literal["scheduled", "live", "sold", "unsold", "cancelled"]
    starts_at: datetime
    price_cents: int
    bid_count: int


async def read_seller_listings(db: AsyncSession, seller_id: int) -> list[SellerListingRow]:
    lot = auctions.c
    rows = (
        await db.execute(
            select(
                listings.c.id,
                listings.c.title,
                lot.id.label("auction_id"),
                lot.status,
                lot.starts_at,
                lot.current_price_cents.label("price_cents"),
                lot.bid_count,
            )
            .select_from(listings.join(auctions, lot.listing_id == listings.c.id))
            .where(listings.c.seller_id == seller_id)
            .order_by(listings.c.created_at.desc(), listings.c.id.desc())
        )
    ).mappings()
    return [SellerListingRow.model_validate(row) for row in rows]


async def publish_draft(
    db: AsyncSession,
    seller_id: int,
    version: UUID,
    storage: PhotoStorage | None,
) -> PublishedListing:
    await lock_seller(db, seller_id)
    receipt = listing_publications.c
    existing = (
        (
            await db.execute(
                select(
                    listings.c.id, receipt.title, receipt.status, auctions.c.id.label("auction_id")
                )
                .select_from(
                    listing_publications.join(listings, receipt.listing_id == listings.c.id).join(
                        auctions, auctions.c.listing_id == listings.c.id
                    )
                )
                .where(listings.c.seller_id == seller_id, receipt.draft_version == version)
            )
        )
        .mappings()
        .one_or_none()
    )
    if existing is not None:
        return PublishedListing.model_validate(existing)

    saved = (
        (await db.execute(select(seller_drafts).where(seller_drafts.c.seller_id == seller_id)))
        .mappings()
        .one_or_none()
    )
    if saved is None or saved["preview_version"] != version:
        raise ApiError(409, "draft_changed")
    try:
        draft = DraftDetails.model_validate(saved)
    except ValidationError as error:
        field = str(error.errors()[0]["loc"][0])
        raise ApiError(422, "invalid_input", field) from None

    photos = seller_draft_photos.c
    selected = {
        row.id: row
        for row in (
            await db.execute(
                select(
                    photos.id,
                    photos.content_type,
                    photos.upload_size,
                    photos.preview,
                    photos.storage_key,
                ).where(
                    photos.seller_id == seller_id,
                    photos.id.in_(draft.photo_ids),
                    photos.status == "ready",
                )
            )
        )
    }
    if len(selected) != len(draft.photo_ids):
        raise ApiError(422, "invalid_photos", "photo_ids")

    media = {}
    photo_rows = []
    for position, photo_id in enumerate(draft.photo_ids, start=1):
        photo = selected[photo_id]
        preview = photo.preview
        size = photo.upload_size
        if preview is None:
            if storage is None or photo.storage_key is None:
                raise ApiError(422, "invalid_photos", "photo_ids")
            # Older approved uploads retained only the converted variant.
            if size is None:
                preview = await to_thread.run_sync(
                    read_object,
                    storage,
                    f"{photo.storage_key}/preview.webp",
                    MAX_BYTES + 1,
                )
        if size is None:
            size = len(preview)
        if not 0 < size <= MAX_BYTES:
            raise ApiError(422, "invalid_photos", "photo_ids")
        media_id = uuid4()
        public_key = f"/api/listing-photos/{media_id}"
        photo_rows.append(
            {
                "position": position,
                "original_key": f"published/{media_id}",
                "public_key": public_key,
                "content_type": photo.content_type,
                "bytes": size,
                "status": "ready",
            }
        )
        media[public_key] = {
            "id": media_id,
            "preview": photo.preview,
            "storage_key": photo.storage_key if photo.preview is None else None,
        }

    now = await database_now(db)
    validate_start(draft.starts_at, now)
    starts_at = draft.starts_at or now
    ends_at = starts_at + timedelta(days=draft.duration_days)
    status: Literal["scheduled", "live"] = "scheduled" if draft.starts_at else "live"
    listing_id: int = (
        await db.execute(
            listings.insert()
            .values(
                seller_id=seller_id,
                title=draft.title,
                description=draft.description,
                category=draft.category,
                starting_price_cents=draft.starting_price_cents,
                duration_days=draft.duration_days,
                scheduled_start_at=draft.starts_at,
            )
            .returning(listings.c.id)
        )
    ).scalar_one()
    inserted = await db.execute(
        listing_photos.insert().returning(listing_photos.c.id, listing_photos.c.public_key),
        [dict(photo, listing_id=listing_id) for photo in photo_rows],
    )
    await db.execute(
        published_listing_photos.insert(),
        [dict(media[row.public_key], listing_photo_id=row.id) for row in inserted],
    )

    # Use a per-auction number in the version 1 format, outside the positive bidder namespace.
    seller = -(randbelow(2**53 - 1) + 1)
    auction_id: int = (
        await db.execute(
            auctions.insert()
            .values(
                listing_id=listing_id,
                status=status,
                starts_at=starts_at,
                ends_at=ends_at,
                effective_end_at=ends_at,
                current_price_cents=draft.starting_price_cents,
                seller_pseudonym=str(seller),
            )
            .returning(auctions.c.id)
        )
    ).scalar_one()
    if status == "live":
        await open_auction(db, auction_id, now, seller, draft.starting_price_cents, ends_at)

    await db.execute(
        listing_publications.insert().values(
            draft_version=version,
            listing_id=listing_id,
            title=draft.title,
            status=status,
        )
    )
    await db.execute(delete(seller_drafts).where(seller_drafts.c.seller_id == seller_id))
    # Ownership of the approved variants moves to the public listing in this transaction.
    await db.execute(
        delete(seller_draft_photos).where(
            photos.seller_id == seller_id,
            photos.id.in_(draft.photo_ids),
        )
    )
    await db.commit()
    return PublishedListing(id=listing_id, title=draft.title, auction_id=auction_id, status=status)


async def published_photo(db: AsyncSession, photo_id: UUID, storage: PhotoStorage | None) -> bytes:
    media = published_listing_photos.c
    row = (
        await db.execute(
            select(media.preview, media.storage_key)
            .select_from(
                published_listing_photos.join(
                    listing_photos, media.listing_photo_id == listing_photos.c.id
                )
            )
            .where(media.id == photo_id, listing_photos.c.status == "ready")
        )
    ).one_or_none()
    if row is None:
        raise ApiError(404, "photo_not_found")
    if row.preview is not None:
        return cast(bytes, row.preview)
    if storage is None or row.storage_key is None:
        raise ApiError(503, "photo_unavailable")
    return await to_thread.run_sync(read_object, storage, f"{row.storage_key}/preview.webp")

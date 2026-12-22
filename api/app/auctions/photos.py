from collections.abc import AsyncIterator
from contextlib import closing
from io import BytesIO
from typing import Any, Literal, cast
from uuid import UUID, uuid4

import boto3
from anyio import to_thread
from botocore.config import Config
from botocore.exceptions import ClientError
from pydantic import BaseModel, Field
from sqlalchemy import RowMapping, delete, func, select, text, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncSession
from sqlalchemy.sql.elements import ColumnElement

from app.auctions.drafts import DraftPhoto, lock_seller, photo_status
from app.db.domain import seller_draft_photos, seller_drafts
from app.errors import ApiError
from app.settings import PhotoStorage

MAX_BYTES = 10_000_000
UPLOAD_URL_SECONDS = 120
UPLOAD_DRAIN_SECONDS = 15 * 60
PHOTO_QUEUE = "draft-photos"
PHOTO_TYPES = {"image/jpeg": "JPEG", "image/png": "PNG", "image/heic": "HEIF"}
Variant = Literal["preview", "thumbnail"]
columns = seller_draft_photos.c


class UploadDetails(BaseModel):
    content_type: Literal["image/jpeg", "image/png", "image/heic"]
    size: int = Field(strict=True, ge=1, le=MAX_BYTES)


class UploadReservation(BaseModel):
    upload_url: str | None
    status: Literal["local", "uploading", "pending", "ready", "rejected"]


def invalid_photo() -> ApiError:
    return ApiError(422, "invalid_photo", "photo_ids")


async def receive_photo(stream: AsyncIterator[bytes], content_type: str) -> bytes:
    if content_type not in PHOTO_TYPES:
        raise invalid_photo()
    data = BytesIO()
    async for chunk in stream:
        if data.tell() + len(chunk) > MAX_BYTES:
            raise invalid_photo()
        data.write(chunk)
    if not data.tell():
        raise invalid_photo()
    return data.getvalue()


async def enqueue(
    db: AsyncSession | AsyncConnection, task: str, argument: str, *, delay_seconds: int = 0
) -> None:
    await db.execute(text("SET LOCAL search_path TO public, lotline_queue"))
    await db.execute(
        text(
            "SELECT lotline_queue.procrastinate_defer_jobs_v1(ARRAY["
            "ROW(CAST(:queue AS varchar), CAST(:task AS varchar), 0, NULL, NULL, "
            "jsonb_build_object('argument', CAST(:argument AS text)), "
            "clock_timestamp() + NULLIF(CAST(:delay AS integer), 0) * interval '1 second')"
            "::lotline_queue.procrastinate_job_to_defer_v1])"
        ),
        {"queue": PHOTO_QUEUE, "task": task, "argument": argument, "delay": delay_seconds},
    )


async def enqueue_original_cleanup(db: AsyncSession | AsyncConnection, key: str) -> None:
    # URLs issued before the row was locked can still authorize a PUT.
    # Retain the key in the durable queue through expiry and the in-flight upload grace period.
    await enqueue(
        db, "delete_draft_original", key, delay_seconds=UPLOAD_URL_SECONDS + UPLOAD_DRAIN_SECONDS
    )


async def ensure_conversion(db: AsyncSession, photo_id: UUID) -> None:
    argument = str(photo_id)
    active = await db.scalar(
        text(
            "SELECT EXISTS (SELECT 1 FROM lotline_queue.procrastinate_jobs "
            "WHERE queue_name = :queue AND task_name = 'convert_draft_photo' "
            "AND args->>'argument' = :argument AND status IN ('todo', 'doing'))"
        ),
        {"argument": argument, "queue": PHOTO_QUEUE},
    )
    if not active:
        await enqueue(db, "convert_draft_photo", argument)


def owned_photo(seller_id: int, photo_id: UUID) -> tuple[ColumnElement[bool], ColumnElement[bool]]:
    return (columns.seller_id == seller_id, columns.id == photo_id)


async def get_photo(db: AsyncSession, seller_id: int, photo_id: UUID) -> RowMapping | None:
    return (
        (
            await db.execute(
                select(
                    columns.id,
                    columns.status,
                    columns.original_key,
                    columns.upload_size,
                    columns.content_type,
                ).where(*owned_photo(seller_id, photo_id))
            )
        )
        .mappings()
        .one_or_none()
    )


async def reserve_slot(db: AsyncSession, seller_id: int, photo_id: UUID, **values: Any) -> None:
    count = await db.scalar(
        select(func.count())
        .select_from(seller_draft_photos)
        .where(
            columns.seller_id == seller_id,
            columns.status != "rejected",
        )
    )
    if count is not None and count >= 8:
        raise ApiError(422, "invalid_photos", "photo_ids")
    await db.execute(
        delete(seller_draft_photos).where(
            columns.seller_id == seller_id,
            columns.status == "rejected",
            columns.created_at < func.clock_timestamp() - text("interval '1 day'"),
        )
    )
    created = await db.scalar(
        insert(seller_draft_photos)
        .values(id=photo_id, seller_id=seller_id, **values)
        .on_conflict_do_nothing()
        .returning(columns.id)
    )
    if created is None:
        raise ApiError(409, "photo_id_unavailable")
    await db.execute(
        update(seller_drafts)
        .where(seller_drafts.c.seller_id == seller_id)
        .values(preview_version=None)
    )


async def stage_photo(
    db: AsyncSession, seller_id: int, photo_id: UUID, data: bytes, content_type: str
) -> DraftPhoto:
    await lock_seller(db, seller_id)
    row = await get_photo(db, seller_id, photo_id)
    if row is None:
        await reserve_slot(db, seller_id, photo_id, original=data, content_type=content_type)
        await enqueue(db, "convert_draft_photo", str(photo_id))
        result = DraftPhoto(id=photo_id, status="pending")
    else:
        if row["status"] == "pending":
            await ensure_conversion(db, photo_id)
        result = photo_status(row)
    await db.commit()
    return result


async def prepare_upload(
    db: AsyncSession,
    seller_id: int,
    photo_id: UUID,
    details: UploadDetails,
    storage: PhotoStorage | None,
) -> UploadReservation:
    if storage is None:
        return UploadReservation(upload_url=None, status="local")

    await lock_seller(db, seller_id)
    row = await get_photo(db, seller_id, photo_id)
    if row is not None:
        status = photo_status(row).status
        if status != "uploading":
            if status == "pending":
                await ensure_conversion(db, photo_id)
            await db.commit()
            return UploadReservation(upload_url=None, status=status)
        if row["upload_size"] != details.size or row["content_type"] != details.content_type:
            raise invalid_photo()
        key: str = row["original_key"]
    else:
        key = f"draft-originals/{seller_id}/{uuid4()}"
        await reserve_slot(
            db,
            seller_id,
            photo_id,
            status="uploading",
            original_key=key,
            upload_size=details.size,
            content_type=details.content_type,
        )
    url = await to_thread.run_sync(sign_upload, storage, key, details)
    await db.commit()
    return UploadReservation(upload_url=url, status="uploading")


async def complete_upload(
    db: AsyncSession, seller_id: int, photo_id: UUID, storage: PhotoStorage | None
) -> DraftPhoto:
    await lock_seller(db, seller_id)
    row = await get_photo(db, seller_id, photo_id)
    if row is None:
        raise ApiError(404, "photo_not_found")
    status = photo_status(row).status
    if status == "uploading":
        if storage is None:
            raise ApiError(503, "photo_unavailable")
        available = await to_thread.run_sync(
            upload_exists, storage, row["original_key"], row["upload_size"], row["content_type"]
        )
        if not available:
            raise ApiError(409, "upload_not_received")
        await db.execute(
            update(seller_draft_photos)
            .where(*owned_photo(seller_id, photo_id))
            .values(status="pending")
        )
        status = "pending"
    if status == "pending":
        await ensure_conversion(db, photo_id)
    await db.commit()
    return DraftPhoto(id=photo_id, status=status)


async def lookup_photo(db: AsyncSession, seller_id: int, photo_id: UUID) -> DraftPhoto:
    row = await get_photo(db, seller_id, photo_id)
    if row is None:
        raise ApiError(404, "photo_not_found")
    return photo_status(row)


def draft_variant_key(original_key: str) -> str:
    return original_key.replace("draft-originals/", "draft-variants/", 1)


async def remove_photo(db: AsyncSession, seller_id: int, photo_id: UUID) -> None:
    await lock_seller(db, seller_id)
    removed = (
        await db.execute(
            delete(seller_draft_photos)
            .where(*owned_photo(seller_id, photo_id))
            .returning(columns.storage_key, columns.original_key, columns.status)
        )
    ).one_or_none()
    if removed:
        draft = seller_drafts.c
        await db.execute(
            update(seller_drafts)
            .where(draft.seller_id == seller_id)
            .values(photo_ids=func.array_remove(draft.photo_ids, photo_id), preview_version=None)
        )
        variant_key = removed.storage_key
        if removed.status == "pending" and removed.original_key:
            # The original key survives failed conversion transactions, including partial writes.
            variant_key = draft_variant_key(removed.original_key)
        if variant_key:
            await enqueue(db, "delete_draft_photo", variant_key)
        if removed.original_key:
            await enqueue_original_cleanup(db, removed.original_key)
    await db.commit()


def storage_client(storage: PhotoStorage) -> Any:
    return boto3.client(
        "s3",
        endpoint_url=storage.endpoint,
        aws_access_key_id=storage.access_key,
        aws_secret_access_key=storage.secret_key,
        region_name="auto",
        config=Config(
            signature_version="s3v4",
            connect_timeout=2,
            read_timeout=4,
            retries={"total_max_attempts": 1},
            request_checksum_calculation="when_required",
        ),
    )


def sign_upload(storage: PhotoStorage, key: str, details: UploadDetails) -> str:
    with closing(storage_client(storage)) as client:
        return cast(
            str,
            client.generate_presigned_url(
                "put_object",
                Params={
                    "Bucket": storage.bucket,
                    "Key": key,
                    "ContentType": details.content_type,
                    "ContentLength": details.size,
                },
                ExpiresIn=UPLOAD_URL_SECONDS,
            ),
        )


def upload_exists(storage: PhotoStorage, key: str, size: int, content_type: str) -> bool:
    try:
        with closing(storage_client(storage)) as client:
            metadata = client.head_object(Bucket=storage.bucket, Key=key)
    except ClientError as error:
        if error.response.get("ResponseMetadata", {}).get("HTTPStatusCode") == 404:
            return False
        raise
    return bool(metadata["ContentLength"] == size and metadata["ContentType"] == content_type)


def read_object(storage: PhotoStorage, key: str, limit: int | None = None) -> bytes:
    with closing(storage_client(storage)) as client:
        with closing(client.get_object(Bucket=storage.bucket, Key=key)["Body"]) as body:
            return cast(bytes, body.read(limit))


async def photo_variant(
    db: AsyncSession, seller_id: int, photo_id: UUID, variant: Variant, storage: PhotoStorage | None
) -> bytes:
    row = (
        (
            await db.execute(
                select(columns[variant], columns.storage_key).where(
                    *owned_photo(seller_id, photo_id),
                    columns.status == "ready",
                )
            )
        )
        .mappings()
        .one_or_none()
    )
    if row is None:
        raise ApiError(404, "photo_not_found")
    if row[variant] is not None:
        return cast(bytes, row[variant])
    if storage is None or row["storage_key"] is None:
        raise ApiError(503, "photo_unavailable")
    return await to_thread.run_sync(read_object, storage, f"{row['storage_key']}/{variant}.webp")

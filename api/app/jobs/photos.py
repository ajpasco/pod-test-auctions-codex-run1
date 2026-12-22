import warnings
from contextlib import closing
from io import BytesIO
from uuid import UUID

from anyio import to_thread
from PIL import Image, ImageOps, UnidentifiedImageError
from pillow_heif import register_heif_opener
from procrastinate import App
from sqlalchemy import select, text, update
from sqlalchemy.ext.asyncio import AsyncEngine

from app.auctions.photos import (
    MAX_BYTES,
    PHOTO_QUEUE,
    PHOTO_TYPES,
    columns,
    draft_variant_key,
    enqueue_original_cleanup,
    read_object,
    storage_client,
)
from app.db.domain import seller_draft_photos
from app.settings import PhotoStorage


def convert_photo(data: bytes, content_type: str) -> tuple[bytes, bytes] | None:
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            formats = [PHOTO_TYPES[content_type]]
            with Image.open(BytesIO(data), formats=formats) as probe:
                probe.verify()
            with Image.open(BytesIO(data), formats=formats) as decoded:
                decoded.load()
                # Encode pixels only, without EXIF or other source metadata.
                image = ImageOps.exif_transpose(decoded).convert("RGBA")
            variants = []
            for size in (1600, 480):
                image.thumbnail((size, size), Image.Resampling.LANCZOS)
                output = BytesIO()
                image.save(output, format="WEBP", quality=82)
                variants.append(output.getvalue())
            return variants[0], variants[1]
    except (
        UnidentifiedImageError,
        Image.DecompressionBombError,
        Image.DecompressionBombWarning,
        OSError,
        SyntaxError,
        ValueError,
        EOFError,
    ):
        return None


def write_variants(storage: PhotoStorage, key: str, preview: bytes, thumbnail: bytes) -> None:
    with closing(storage_client(storage)) as client:
        for variant, data in (("preview", preview), ("thumbnail", thumbnail)):
            client.put_object(
                Bucket=storage.bucket,
                Key=f"{key}/{variant}.webp",
                Body=data,
                ContentType="image/webp",
                CacheControl="private, no-store",
            )


def delete_variants(storage: PhotoStorage, key: str) -> None:
    with closing(storage_client(storage)) as client:
        for variant in ("preview", "thumbnail"):
            client.delete_object(Bucket=storage.bucket, Key=f"{key}/{variant}.webp")


async def prepare_photo(engine: AsyncEngine, storage: PhotoStorage | None, photo_id: UUID) -> None:
    async with engine.begin() as db:
        row = (
            (
                await db.execute(
                    select(
                        columns.seller_id,
                        columns.original,
                        columns.content_type,
                        columns.original_key,
                        columns.upload_size,
                    )
                    .where(columns.id == photo_id, columns.status == "pending")
                    .with_for_update()
                )
            )
            .mappings()
            .one_or_none()
        )
        if row is None:
            return
        payload = row["original"]
        original_key = row["original_key"]
        if storage is not None and original_key:
            payload = await to_thread.run_sync(read_object, storage, original_key, MAX_BYTES + 1)
            await enqueue_original_cleanup(db, original_key)
            if len(payload) != row["upload_size"]:
                payload = None
        converted = (
            await to_thread.run_sync(convert_photo, payload, row["content_type"])
            if payload
            else None
        )
        statement = (
            update(seller_draft_photos)
            .where(columns.id == photo_id)
            .values(
                original=None,
                original_key=None,
                upload_size=None,
            )
        )
        if converted is None or payload is None:
            await db.execute(statement.values(status="rejected"))
            return
        preview, thumbnail = converted
        if storage is not None and original_key:
            key = draft_variant_key(original_key)
            await to_thread.run_sync(write_variants, storage, key, preview, thumbnail)
            statement = statement.values(storage_key=key)
        else:
            statement = statement.values(preview=preview, thumbnail=thumbnail)
        await db.execute(statement.values(status="ready", upload_size=len(payload)))


def delete_original(storage: PhotoStorage, key: str) -> None:
    with closing(storage_client(storage)) as client:
        client.delete_object(Bucket=storage.bucket, Key=key)


async def recover_stalled_photo_jobs(engine: AsyncEngine) -> None:
    # Preserve cleanup keys through worker loss and storage outages.
    async with engine.begin() as db:
        await db.execute(text("SET LOCAL search_path TO lotline_queue"))
        await db.execute(
            text("""
                WITH recoverable AS MATERIALIZED (
                    SELECT job.id
                    FROM procrastinate_jobs AS job
                    WHERE job.queue_name = :queue
                      AND job.task_name IN (
                          'convert_draft_photo', 'delete_draft_photo', 'delete_draft_original'
                      )
                      AND (
                          (
                              job.status = 'doing'
                              AND NOT EXISTS (
                                  SELECT 1 FROM procrastinate_workers AS worker
                                  WHERE worker.id = job.worker_id
                                    AND worker.last_heartbeat >= now() - interval '1 minute'
                              )
                          )
                          OR (
                              job.status = 'failed'
                              AND NOT job.abort_requested
                              AND job.task_name IN ('delete_draft_photo', 'delete_draft_original')
                              AND (
                                  SELECT max(event.at) FROM procrastinate_events AS event
                                  WHERE event.job_id = job.id AND event.type = 'failed'
                              ) <= now() - interval '5 minutes'
                          )
                      )
                    FOR UPDATE OF job SKIP LOCKED
                )
                SELECT procrastinate_retry_job_v2(id, now(), NULL, NULL, NULL)
                FROM recoverable
            """),
            {"queue": PHOTO_QUEUE},
        )


def register_photo_jobs(queue: App, engine: AsyncEngine, storage: PhotoStorage | None) -> None:
    register_heif_opener(thumbnails=False)

    @queue.task(name="convert_draft_photo", queue=PHOTO_QUEUE, retry=3)
    async def convert(argument: str) -> None:
        await prepare_photo(engine, storage, UUID(argument))

    @queue.task(name="delete_draft_photo", queue=PHOTO_QUEUE, retry=3)
    async def remove(argument: str) -> None:
        if storage is not None:
            await to_thread.run_sync(delete_variants, storage, argument)

    @queue.task(name="delete_draft_original", queue=PHOTO_QUEUE, retry=3)
    async def remove_original(argument: str) -> None:
        if storage is not None:
            await to_thread.run_sync(delete_original, storage, argument)

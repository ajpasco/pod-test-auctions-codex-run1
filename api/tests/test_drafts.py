import asyncio
from datetime import UTC, datetime, timedelta
from io import BytesIO
from urllib.parse import parse_qs, urlsplit
from uuid import uuid4

from alembic.config import Config
from alembic.script import ScriptDirectory
from fastapi.testclient import TestClient
from PIL import Image
from pillow_heif import register_heif_opener
from sqlalchemy import text

from app import settings
from app.auctions.photos import UploadDetails, sign_upload
from app.db.engine import make_engine
from app.jobs import photos
from app.jobs.photos import convert_photo
from app.main import app
from app.settings import PhotoStorage

HEADERS = {
    "Origin": "http://127.0.0.1:3000",
    "X-CSRF-Protection": "1",
}
PASSWORD = "Lotline sample account 2026"  # noqa: S105 -- public sample fixture.


def test_drafts_extend_the_batch_migration_head() -> None:
    scripts = ScriptDirectory.from_config(Config("alembic.ini"))
    (head,) = scripts.get_heads()
    revisions = list(scripts.iterate_revisions(head, "base"))

    assert len({migration.revision for migration in revisions}) == len(revisions)
    draft = next(migration for migration in revisions if "seller drafts" in migration.doc)
    assert draft.revision == "0009_listing_drafts"
    assert draft.down_revision == "0008_merge_reset_and_watch"
    reset = scripts.get_revision("0007")
    watch = scripts.get_revision("0007_watch_operations")
    assert reset is not None and "reset requests" in reset.doc
    assert watch is not None and "watch outcomes" in watch.doc


def test_draft_validation_errors_are_documented_as_problems() -> None:
    paths = app.openapi()["paths"]
    draft = "/seller/draft"
    photo = f"{draft}/photos/{{photo_id}}"
    operations = (
        (draft, "post"),
        (photo, "get"),
        (photo, "post"),
        (photo, "delete"),
        (f"{photo}/prepare", "post"),
        (f"{photo}/complete", "post"),
        (f"{photo}/{{variant}}", "get"),
    )
    for path, method in operations:
        response = paths[path][method]["responses"]["422"]
        assert response["content"]["application/json"]["schema"] == {
            "$ref": "#/components/schemas/Problem"
        }, (path, method)


def sign_in(client: TestClient, role: str) -> None:
    response = client.post(
        "/auth/sign-in",
        json={"email": f"demo-{role}@lotline.invalid", "password": PASSWORD},
        headers=HEADERS,
    )
    assert response.status_code == 200


def test_photo_upload_requires_a_seller_and_enforces_size() -> None:
    photo = f"/seller/draft/photos/{uuid4()}"
    with TestClient(app, base_url="https://testserver") as client:
        assert client.get("/seller/draft").status_code == 401
        sign_in(client, "seller")
        oversized = client.post(
            photo,
            content=b"x" * 10_000_001,
            headers={**HEADERS, "Content-Type": "image/png"},
        )
        assert oversized.status_code == 422
        assert oversized.json()["code"] == "invalid_photo"
        try:
            pending = client.post(
                photo, content=b"corrupt", headers={**HEADERS, "Content-Type": "image/png"}
            )
            assert pending.status_code == 200
            assert pending.json()["status"] == "pending"
            with TestClient(app, base_url="https://testserver") as other:
                sign_in(other, "bidder")
                assert other.get(photo).status_code == 404
        finally:
            assert client.delete(photo, headers=HEADERS).status_code == 204


def test_start_window_uses_the_local_instant_and_preserves_draft() -> None:
    with TestClient(app, base_url="https://testserver") as client:
        sign_in(client, "admin")
        endpoint = "/seller/draft"
        original = client.get(endpoint)
        assert original.status_code == 200
        now = datetime.now(UTC)
        base = {
            "title": "Sample timing draft",
            "description": "A listing with a future start",
            "category": "Other",
            "starting_price_cents": 100,
            "duration_days": 1,
            "photo_ids": [str(uuid4())],
        }
        for instant in (now + timedelta(days=7, minutes=1), now - timedelta(minutes=1)):
            response = client.post(
                endpoint, json={**base, "starts_at": instant.isoformat()}, headers=HEADERS
            )
            assert response.json()["field"] == "starts_at"
        valid = client.post(
            endpoint,
            json={**base, "starts_at": (now + timedelta(days=7, minutes=-1)).isoformat()},
            headers=HEADERS,
        )
        assert valid.status_code == 422
        assert valid.json()["field"] == "photo_ids"
        assert client.get(endpoint).json() == original.json()


def test_worker_decodes_jpeg_png_and_heic() -> None:
    register_heif_opener()
    for format_name, media_type in (
        ("JPEG", "image/jpeg"),
        ("PNG", "image/png"),
        ("HEIF", "image/heic"),
    ):
        uploaded = BytesIO()
        Image.new("RGB", (640, 320), "slategray").save(uploaded, format=format_name)
        variants = convert_photo(uploaded.getvalue(), media_type)
        assert variants is not None
        for variant, size in zip(variants, ((640, 320), (480, 240)), strict=True):
            with Image.open(BytesIO(variant)) as converted:
                converted.load()
                assert converted.format == "WEBP"
                assert converted.size == size
                assert not converted.getexif()


def test_hosted_presign_binds_private_path_type_size_and_expiry() -> None:
    storage = PhotoStorage(
        "sample-private",
        "https://sample.r2.cloudflarestorage.com",
        "local-test-fixture",
        "local-test-fixture",
    )
    url = urlsplit(
        sign_upload(
            storage,
            "draft-originals/1/fixture",
            UploadDetails(content_type="image/png", size=128),
        )
    )
    assert url.hostname == "sample.r2.cloudflarestorage.com"
    assert url.path == "/sample-private/draft-originals/1/fixture"
    fields = parse_qs(url.query)
    assert fields["X-Amz-SignedHeaders"] == ["content-length;content-type;host"]
    assert fields["X-Amz-Expires"] == ["120"]


def test_worker_requeues_only_interrupted_photo_conversions() -> None:
    async def scenario() -> None:
        engine = make_engine(settings.load_settings("worker").database_connect_args)
        async with engine.begin() as db:
            worker = await db.scalar(
                text("INSERT INTO lotline_queue.procrastinate_workers DEFAULT VALUES RETURNING id")
            )
            jobs = (
                await db.scalars(
                    text("""
                        INSERT INTO lotline_queue.procrastinate_jobs
                            (queue_name, task_name, status, worker_id)
                        VALUES ('draft-photos', 'convert_draft_photo', 'doing', NULL),
                               ('draft-photos', 'convert_draft_photo', 'doing', :worker)
                        RETURNING id
                    """),
                    {"worker": worker},
                )
            ).all()
        try:
            await asyncio.gather(
                photos.recover_stalled_photo_jobs(engine), photos.recover_stalled_photo_jobs(engine)
            )
            async with engine.connect() as db:
                rows = (
                    await db.execute(
                        text("""
                            SELECT status, attempts FROM lotline_queue.procrastinate_jobs
                            WHERE id IN (:interrupted, :live) ORDER BY id
                        """),
                        {"interrupted": jobs[0], "live": jobs[1]},
                    )
                ).all()
            assert rows == [("todo", 1), ("doing", 0)]
        finally:
            async with engine.begin() as db:
                await db.execute(text("SET LOCAL search_path TO lotline_queue"))
                await db.execute(
                    text("""
                        DELETE FROM lotline_queue.procrastinate_jobs
                        WHERE id IN (:interrupted, :live)
                    """),
                    {"interrupted": jobs[0], "live": jobs[1]},
                )
                await db.execute(
                    text("DELETE FROM lotline_queue.procrastinate_workers WHERE id = :worker"),
                    {"worker": worker},
                )
            await engine.dispose()

    asyncio.run(scenario())


def test_worker_recovers_failed_cleanup_after_cooldown() -> None:
    async def scenario() -> None:
        engine = make_engine(settings.load_settings("worker").database_connect_args)
        async with engine.begin() as db:
            jobs = (
                await db.scalars(
                    text("""
                        INSERT INTO lotline_queue.procrastinate_jobs
                            (queue_name, task_name, status, attempts)
                        VALUES ('draft-photos', 'delete_draft_original', 'doing', 3),
                               ('draft-photos', 'delete_draft_photo', 'doing', 3),
                               ('draft-photos', 'delete_draft_photo', 'doing', 3),
                               ('draft-photos', 'convert_draft_photo', 'doing', 3)
                        RETURNING id
                    """)
                )
            ).all()
            await db.execute(text("SET LOCAL search_path TO lotline_queue"))
            await db.execute(
                text("UPDATE procrastinate_jobs SET status = 'failed' WHERE id = ANY(:ids)"),
                {"ids": jobs},
            )
            await db.execute(
                text("""
                    UPDATE procrastinate_events SET at = now() - interval '10 minutes'
                    WHERE type = 'failed' AND job_id = ANY(:ids)
                """),
                {"ids": [jobs[0], jobs[1], jobs[3]]},
            )
        try:
            await asyncio.gather(
                photos.recover_stalled_photo_jobs(engine), photos.recover_stalled_photo_jobs(engine)
            )
            async with engine.connect() as db:
                rows = (
                    await db.execute(
                        text("""
                            SELECT status, attempts FROM lotline_queue.procrastinate_jobs
                            WHERE id = ANY(:ids) ORDER BY id
                        """),
                        {"ids": jobs},
                    )
                ).all()
            assert rows == [("todo", 4), ("todo", 4), ("failed", 3), ("failed", 3)]
        finally:
            async with engine.begin() as db:
                await db.execute(text("SET LOCAL search_path TO lotline_queue"))
                await db.execute(
                    text("DELETE FROM procrastinate_jobs WHERE id = ANY(:ids)"), {"ids": jobs}
                )
            await engine.dispose()

    asyncio.run(scenario())


def test_hosted_removal_retains_cleanup_beyond_presigned_upload_expiry() -> None:
    async def scenario() -> None:
        engine = make_engine(settings.load_settings("worker").database_connect_args)
        photo_id = uuid4()
        key = f"draft-originals/test/{photo_id}"
        try:
            async with engine.begin() as db:
                await db.execute(
                    text("""
                        INSERT INTO seller_draft_photos
                            (id, seller_id, status, original_key, upload_size, content_type)
                        SELECT :photo_id, id, 'uploading', :key, 128, 'image/png'
                        FROM users WHERE email = 'demo-seller@lotline.invalid'
                    """),
                    {"photo_id": photo_id, "key": key},
                )
            with TestClient(app, base_url="https://testserver") as client:
                sign_in(client, "seller")
                endpoint = f"/seller/draft/photos/{photo_id}"
                assert client.delete(endpoint, headers=HEADERS).status_code == 204
                assert client.get(endpoint).status_code == 404
            async with engine.connect() as db:
                retained = await db.scalar(
                    text("""
                        SELECT EXISTS (
                            SELECT 1 FROM lotline_queue.procrastinate_jobs
                            WHERE task_name = 'delete_draft_original'
                              AND args->>'argument' = :key AND status = 'todo'
                              AND scheduled_at > clock_timestamp() + interval '120 seconds'
                        )
                    """),
                    {"key": key},
                )
            assert retained
        finally:
            async with engine.begin() as db:
                await db.execute(text("SET LOCAL search_path TO lotline_queue"))
                await db.execute(
                    text("DELETE FROM procrastinate_jobs WHERE args->>'argument' = :key"),
                    {"key": key},
                )
                await db.execute(
                    text("DELETE FROM public.seller_draft_photos WHERE id = :photo_id"),
                    {"photo_id": photo_id},
                )
            await engine.dispose()

    asyncio.run(scenario())

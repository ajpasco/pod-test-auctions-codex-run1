import asyncio
import json
from datetime import UTC, datetime, timedelta
from hashlib import sha256
from io import BytesIO
from pathlib import Path
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import text

from app.db.engine import make_engine, make_sync_engine
from app.main import app
from app.sample_data.accounts import DEMO_ARGON2_DIGEST
from app.settings import load_settings

HEADERS = {"Origin": "http://127.0.0.1:3000", "X-CSRF-Protection": "1"}
PASSWORD = "Lotline sample account 2026"  # noqa: S105 -- public sample fixture.
DRAFT = "/seller/draft"
PUBLISH = f"{DRAFT}/publish"
LISTINGS = "/seller/listings"


@pytest.fixture
def seller():
    engine = make_sync_engine(load_settings("api").database_connect_args)
    suffix = uuid4().hex[:12]
    email = f"publish-{suffix}@lotline.invalid"
    photo = str(uuid4())
    output = BytesIO()
    Image.new("RGB", (12, 8), "slategray").save(output, "WEBP")
    media = output.getvalue()
    with engine.begin() as db:
        account_id = db.scalar(
            text("""
                INSERT INTO users (email, display_name, password_hash, email_confirmed_at)
                VALUES (:email, :name, :password, now()) RETURNING id
            """),
            {"email": email, "name": f"Seller {suffix}", "password": DEMO_ARGON2_DIGEST},
        )
        db.execute(
            text("""
                INSERT INTO seller_draft_photos
                    (id, seller_id, content_type, upload_size, status, preview, thumbnail)
                VALUES (:photo, :seller, 'image/png', 120, 'ready', :media, :media)
            """),
            {"seller": account_id, "photo": photo, "media": media},
        )
    with TestClient(app, base_url="https://testserver") as client:
        response = client.post(
            "/auth/sign-in", json={"email": email, "password": PASSWORD}, headers=HEADERS
        )
        assert response.status_code == 200
        yield client, engine, account_id, photo, media
    engine.dispose()


def save(client, photo, start=None):
    details = {
        "title": "Preview camera",
        "description": "The exact seller description.",
        "category": "Cameras",
        "starting_price_cents": 27500,
        "duration_days": 3,
        "starts_at": start,
        "photo_ids": [photo],
    }
    saved = client.post(DRAFT, json=details, headers=HEADERS)
    assert saved.status_code == 200
    return saved.json()


def publish(client, draft):
    return client.post(PUBLISH, json={"version": draft.get("version")}, headers=HEADERS)


def test_start_now_commits_public_lot_and_opening_evidence(seller):
    client, _, account, photo, media = seller
    draft = save(client, photo)
    response = publish(client, draft)
    assert response.status_code == 200, response.text
    result = response.json()
    assert result["status"] == "live"
    assert publish(client, draft).json() == result
    assert client.get(DRAFT).json()["details"] is None
    assert [item["id"] for item in client.get(LISTINGS).json()] == [result["id"]]

    with TestClient(app, base_url="https://testserver") as visitor:
        assert visitor.get(LISTINGS).status_code == 401
        assert visitor.get(f"{DRAFT}/photos/{photo}/preview").status_code == 401
        lot_path = f"/auctions/{result['auction_id']}"
        lot = visitor.get(lot_path).json()
        assert lot["title"] == draft["details"]["title"]
        assert lot["description"] == draft["details"]["description"]
        assert lot["category"] == "Cameras"
        assert lot["published_from_draft"] is True
        assert lot["seller_display_name"].startswith("Seller ")
        assert {"seller_id", "email", "seller_pseudonym"}.isdisjoint(lot)
        assert (lot["status"], lot["price_cents"], lot["revision"], lot["bid_count"]) == (
            "live",
            27500,
            1,
            0,
        )
        image = visitor.get(lot["photo_urls"][0].removeprefix("/api"))
        assert image.headers["content-type"] == "image/webp" and image.content == media

        log = visitor.get(f"{lot_path}/log").json()
        assert log == visitor.get(f"{lot_path}/log.json").json()
    assert (log["version"], log["status"], log["finalFingerprint"]) == (1, "Live", None)
    (entry,) = log["entries"]
    assert entry["sequence"] == 0 and entry["kind"] == "opened"
    assert entry["previousFingerprint"] == "0" * 64
    assert entry["payload"].keys() == {"seller", "effectiveEnd", "startingPriceCents"}
    assert entry["payload"]["seller"] != account
    assert entry["payload"]["startingPriceCents"] == 27500
    assert datetime.fromisoformat(entry["at"]) == datetime.fromisoformat(lot["starts_at"])
    assert datetime.fromisoformat(entry["payload"]["effectiveEnd"]) == datetime.fromisoformat(
        lot["effective_end_at"]
    )
    assert entry["fingerprint"] == fingerprint(entry)


def fingerprint(entry):
    payload = {key: entry[key] for key in ("at", "kind", "lot", "payload", "sequence")}
    canonical = json.dumps(payload, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
    return sha256((entry["previousFingerprint"] + canonical).encode()).hexdigest()


def test_public_entry_vectors():
    path = Path(__file__).resolve().parents[2] / "tests/vectors/public-entries.json"
    vector = json.loads(path.read_text())
    assert fingerprint(vector) == vector["fingerprint"]


def test_publish_refuses_stale_incomplete_or_ineligible_draft(seller):
    client, engine, account, photo, _ = seller
    draft = save(client, photo)
    changed = client.post(
        DRAFT, json={**draft["details"], "title": "Revised in another tab"}, headers=HEADERS
    ).json()
    stale = publish(client, draft)
    assert stale.status_code == 409 and stale.json()["code"] == "draft_changed"
    assert client.get(DRAFT).json() == changed

    with engine.begin() as db:
        db.execute(
            text("UPDATE seller_draft_photos SET status = 'rejected' WHERE id = :photo"),
            {"photo": photo},
        )
    invalid = publish(client, changed)
    assert invalid.status_code == 422 and invalid.json()["field"] == "photo_ids"
    preserved = client.get(DRAFT).json()
    assert preserved["details"]["title"] == changed["details"]["title"]
    assert client.get(LISTINGS).json() == []

    with engine.begin() as db:
        db.execute(
            text("UPDATE users SET email_confirmed_at = NULL WHERE id = :seller"),
            {"seller": account},
        )
    denied = publish(client, changed)
    assert denied.status_code == 403 and denied.json()["code"] == "email_confirmation_required"
    with engine.begin() as db:
        db.execute(
            text("UPDATE users SET email_confirmed_at = now() WHERE id = :seller"),
            {"seller": account},
        )
    assert client.get(DRAFT).json() == preserved


def test_scheduled_lot_activates_once_under_repeated_delivery(seller):
    client, engine, _, photo, _ = seller
    start = datetime.now(UTC) + timedelta(hours=1)
    draft = save(client, photo, start.isoformat())
    result = publish(client, draft)
    assert result.status_code == 200, result.text
    listing = result.json()
    assert listing["status"] == "scheduled"
    assert publish(client, draft).json() == listing
    auction_id = listing["auction_id"]
    log_path = f"/auctions/{auction_id}/log"
    assert client.get(log_path).json()["entries"] == []

    from app.jobs.activate_lot import activate_due_lots

    async def deliver():
        worker_engine = make_engine(load_settings("worker").database_connect_args)
        try:
            await asyncio.gather(activate_due_lots(worker_engine), activate_due_lots(worker_engine))
        finally:
            await worker_engine.dispose()

    asyncio.run(deliver())
    assert client.get(log_path).json()["status"] == "Scheduled"
    with engine.begin() as db:
        db.execute(
            text("""
                UPDATE auctions SET starts_at = clock_timestamp() - interval '1 second'
                WHERE id = :lot
            """),
            {"lot": auction_id},
        )
    asyncio.run(deliver())
    asyncio.run(deliver())
    log = client.get(log_path).json()
    assert log["status"] == "Live"
    (opening,) = log["entries"]
    assert opening["kind"] == "opened"
    assert opening["fingerprint"] == fingerprint(opening)
    (row,) = client.get(LISTINGS).json()
    assert row["status"] == "live"
    assert row["id"] == listing["id"]
    assert client.get(f"/auctions/{auction_id}").json()["revision"] == 2


def test_activation_recovery_skips_expired_scheduled_lot(seller):
    client, engine, _, photo, _ = seller
    start = datetime.now(UTC) + timedelta(hours=1)
    response = publish(client, save(client, photo, start.isoformat()))
    assert response.status_code == 200, response.text
    listing = response.json()
    assert listing["status"] == "scheduled"
    auction_id = listing["auction_id"]

    with engine.begin() as db:
        db.execute(
            text("""
                UPDATE auctions
                SET starts_at = statement_timestamp() - interval '4 days',
                    ends_at = statement_timestamp() - interval '1 day',
                    effective_end_at = statement_timestamp() - interval '1 day'
                WHERE id = :lot
            """),
            {"lot": auction_id},
        )

    from app.jobs.activate_lot import activate_due_lots

    async def recover():
        worker_engine = make_engine(load_settings("worker").database_connect_args)
        try:
            await activate_due_lots(worker_engine)
        finally:
            await worker_engine.dispose()

    asyncio.run(recover())
    log = client.get(f"/auctions/{auction_id}/log").json()
    assert (log["status"], log["entries"]) == ("Scheduled", [])

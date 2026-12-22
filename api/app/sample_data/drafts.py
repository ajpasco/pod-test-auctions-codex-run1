from io import BytesIO
from uuid import UUID

from PIL import Image
from sqlalchemy import Connection, inspect

from app.db.domain import seller_draft_photos, seller_drafts, users
from app.sample_data.accounts import DEMO_ARGON2_DIGEST
from app.sample_data.common import DEMO, database_time, put

SELLER = DEMO + 10


def seed(db: Connection) -> None:
    if not inspect(db).has_table(seller_drafts.name):
        return
    put(
        db,
        users,
        id=SELLER,
        email="demo-draft-seller@lotline.invalid",
        display_name="Sample Draft Seller",
        password_hash=DEMO_ARGON2_DIGEST,
        email_confirmed_at=database_time(db),
    )
    photo_ids = []
    for suffix, color in enumerate(("slategray", "sienna"), start=1):
        identifier = UUID(int=suffix)
        output = BytesIO()
        Image.new("RGB", (480, 360), color).save(output, format="WEBP")
        photo = output.getvalue()
        put(
            db,
            seller_draft_photos,
            id=identifier,
            seller_id=SELLER,
            content_type="image/png",
            preview=photo,
            thumbnail=photo,
            status="ready",
        )
        photo_ids.append(identifier)
    put(
        db,
        seller_drafts,
        seller_id=SELLER,
        title="Sample camera with finder",
        description="A working film camera with a waist-level finder and light wear on the body.",
        category="Cameras",
        starting_price_cents=27_500,
        duration_days=3,
        starts_at=None,
        photo_ids=photo_ids,
    )

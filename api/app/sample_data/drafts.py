from datetime import datetime
from io import BytesIO
from uuid import UUID

from PIL import Image
from sqlalchemy import Connection, inspect, select

from app.db.domain import listing_publications, listings, seller_draft_photos, seller_drafts, users
from app.sample_data.accounts import DEMO_ARGON2_DIGEST
from app.sample_data.common import DEMO, database_time, put

SELLER = DEMO + 10


def seed(db: Connection) -> None:
    if not inspect(db).has_table(seller_drafts.name):
        return
    seed_draft(
        db,
        SELLER,
        "demo-draft-seller@lotline.invalid",
        "Sample Draft Seller",
        1,
        None,
    )

    seed_draft(
        db,
        DEMO + 12,
        "demo-publish-seller@lotline.invalid",
        "Sample Publish Seller",
        5,
        None,
    )


def seed_draft(
    db: Connection,
    seller: int,
    email: str,
    name: str,
    first_photo: int,
    starts_at: datetime | None,
) -> None:
    photo_ids = [UUID(int=first_photo), UUID(int=first_photo + 1)]
    if inspect(db).has_table(listing_publications.name) and db.scalar(
        select(listing_publications.c.listing_id)
        .join(listings, listings.c.id == listing_publications.c.listing_id)
        .where(listings.c.seller_id == seller)
        .limit(1)
    ):
        return
    put(
        db,
        users,
        id=seller,
        email=email,
        display_name=name,
        password_hash=DEMO_ARGON2_DIGEST,
        email_confirmed_at=database_time(db),
    )
    for identifier, color in zip(photo_ids, ("slategray", "sienna"), strict=True):
        output = BytesIO()
        Image.new("RGB", (480, 360), color).save(output, format="WEBP")
        photo = output.getvalue()
        put(
            db,
            seller_draft_photos,
            id=identifier,
            seller_id=seller,
            content_type="image/png",
            preview=photo,
            thumbnail=photo,
            status="ready",
        )
    put(
        db,
        seller_drafts,
        seller_id=seller,
        title="Sample camera with finder",
        description="A working film camera with a waist-level finder and light wear on the body.",
        category="Cameras",
        starting_price_cents=27_500,
        duration_days=3,
        starts_at=starts_at,
        photo_ids=photo_ids,
    )

from datetime import timedelta

from sqlalchemy import Connection

from app.db.domain import auctions, listing_photos, listings
from app.sample_data.common import DEMO, SELLER, database_time, put
from app.sample_data.evidence import append_sample

PUBLISHED_LOT = DEMO + 7
STARTING_PRICE = 27_500


def seed(db: Connection) -> None:
    started = database_time(db)
    ends = started + timedelta(days=3)
    put(
        db,
        listings,
        id=PUBLISHED_LOT,
        seller_id=SELLER,
        title="Hasselblad 500C/M with 80 mm Planar",
        description="Black body with a waist-level finder and an 80 mm Planar lens. "
        "Light wear on the chrome trim.",
        category="Cameras",
        starting_price_cents=STARTING_PRICE,
        duration_days=3,
        created_at=started,
    )
    put(
        db,
        listing_photos,
        id=PUBLISHED_LOT,
        listing_id=PUBLISHED_LOT,
        position=1,
        original_key=f"sample/{PUBLISHED_LOT}/original.jpg",
        public_key="/design/placeholders/hasselblad.svg",
        content_type="image/jpeg",
        bytes=1024,
        status="ready",
        created_at=started,
    )
    if put(
        db,
        auctions,
        id=PUBLISHED_LOT,
        listing_id=PUBLISHED_LOT,
        status="live",
        starts_at=started,
        ends_at=ends,
        effective_end_at=ends,
        current_price_cents=STARTING_PRICE,
        seller_pseudonym="0",
        created_at=started,
    ):
        append_sample(
            db,
            PUBLISHED_LOT,
            0,
            "opened",
            started,
            {"seller": 0, "effectiveEnd": ends.isoformat(), "startingPriceCents": STARTING_PRICE},
        )

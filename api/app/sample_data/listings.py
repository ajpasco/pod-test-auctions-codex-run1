from datetime import timedelta

from sqlalchemy import Connection

from app.db.domain import listing_photos, listings
from app.sample_data.common import (
    CANCELLED,
    CHECKOUT_LOT,
    CLOSED_AT,
    DEMO,
    LIVE,
    SCHEDULED,
    SELLER,
    SOLD,
    UNSOLD,
    database_time,
    put,
)

LOTS = {
    SOLD: ("Sample Technics turntable", "Audio", "technics", 84_500),
    CANCELLED: ("Sample Marantz receiver", "Audio", "technics", 30_000),
    UNSOLD: ("Sample walnut lounge chair", "Furniture", "eames", 80_000),
    LIVE: ("Sample Leica camera", "Cameras", "leica", 242_500),
    SCHEDULED: ("Sample Porsche 911", "Cars", "porsche", 1_000_000),
    DEMO + 5: ("Sample Rolex draft", "Watches", "rolex", 390_000),
    CHECKOUT_LOT: ("Sample Hasselblad camera", "Cameras", "hasselblad", 98_500),
}


def seed(db: Connection) -> None:
    listed_at = min(database_time(db), CLOSED_AT) - timedelta(days=2)
    for identifier, (title, category, image, price) in LOTS.items():
        put(
            db,
            listings,
            id=identifier,
            seller_id=SELLER,
            title=title,
            description=f"{title} for local development.",
            category=category,
            starting_price_cents=price,
            duration_days=1,
            created_at=listed_at,
        )
        put(
            db,
            listing_photos,
            id=identifier,
            listing_id=identifier,
            position=1,
            original_key=f"sample/{identifier}/original.jpg",
            public_key=f"/design/placeholders/{image}.svg",
            content_type="image/jpeg",
            bytes=1024,
            status="ready",
            created_at=listed_at,
        )

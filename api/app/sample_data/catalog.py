from datetime import timedelta

from sqlalchemy import Connection

from app.db.domain import auctions, listing_photos, listings
from app.sample_data.common import SELLER, database_time, put
from app.sample_data.evidence import append_sample

LOTS = (
    ("Leica M6 Classic", "Cameras", "leica", 287_500, 19, 5),
    ("Hasselblad 500C/M", "Cameras", "hasselblad", 242_500, 12, 14),
    ("Rolex Submariner 5513", "Watches", "rolex", 510_000, 22, 18),
    ("Eames Lounge Chair and Ottoman in Santos Palisander", "Furniture", "eames", 427_500, 30, 38),
    ("Leather Weekender", "Other", "duffle", 68_000, 14, 54),
    ("Omega Speedmaster Professional", "Watches", "omega", 365_000, 15, 80),
    ("1989 Porsche 911 Turbo", "Cars", "porsche", 12_850_000, 47, 134),
    ("Air Jordan 1 High Chicago", "Other", "jordan", 68_000, 8, 195),
)

COLLECTION = (
    ("Togo lounge chair", "Furniture", "togo", 180_000),
    ("Vintage table lamp", "Furniture", "lamp", 22_500),
    ("Jaguar E-Type", "Cars", "jaguar", 280_000),
    ("Fender electric guitar", "Other", "fender", 120_000),
    ("Technics turntable", "Audio", "technics", 77_500),
)


def seed(db: Connection) -> None:
    now = database_time(db)
    collection = [
        (f"{title} · Lot {edition}", category, photo, price, 0, 480)
        for edition in range(1, 5)
        for title, category, photo, price in COLLECTION
    ]
    for lot_id, (title, category, photo, price, count, minutes) in enumerate(
        (*LOTS, *collection), start=1_000_100
    ):
        end = now + timedelta(minutes=minutes)
        start = end - timedelta(days=1)
        starting_price = min(price, 1_000_000)
        put(
            db,
            listings,
            id=lot_id,
            seller_id=SELLER,
            title=title,
            description=f"{title} from the sample live catalog.",
            category=category,
            starting_price_cents=starting_price,
            duration_days=1,
            created_at=start,
        )
        put(
            db,
            listing_photos,
            id=lot_id,
            listing_id=lot_id,
            position=1,
            original_key=f"sample/{lot_id}/original.jpg",
            public_key=f"/design/placeholders/{photo}.svg",
            content_type="image/jpeg",
            bytes=1024,
            status="ready",
            created_at=start,
        )
        if put(
            db,
            auctions,
            id=lot_id,
            listing_id=lot_id,
            status="live",
            starts_at=start,
            ends_at=end,
            effective_end_at=end,
            current_price_cents=price,
            bid_count=count,
            seller_pseudonym="0",
            created_at=start,
        ):
            append_sample(
                db,
                lot_id,
                0,
                "opened",
                start,
                {"seller": 0, "effectiveEnd": end.isoformat(), "startingPriceCents": starting_price},
            )

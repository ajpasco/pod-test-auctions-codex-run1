from datetime import datetime

from sqlalchemy import Connection, update
from sqlalchemy.dialects.postgresql import insert

from app.db.domain import listing_photos, listings


def seed_porsche_detail(db: Connection, lot_id: int, created_at: datetime) -> None:
    db.execute(
        insert(listing_photos)
        .values(
            listing_id=lot_id,
            position=2,
            original_key=f"sample/{lot_id}/alternate.jpg",
            public_key="/design/placeholders/porsche-wide.svg",
            content_type="image/jpeg",
            bytes=1024,
            status="ready",
            created_at=created_at,
        )
        .on_conflict_do_nothing()
    )
    db.execute(
        update(listings)
        .where(
            listings.c.id == lot_id,
            listings.c.description == "1989 Porsche 911 Turbo from the sample live catalog.",
        )
        .values(
            description="Red 911 Turbo with Fuchs-style wheels, flared rear arches and a rear wing."
        )
    )

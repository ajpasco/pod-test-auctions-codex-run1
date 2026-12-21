from sqlalchemy import Connection, case, func, or_, update

from app.db.domain import listings
from app.sample_data.common import SELLER


def seed(db: Connection) -> None:
    db.execute(
        update(listings)
        .where(
            listings.c.id == 1_000_101,
            listings.c.seller_id == SELLER,
            listings.c.description == "Hasselblad 500C/M from the sample live catalog.",
        )
        .values(
            description="Hasselblad 500C/M from the sample live catalog. "
            "Medium-format film camera with a waist-level finder.",
        )
    )

    # The Porsche has a custom description. Give it the same searchable
    # collection phrase as the other catalog samples.
    in_collection = listings.c.description.contains("sample live catalog")
    db.execute(
        update(listings)
        .where(
            listings.c.id == 1_000_106,
            listings.c.seller_id == SELLER,
            listings.c.title == "1989 Porsche 911 Turbo",
            or_(listings.c.location.is_(None), ~in_collection),
        )
        .values(
            location=func.coalesce(listings.c.location, "Portland, Oregon"),
            description=case(
                (in_collection, listings.c.description),
                else_=listings.c.description.concat(" From the sample live catalog."),
            ),
        )
    )

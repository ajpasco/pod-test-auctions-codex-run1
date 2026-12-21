from datetime import timedelta
from hashlib import sha256
from secrets import token_bytes
from uuid import uuid4

from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from sqlalchemy import Connection, RowMapping, select, update

from app.db.domain import auction_bidders, auctions, bid_seals, bids, listing_photos, listings
from app.sample_data.common import ADMIN, BUYER, SELLER, database_time, put
from app.sample_data.evidence import append_sample
from app.sample_data.lots import seed_porsche_detail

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

# Each pair gives an edition's remaining minutes and original duration in days.
COLLECTION_TIMING = ((480, 1), (480, 1), (4 * 24 * 60, 5), (4 * 24 * 60, 5))

# Local sample fixtures share the public demo key used by the older auction seeds.
SAMPLE_SEALER = AESGCM(sha256(b"Lotline public development fixture").digest())


def seed_bid_history(
    db: Connection, lot_id: int, opening: RowMapping, price: int, count: int
) -> None:
    current_price = opening["starting_price_cents"]
    competitive = current_price < price
    # All catalog samples stay in either the $5 or the $25 increment tier.
    increment = 2_500 if current_price >= 100_000 else 500
    bidder_ids = [
        db.execute(
            auction_bidders.insert()
            .values(auction_id=lot_id, user_id=user_id, bidder_number=number)
            .returning(auction_bidders.c.id)
        ).scalar_one()
        for number, user_id in enumerate((BUYER, ADMIN) if competitive else (BUYER,), start=1)
    ]
    end = opening["effective_end_at"]
    previous = opening["log_fingerprint"]
    for sequence in range(1, count + 1):
        bidder_index = (sequence - 1) % len(bidder_ids)
        minimum = current_price + increment
        if competitive:
            maximum = price - (count - sequence) * increment
            # Starting with the second bid, the runner-up is exactly one step behind.
            if sequence > 1:
                current_price = maximum
        else:
            maximum = price + sequence * increment

        accepted_at = opening["starts_at"] + timedelta(minutes=10 * sequence)
        salt = token_bytes(32)
        nonce = token_bytes(12)
        commitment = sha256(maximum.to_bytes(8, "big") + salt).hexdigest()
        previous = append_sample(
            db,
            lot_id,
            sequence,
            "bid_accepted",
            accepted_at,
            {"bidder": bidder_index + 1, "seal": commitment},
            previous,
        )
        bid_id = db.execute(
            bids.insert()
            .values(
                auction_id=lot_id,
                bidder_id=bidder_ids[bidder_index],
                sequence=sequence,
                submission_id=uuid4(),
                maximum_cents=maximum,
                reviewed_revision=sequence,
                reviewed_minimum_cents=minimum,
                accepted_at=accepted_at,
                entry_fingerprint=previous,
                accepted_outcome={
                    "auction_id": lot_id,
                    "auction_revision": sequence + 1,
                    "position": "leading",
                    "receipt_code": f"{sequence}-{previous[:12]}",
                    "maximum_cents": maximum,
                    "accepted_at": accepted_at.isoformat(),
                    "price_cents": current_price,
                    "bid_count": sequence,
                    "effective_end_at": end.isoformat(),
                },
            )
            .returning(bids.c.id)
        ).scalar_one()
        put(
            db,
            bid_seals,
            bid_id=bid_id,
            commitment=commitment,
            encrypted_salt=nonce + SAMPLE_SEALER.encrypt(nonce, salt, None),
        )

    db.execute(
        update(auctions)
        .where(auctions.c.id == lot_id)
        .values(
            current_price_cents=current_price,
            bid_count=count,
            leading_bid_id=bid_id,
            revision=count + 1,
        )
    )


def seed(db: Connection) -> None:
    now = database_time(db)
    lots = [(*lot, 1) for lot in LOTS]
    collection = [
        (f"{title} · Lot {edition}", category, photo, price, 0, minutes, duration_days)
        for edition, (minutes, duration_days) in enumerate(COLLECTION_TIMING, start=1)
        for title, category, photo, price in COLLECTION
    ]
    for lot_id, (title, category, photo, price, count, minutes, duration_days) in enumerate(
        (*lots, *collection), start=1_000_100
    ):
        end = now + timedelta(minutes=minutes)
        start = end - timedelta(days=duration_days)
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
            duration_days=duration_days,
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
        if photo == "porsche":
            seed_porsche_detail(db, lot_id, start)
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
        if count:
            # Also repair older demo rows that still have only their original opening.
            opening = (
                db.execute(
                    select(
                        auctions.c.starts_at,
                        auctions.c.effective_end_at,
                        auctions.c.log_fingerprint,
                        listings.c.starting_price_cents,
                    )
                    .select_from(auctions.join(listings))
                    .where(
                        auctions.c.id == lot_id,
                        listings.c.id == lot_id,
                        listings.c.seller_id == SELLER,
                        listings.c.starting_price_cents == starting_price,
                        auctions.c.status == "live",
                        auctions.c.log_sequence == 0,
                        auctions.c.revision == 1,
                        auctions.c.leading_bid_id.is_(None),
                        auctions.c.current_price_cents == price,
                        auctions.c.bid_count == count,
                    )
                    .with_for_update(of=auctions)
                )
                .mappings()
                .one_or_none()
            )
            if opening is not None:
                seed_bid_history(db, lot_id, opening, price, count)

from datetime import timedelta
from hashlib import sha256
from uuid import UUID

from sqlalchemy import Connection, update

from app.db.domain import auction_bidders, auctions, bid_seals, bids
from app.sample_data.common import (
    BUYER,
    CANCELLED,
    CLOSED_AT,
    LIVE,
    SCHEDULED,
    SOLD,
    UNSOLD,
    database_time,
    put,
)
from app.sample_data.evidence import append_sample
from app.sample_data.listings import LOTS

# Example AES-GCM envelopes (nonce, ciphertext, tag). The public demo key
# is SHA-256 of "Lotline public development fixture". Production uses its own key.
SEALED_SALTS = {
    SOLD: "3a61cb31fac7f1a1fea45e66b3e69378128d12324f447427edc59254eb00713865f7bb409ff7f245c5e338bc87052af961a2aac5290666909d3d33fe",
    CANCELLED: "ba74338f6b078f25cd129b8d06d9950e95c2832dd6478ab325f3004d68720463be2df045b1f1c5fab8abd24caeb342eee8956a7e5b63ce3c876b82f8",
}


def seed(db: Connection) -> None:
    now = database_time(db)
    for identifier, status, end in (
        (SOLD, "sold", CLOSED_AT),
        (CANCELLED, "cancelled", CLOSED_AT + timedelta(days=1)),
        (UNSOLD, "unsold", CLOSED_AT),
        (LIVE, "live", now + timedelta(hours=23)),
        (SCHEDULED, "scheduled", now + timedelta(days=2)),
    ):
        starts_at = end - timedelta(days=1)
        closed_at = CLOSED_AT if identifier in (SOLD, CANCELLED, UNSOLD) else None
        if identifier == CANCELLED:
            closed_at = starts_at + timedelta(hours=2)
        price = LOTS[identifier][3]
        if not put(
            db,
            auctions,
            id=identifier,
            listing_id=identifier,
            status=status,
            starts_at=starts_at,
            ends_at=end,
            effective_end_at=end,
            closed_at=closed_at,
            current_price_cents=price,
            seller_pseudonym="0",
        ):
            continue

        if status == "scheduled":
            continue
        last = append_sample(
            db,
            identifier,
            0,
            "opened",
            starts_at,
            {"seller": 0, "effectiveEnd": end.isoformat(), "startingPriceCents": price},
        )
        sequence = 0
        if identifier in SEALED_SALTS:
            bidder_number = 1
            maximum = price + 1_000
            salt = sha256(f"demo-salt-{status}".encode()).digest()
            commitment = sha256(maximum.to_bytes(8, "big") + salt).hexdigest()
            accepted_at = starts_at + timedelta(hours=1)
            sequence += 1
            last = append_sample(
                db,
                identifier,
                sequence,
                "bid_accepted",
                accepted_at,
                {"bidder": bidder_number, "seal": commitment},
                last,
            )
            put(
                db,
                auction_bidders,
                id=identifier,
                auction_id=identifier,
                user_id=BUYER,
                bidder_number=bidder_number,
            )
            put(
                db,
                bids,
                id=identifier,
                auction_id=identifier,
                bidder_id=identifier,
                sequence=sequence,
                submission_id=UUID(int=identifier),
                maximum_cents=maximum,
                reviewed_revision=1,
                reviewed_minimum_cents=price + 500,
                accepted_at=accepted_at,
                entry_fingerprint=last,
                accepted_outcome={
                    "auction_id": identifier,
                    "auction_revision": 2,
                    "position": "leading",
                    "receipt_code": f"{sequence}-{last[:12]}",
                    "maximum_cents": maximum,
                    "accepted_at": accepted_at.isoformat(),
                    "price_cents": price,
                    "bid_count": 1,
                    "effective_end_at": end.isoformat(),
                },
            )
            put(
                db,
                bid_seals,
                bid_id=identifier,
                commitment=commitment,
                encrypted_salt=bytes.fromhex(SEALED_SALTS[identifier]),
                revealed_at=closed_at if status == "sold" else None,
            )
            db.execute(
                update(auctions)
                .where(auctions.c.id == identifier)
                .values(
                    leading_bid_id=identifier,
                    bid_count=1,
                    revision=3,
                )
            )
            if status == "sold":
                sequence += 1
                last = append_sample(
                    db,
                    identifier,
                    sequence,
                    "revealed",
                    end,
                    {"bidSequence": 1, "maximumCents": maximum, "salt": salt.hex()},
                    last,
                )

        if closed_at is not None:
            kind = "cancelled" if status == "cancelled" else "closed"
            if kind == "cancelled":
                payload: dict[str, str | int | None] = {"reason": "Sample ownership review"}
            else:
                payload = {
                    "winner": 1 if status == "sold" else None,
                    "finalPriceCents": price if status == "sold" else None,
                }
            append_sample(db, identifier, sequence + 1, kind, closed_at, payload, last)

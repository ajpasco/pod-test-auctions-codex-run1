import json
from datetime import datetime
from hashlib import sha256

from sqlalchemy import Connection, select

from app.db.domain import auctions, log_entries, published_fingerprints, zero_fingerprint
from app.sample_data.common import CANCELLED, CHECKOUT_LOT, SOLD, UNSOLD, put


# Fixtures use the same fields and byte ordering as the public log examples.
def append_sample(
    db: Connection,
    auction_id: int,
    sequence: int,
    kind: str,
    occurred_at: datetime,
    payload: dict[str, str | int | None],
    previous: str = zero_fingerprint,
) -> str:
    canonical_at = occurred_at.isoformat()
    canonical = json.dumps(
        {
            "at": canonical_at,
            "kind": kind,
            "lot": auction_id,
            "payload": payload,
            "sequence": sequence,
        },
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=False,
    )
    fingerprint = sha256((previous + canonical).encode()).hexdigest()
    db.execute(
        log_entries.insert().values(
            auction_id=auction_id,
            sequence=sequence,
            kind=kind,
            occurred_at=occurred_at,
            canonical_at=canonical_at,
            payload=payload,
            previous_fingerprint=previous,
            fingerprint=fingerprint,
        )
    )
    return fingerprint


def seed(db: Connection) -> None:
    rows = db.execute(
        select(auctions.c.id, auctions.c.log_fingerprint).where(
            auctions.c.status.in_(("sold", "unsold", "cancelled")),
            auctions.c.id.in_(DEMO_FINAL_LOTS),
        )
    )
    for identifier, fingerprint in rows:
        put(
            db,
            published_fingerprints,
            auction_id=identifier,
            fingerprint=fingerprint,
            path=f"lots/{identifier}.json",
        )


DEMO_FINAL_LOTS = (SOLD, UNSOLD, CANCELLED, CHECKOUT_LOT)

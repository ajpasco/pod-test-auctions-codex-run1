import json
from datetime import datetime
from hashlib import sha256

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.domain import auctions, listings, log_entries, zero_fingerprint
from app.errors import ApiError

LOG_VERSION = 1


def entry_fingerprint(
    previous: str,
    auction_id: int,
    sequence: int,
    kind: str,
    at: str,
    payload: dict[str, str | int | None],
) -> str:
    canonical = json.dumps(
        {"at": at, "kind": kind, "lot": auction_id, "payload": payload, "sequence": sequence},
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=False,
    )
    return sha256((previous + canonical).encode("utf-8")).hexdigest()


async def append_opening(
    db: AsyncSession,
    auction_id: int,
    at: datetime,
    seller: int,
    starting_price_cents: int,
    effective_end_at: datetime,
) -> None:
    payload: dict[str, str | int | None] = {
        "seller": seller,
        "startingPriceCents": starting_price_cents,
        "effectiveEnd": effective_end_at.isoformat(),
    }
    canonical_at = at.isoformat()
    await db.execute(
        log_entries.insert().values(
            auction_id=auction_id,
            sequence=0,
            kind="opened",
            occurred_at=at,
            canonical_at=canonical_at,
            payload=payload,
            previous_fingerprint=zero_fingerprint,
            fingerprint=entry_fingerprint(
                zero_fingerprint, auction_id, 0, "opened", canonical_at, payload
            ),
        )
    )


async def read_public_log(db: AsyncSession, auction_id: int) -> dict[str, object]:
    if not 0 < auction_id <= 2**63 - 1:
        raise ApiError(404, "not_found")
    lot = auctions.c
    entry = log_entries.c
    rows = (
        (
            await db.execute(
                select(lot.status, lot.log_fingerprint, listings.c.title, log_entries)
                .select_from(
                    auctions.join(listings, lot.listing_id == listings.c.id).outerjoin(
                        log_entries,
                        (entry.auction_id == lot.id)
                        & ((entry.kind != "revealed") | (lot.status == "sold")),
                    )
                )
                .where(lot.id == auction_id)
                .order_by(entry.sequence)
            )
        )
        .mappings()
        .all()
    )
    if not rows:
        raise ApiError(404, "not_found")
    first = rows[0]
    return {
        "version": LOG_VERSION,
        "lot": auction_id,
        "title": first["title"],
        "status": first["status"].capitalize(),
        "finalFingerprint": first["log_fingerprint"]
        if first["status"] in ("sold", "unsold", "cancelled")
        else None,
        "entries": [
            {
                "at": row["canonical_at"],
                "kind": row["kind"],
                "lot": auction_id,
                "payload": row["payload"],
                "sequence": row["sequence"],
                "previousFingerprint": row["previous_fingerprint"],
                "fingerprint": row["fingerprint"],
            }
            for row in rows
            if row["sequence"] is not None
        ],
    }

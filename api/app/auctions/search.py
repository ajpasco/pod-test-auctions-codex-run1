import re
from dataclasses import dataclass
from datetime import timedelta
from typing import Literal

from sqlalchemy import Text, cast, false, func, select
from sqlalchemy.sql.elements import ColumnElement

from app.db.domain import auctions, listings

CatalogView = Literal["live", "ending_soon", "scheduled", "closed"]
CatalogSort = Literal["ending_soon", "newest", "most_bids", "price_low", "price_high"]

SORT_ORDER = {
    "ending_soon": (auctions.c.effective_end_at, False),
    "newest": (auctions.c.created_at, True),
    "most_bids": (auctions.c.bid_count, True),
    "price_low": (auctions.c.current_price_cents, False),
    "price_high": (auctions.c.current_price_cents, True),
}


def word_match(query: str) -> ColumnElement[bool]:
    terms = func.plainto_tsquery("simple", query)
    indexed_match = listings.c.search_vector.bool_op("@@")(terms)
    lot_numbers = {
        int(digits)
        for digits in re.findall(r"[0-9]+", query)
        if len(digits) <= 19 and int(digits) <= 2**63 - 1
    }
    if not lot_numbers:
        return indexed_match

    # Use the text index and auction primary key to narrow the candidates.
    # Recheck numeric searches with the displayed auction number in place of
    # the internal listing ID embedded in the generated search vector.
    candidates = (
        select(listings.c.id)
        .where(indexed_match)
        .union_all(select(auctions.c.listing_id).where(auctions.c.id.in_(sorted(lot_numbers))))
    )
    public_text = func.concat_ws(
        " ",
        listings.c.title,
        listings.c.description,
        listings.c.category,
        listings.c.location,
        cast(auctions.c.id, Text),
    )
    return listings.c.id.in_(candidates) & func.to_tsvector("simple", public_text).bool_op("@@")(
        terms
    )


def text_match(query: str) -> ColumnElement[bool]:
    label = re.compile(r"\blot\s+#?([0-9]+)\b", re.IGNORECASE)
    public_ids = {int(digits) for digits in label.findall(query)}
    if not public_ids:
        return word_match(query)
    if len(public_ids) > 1 or max(public_ids) > 2**63 - 1:
        return false()

    public_id_match = auctions.c.id == public_ids.pop()
    remaining = label.sub(" ", query)
    if re.search(r"\w", remaining):
        return public_id_match & word_match(remaining)
    return public_id_match


@dataclass(frozen=True)
class CatalogSearch:
    view: CatalogView = "live"
    sort: CatalogSort = "ending_soon"
    query: str = ""
    category: str | None = None
    min_price_cents: int | None = None
    max_price_cents: int | None = None

    def is_unfiltered_live(self) -> bool:
        return (
            self.view == "live"
            and not self.query
            and self.category is None
            and self.min_price_cents is None
            and self.max_price_cents is None
        )

    def conditions(self) -> list[ColumnElement[bool]]:
        now = func.now()
        conditions: list[ColumnElement[bool]] = [listings.c.removed_at.is_(None)]
        if self.view == "closed":
            conditions.append(auctions.c.status.in_(("sold", "unsold")))
        elif self.view == "scheduled":
            conditions.extend([auctions.c.status == "scheduled", auctions.c.starts_at > now])
        else:
            conditions.extend(
                [
                    auctions.c.status == "live",
                    auctions.c.starts_at <= now,
                    auctions.c.effective_end_at > now,
                ]
            )
            if self.view == "ending_soon":
                conditions.append(auctions.c.effective_end_at <= now + timedelta(hours=1))

        if self.query:
            conditions.append(text_match(self.query))
        if self.category is not None:
            conditions.append(listings.c.category == self.category)
        if self.min_price_cents is not None:
            conditions.append(auctions.c.current_price_cents >= self.min_price_cents)
        if self.max_price_cents is not None:
            conditions.append(auctions.c.current_price_cents <= self.max_price_cents)
        return conditions

from dataclasses import dataclass
from datetime import timedelta
from typing import Literal

from sqlalchemy import func
from sqlalchemy.sql.elements import ColumnElement

from app.db.domain import auctions, listings

CatalogView = Literal["live", "ending_soon", "scheduled", "closed"]
CatalogSort = Literal["ending_soon", "newest", "most_bids", "price_low", "price_high"]

SORT_ORDER = {
    "ending_soon": auctions.c.effective_end_at.asc(),
    "newest": auctions.c.created_at.desc(),
    "most_bids": auctions.c.bid_count.desc(),
    "price_low": auctions.c.current_price_cents.asc(),
    "price_high": auctions.c.current_price_cents.desc(),
}


@dataclass(frozen=True)
class CatalogSearch:
    view: CatalogView = "live"
    sort: CatalogSort = "ending_soon"
    query: str = ""
    category: str | None = None
    min_price_cents: int | None = None
    max_price_cents: int | None = None

    def is_default(self) -> bool:
        return self == CatalogSearch()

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
            conditions.append(
                listings.c.search_vector.bool_op("@@")(func.plainto_tsquery("simple", self.query))
            )
        if self.category is not None:
            conditions.append(listings.c.category == self.category)
        if self.min_price_cents is not None:
            conditions.append(auctions.c.current_price_cents >= self.min_price_cents)
        if self.max_price_cents is not None:
            conditions.append(auctions.c.current_price_cents <= self.max_price_cents)
        return conditions

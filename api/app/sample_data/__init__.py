from collections.abc import Callable

from sqlalchemy import Connection

from app.sample_data import (
    accounts,
    admin,
    auctions,
    catalog,
    delivery,
    drafts,
    evidence,
    invites,
    listings,
    notifications,
    password_reset,
    payments,
    publish,
    ratings,
    search,
    sessions,
    watchlist,
)

FEATURES: dict[str, tuple[Callable[[Connection], None], tuple[str, ...]]] = {
    "accounts": (accounts.seed, ()),
    "drafts": (drafts.seed, ()),
    "publish": (publish.seed, ("drafts",)),
    "listings": (listings.seed, ("accounts",)),
    "auctions": (auctions.seed, ("listings",)),
    "catalog": (catalog.seed, ("auctions",)),
    "search": (search.seed, ("catalog",)),
    "password-reset": (password_reset.seed, ("accounts",)),
    "sessions": (sessions.seed, ("accounts",)),
    "watchlist": (watchlist.seed, ("auctions",)),
    "payments": (payments.seed, ("auctions",)),
    "notifications": (notifications.seed, ("payments",)),
    "delivery": (delivery.seed, ()),
    "ratings": (ratings.seed, ("payments",)),
    "admin": (admin.seed, ("ratings", "invites")),
    "invites": (invites.seed, ("accounts",)),
    "verification": (evidence.seed, ("auctions",)),
}


def seed_features(db: Connection, feature: str | None, *, include_drafts: bool = True) -> None:
    seeded: set[str] = set()

    def seed(name: str) -> None:
        if name in seeded:
            return
        write, dependencies = FEATURES[name]
        for dependency in dependencies:
            seed(dependency)
        write(db)
        seeded.add(name)

    for name in FEATURES if feature is None else (feature,):
        if feature is None and name in ("drafts", "publish") and not include_drafts:
            continue
        seed(name)

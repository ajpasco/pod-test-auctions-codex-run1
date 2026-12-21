from datetime import timedelta

from sqlalchemy import Connection

from app.db.domain import admin_actions, ratings
from app.sample_data.common import ADMIN, BUYER, CLOSED_AT, DEMO, SELLER, SOLD, put


def seed(db: Connection) -> None:
    account_review = CLOSED_AT + timedelta(hours=1)
    rating_removed = CLOSED_AT + timedelta(days=1)
    rating_id = DEMO + 1
    put(
        db,
        ratings,
        id=rating_id,
        order_id=SOLD,
        rater_role="seller",
        rater_id=SELLER,
        rated_user_id=BUYER,
        stars=1,
        comment="Sample removed rating.",
        removed_at=rating_removed,
        removed_by=ADMIN,
        created_at=CLOSED_AT,
    )
    for offset, action, kind, target, reason, outcome, timestamp in (
        (
            20,
            "suspend_account",
            "account",
            BUYER,
            "Reports under review",
            "suspended",
            account_review,
        ),
        (21, "restore_account", "account", BUYER, "Review completed", "restored", account_review),
        (22, "remove_rating", "rating", rating_id, "Abusive comment", "removed", rating_removed),
    ):
        put(
            db,
            admin_actions,
            id=DEMO + offset,
            admin_id=ADMIN,
            action=action,
            target_kind=kind,
            target_id=target,
            reason=reason,
            outcome=outcome,
            created_at=timestamp,
        )

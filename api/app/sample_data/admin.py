from sqlalchemy import Connection

from app.db.domain import admin_actions
from app.sample_data import admin_audit
from app.sample_data.common import ADMIN, CANCELLED, put


def seed(db: Connection) -> None:
    put(
        db,
        admin_actions,
        id=CANCELLED,
        admin_id=ADMIN,
        action="remove_listing",
        target_kind="listing",
        target_id=CANCELLED,
        reason="Sample ownership review",
        outcome="cancelled",
    )
    admin_audit.seed(db)

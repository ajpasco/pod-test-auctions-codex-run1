from sqlalchemy import Connection

from app.db.domain import admin_actions
from app.sample_data.common import ADMIN, DEMO, put


def seed(db: Connection) -> None:
    put(
        db,
        admin_actions,
        id=DEMO + 2,
        admin_id=ADMIN,
        action="invite",
        target_kind="invite",
        target_id=DEMO,
        reason="Sample invitation",
        outcome="created",
    )

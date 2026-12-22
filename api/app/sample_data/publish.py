from datetime import timedelta

from sqlalchemy import Connection, inspect

from app.db.domain import seller_drafts
from app.sample_data.common import DEMO, database_time
from app.sample_data.drafts import seed_draft


def seed(db: Connection) -> None:
    if not inspect(db).has_table(seller_drafts.name):
        return
    seed_draft(
        db,
        DEMO + 11,
        "demo-scheduled-seller@lotline.invalid",
        "Sample Scheduled Seller",
        3,
        database_time(db) + timedelta(hours=1),
    )

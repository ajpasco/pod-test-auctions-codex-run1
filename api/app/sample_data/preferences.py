from sqlalchemy import Connection

from app.db.domain import user_settings
from app.sample_data.common import SELLER, put


def seed(db: Connection, user_id: int) -> None:
    # The seller demonstrates a saved opt-out. Repeated seeding preserves edits.
    if user_id == SELLER:
        put(db, user_settings, user_id=user_id, outbid=False, ending_soon=False)
    else:
        put(db, user_settings, user_id=user_id)

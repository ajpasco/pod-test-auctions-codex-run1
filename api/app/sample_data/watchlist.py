from sqlalchemy import Connection

from app.db.domain import watches
from app.sample_data.common import BUYER, LIVE, SOLD, put


def seed(db: Connection) -> None:
    put(db, watches, user_id=BUYER, auction_id=LIVE)
    put(db, watches, user_id=BUYER, auction_id=SOLD)

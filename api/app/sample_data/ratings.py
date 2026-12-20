from sqlalchemy import Connection

from app.db.domain import ratings
from app.sample_data.common import BUYER, SELLER, SOLD, put


def seed(db: Connection) -> None:
    put(
        db,
        ratings,
        id=SOLD,
        order_id=SOLD,
        rater_role="buyer",
        rater_id=BUYER,
        rated_user_id=SELLER,
        stars=5,
        comment="Item matched the description.",
    )

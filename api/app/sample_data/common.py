from datetime import UTC, datetime
from typing import Any, cast

from sqlalchemy import Connection, Table, func, select
from sqlalchemy.dialects.postgresql import insert

DEMO = 1_000_001
SELLER = DEMO
BUYER = DEMO + 1
ADMIN = DEMO + 2
SOLD = DEMO
CANCELLED = DEMO + 1
UNSOLD = DEMO + 2
LIVE = DEMO + 3
SCHEDULED = DEMO + 4
CHECKOUT_LOT = DEMO + 6
CLOSED_AT = datetime(2026, 12, 18, 18, tzinfo=UTC)


def put(db: Connection, table: Table, **values: Any) -> bool:
    result = db.scalar(
        insert(table)
        .values(**values)
        .on_conflict_do_nothing(index_elements=list(table.primary_key.columns))
        .returning(next(iter(table.primary_key.columns)))
    )
    return result is not None


def database_time(db: Connection) -> datetime:
    return cast(datetime, db.scalar(select(func.date_trunc("second", func.now()))))

import subprocess
import sys
from uuid import uuid4

import psycopg
from fastapi.testclient import TestClient
from test_downgrade_to_base import scratch_database as scratch_database
from test_watches import ORIGIN, sign_in

from app.main import app
from app.sample_data.common import SELLER, SOLD


def test_watch_receipts_survive_a_refused_downgrade(scratch_database: psycopg.Connection) -> None:
    db = scratch_database
    alembic = [sys.executable, "-m", "alembic"]
    revision_query = "SELECT version_num FROM alembic_version"
    starting_revision = db.execute(revision_query).fetchall()

    subprocess.run([*alembic, "downgrade", "0006"], check=True)
    assert db.execute(revision_query).fetchall() == [("0006",)]
    assert db.execute("SELECT to_regclass('watch_operations')").fetchone() == (None,)
    subprocess.run([*alembic, "upgrade", "head"], check=True)
    assert db.execute(revision_query).fetchall() == starting_revision
    assert db.execute("SELECT * FROM watch_operations").fetchall() == []

    subprocess.run([sys.executable, "-m", "app.dev", "seed", "--feature", "watchlist"], check=True)
    path = f"/account/watchlist/{SOLD}"
    watch_id, unwatch_id = uuid4(), uuid4()
    with TestClient(app, base_url=ORIGIN) as client:
        headers = sign_in(client, "seller", SELLER)
        watch = {**headers, "X-Watch-Operation": str(watch_id)}
        unwatch = {**headers, "X-Watch-Operation": str(unwatch_id)}
        watched = client.put(path, headers=watch)
        unwatched = client.delete(path, headers=unwatch)
        assert watched.status_code == unwatched.status_code == 200
        assert watched.json() == {"auction_id": SOLD, "watching": True}
        assert unwatched.json() == {"auction_id": SOLD, "watching": False}

        receipts_query = (
            "SELECT user_id, operation_id, auction_id, watching "
            "FROM watch_operations ORDER BY watching"
        )
        receipts = [(SELLER, unwatch_id, SOLD, False), (SELLER, watch_id, SOLD, True)]
        assert db.execute(receipts_query).fetchall() == receipts

        result = subprocess.run(
            [*alembic, "downgrade", "0006"], capture_output=True, text=True, check=False
        )
        assert result.returncode != 0, "Downgrade to 0006 erased confirmed watch receipts"
        assert "ObjectNotInPrerequisiteState" in result.stderr
        assert db.execute(revision_query).fetchall() == starting_revision
        assert db.execute(receipts_query).fetchall() == receipts

        subprocess.run([*alembic, "upgrade", "head"], check=True)
        replay = client.put(path, headers=watch)
        assert replay.status_code == 200
        assert replay.json() == watched.json()
        watchlist = client.get("/account/watchlist")
        assert watchlist.status_code == 200
        assert SOLD not in {item["auction_id"] for item in watchlist.json()["items"]}
        assert db.execute(receipts_query).fetchall() == receipts

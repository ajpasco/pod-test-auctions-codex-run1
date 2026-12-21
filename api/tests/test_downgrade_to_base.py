import subprocess
import sys
from collections.abc import Iterator
from urllib.parse import urlsplit
from uuid import uuid4

import psycopg
import pytest
from psycopg import sql

from app.settings import load_settings


@pytest.fixture
def scratch_database(monkeypatch: pytest.MonkeyPatch) -> Iterator[psycopg.Connection]:
    settings = load_settings("migration")
    assert settings.environment == "test"
    database = f"lotline_test_downgrade_{uuid4().hex}"
    identifier = sql.Identifier(database)
    url = urlsplit(settings.database_url)._replace(path=f"/{database}").geturl()
    with psycopg.connect(**settings.database_connect_args, autocommit=True) as admin:
        admin.execute(sql.SQL("CREATE DATABASE {} TEMPLATE template0").format(identifier))
        try:
            monkeypatch.setenv("DATABASE_URL", url)
            subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"], check=True)
            with psycopg.connect(url, autocommit=True) as db:
                yield db
        finally:
            admin.execute(sql.SQL("DROP DATABASE {}").format(identifier))


@pytest.mark.parametrize("job_status", [None, "todo", "doing"], ids=["record", "queued", "running"])
def test_downgrade_to_base_preserves_protected_data(
    scratch_database: psycopg.Connection, job_status: str | None
) -> None:
    db = scratch_database
    if job_status is None:
        db.execute("INSERT INTO baseline_accounts (id, sample_code) VALUES (1, 'a')")
        db.execute(
            "INSERT INTO baseline_records (id, account_id, label, amount_cents, sequence, "
            "created_at, fingerprint) VALUES (1, 1, 'Synthetic record', 500, 1, now(), repeat('0', 64))"
        )
    else:
        with db.transaction():
            db.execute("SET LOCAL search_path TO lotline_queue")
            db.execute(
                "INSERT INTO procrastinate_jobs (queue_name, task_name, status) "
                "VALUES ('email', 'test_delivery', %s)",
                (job_status,),
            )

    queries = (
        "SELECT * FROM baseline_accounts",
        "SELECT * FROM baseline_records",
        "SELECT * FROM lotline_queue.procrastinate_jobs",
        "SELECT * FROM lotline_queue.procrastinate_events ORDER BY id",
        "SELECT version_num FROM alembic_version",
        "SELECT to_regclass('ix_auctions_catalog_end')::text",
    )
    before = [db.execute(query).fetchall() for query in queries]
    result = subprocess.run(
        [sys.executable, "-m", "alembic", "downgrade", "base"],
        capture_output=True,
        text=True,
        check=False,
    )

    assert result.returncode != 0, "Downgrade to base succeeded with protected data"
    assert "ObjectNotInPrerequisiteState" in result.stderr
    assert [db.execute(query).fetchall() for query in queries] == before

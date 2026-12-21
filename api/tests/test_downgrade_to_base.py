import subprocess
import sys
import time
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


def test_downgrade_to_base_preserves_job_committed_while_waiting_for_lock(
    scratch_database: psycopg.Connection, monkeypatch: pytest.MonkeyPatch
) -> None:
    db = scratch_database
    db.execute(
        sql.SQL("ALTER DATABASE {} SET default_transaction_isolation TO 'repeatable read'").format(
            sql.Identifier(db.info.dbname)
        )
    )
    monkeypatch.setenv("PGAPPNAME", "bug64_downgrade")
    job_query = "SELECT * FROM lotline_queue.procrastinate_jobs"
    version_query = "SELECT version_num FROM alembic_version"
    starting_version = db.execute(version_query).fetchall()
    with psycopg.connect(**load_settings("migration").database_connect_args) as writer:
        writer.execute("SET LOCAL search_path TO lotline_queue")
        writer.execute(
            "INSERT INTO procrastinate_jobs (queue_name, task_name, status) "
            "VALUES ('email', 'test_delivery', 'todo')"
        )
        queued_jobs = writer.execute(job_query).fetchall()
        with subprocess.Popen(
            [sys.executable, "-m", "alembic", "downgrade", "base"],
            stderr=subprocess.PIPE,
            text=True,
        ) as migration:
            try:
                # Commit only after Alembic has begun the downgrade and reached the lock.
                deadline = time.monotonic() + 10
                while time.monotonic() < deadline and migration.poll() is None:
                    lock_wait = db.execute(
                        "SELECT 1 FROM pg_stat_activity "
                        "WHERE application_name = 'bug64_downgrade' "
                        "AND %s = ANY(pg_blocking_pids(pid))",
                        (writer.info.backend_pid,),
                    ).fetchone()
                    if lock_wait:
                        break
                    time.sleep(0.01)
                else:
                    pytest.fail("The downgrade did not wait for the job writer")

                writer.commit()
                _, stderr = migration.communicate(timeout=10)
            finally:
                if migration.poll() is None:
                    migration.kill()

    assert migration.returncode != 0, "Downgrade to base erased the concurrently committed job"
    assert "Cannot downgrade to base with queued or running jobs" in stderr
    assert db.execute(job_query).fetchall() == queued_jobs
    assert db.execute(version_query).fetchall() == starting_version


@pytest.mark.parametrize("record", ["draft", "photo"])
def test_downgrade_preserves_seller_draft_data(
    scratch_database: psycopg.Connection, record: str
) -> None:
    db = scratch_database
    seller = db.execute(
        "INSERT INTO users (email, display_name, password_hash) "
        "VALUES ('draft-migration@example.invalid', 'Draft migration', 'fixture') RETURNING id"
    ).fetchone()
    assert seller is not None
    if record == "draft":
        db.execute(
            "INSERT INTO seller_drafts "
            "(seller_id, title, description, category, starting_price_cents, duration_days, photo_ids) "
            "VALUES (%s, 'Camera', 'With finder', 'Cameras', 100, 1, '{}')",
            seller,
        )
    else:
        db.execute(
            "INSERT INTO seller_draft_photos (id, seller_id, content_type, original) "
            "VALUES (%s, %s, 'image/png', %s)",
            (uuid4(), seller[0], b"pending photo bytes"),
        )

    queries = (
        "SELECT * FROM seller_drafts",
        "SELECT * FROM seller_draft_photos",
        "SELECT version_num FROM alembic_version",
    )
    before = [db.execute(query).fetchall() for query in queries]
    result = subprocess.run(
        [sys.executable, "-m", "alembic", "downgrade", "0006"],
        capture_output=True,
        text=True,
        check=False,
    )

    assert result.returncode != 0, "Downgrade succeeded with seller draft data"
    assert "ObjectNotInPrerequisiteState" in result.stderr
    assert [db.execute(query).fetchall() for query in queries] == before

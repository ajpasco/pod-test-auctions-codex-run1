"""Baseline record, local sample and worker tables."""

from pathlib import Path

import sqlalchemy as sa

from alembic import op

revision = "0001"
down_revision = None


def upgrade() -> None:
    op.create_table(
        "baseline_accounts",
        sa.Column("id", sa.BigInteger(), primary_key=True),
        sa.Column("sample_code", sa.String(1), nullable=False, unique=True),
    )
    op.create_table(
        "baseline_records",
        sa.Column("id", sa.BigInteger(), primary_key=True),
        sa.Column(
            "account_id", sa.BigInteger(), sa.ForeignKey("baseline_accounts.id"), nullable=False
        ),
        sa.Column("label", sa.Text(), nullable=False),
        sa.Column("amount_cents", sa.BigInteger(), nullable=False),
        sa.Column("sequence", sa.BigInteger(), nullable=False, unique=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("fingerprint", sa.String(64), nullable=False),
    )
    op.create_table(
        "baseline_sessions",
        sa.Column("digest", sa.String(64), primary_key=True),
        sa.Column(
            "account_id", sa.BigInteger(), sa.ForeignKey("baseline_accounts.id"), nullable=False
        ),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "baseline_messages",
        sa.Column("id", sa.BigInteger(), sa.Identity(), primary_key=True),
        sa.Column("subject", sa.Text(), nullable=False),
    )
    op.create_table(
        "proof_listings",
        sa.Column("id", sa.BigInteger(), primary_key=True),
        sa.Column("title", sa.Text(), nullable=False),
    )
    op.create_table(
        "worker_heartbeats",
        sa.Column("worker_id", sa.String(36), primary_key=True),
        sa.Column("seen_at", sa.DateTime(timezone=True), nullable=False),
    )
    # Keep the pinned Procrastinate 3.5.3 schema reproducible for future upgrades.
    schema = Path(__file__).with_name("procrastinate-3.5.3.sql").read_text()
    op.execute("CREATE SCHEMA lotline_queue")
    op.execute("SET LOCAL search_path TO lotline_queue")
    op.get_bind().exec_driver_sql(schema.replace("%", "%%"))
    op.execute("SET LOCAL search_path TO public")


def downgrade() -> None:
    tables = (
        "worker_heartbeats",
        "proof_listings",
        "baseline_messages",
        "baseline_sessions",
        "baseline_records",
        "baseline_accounts",
    )
    # Block writes to the protected tables until the checks and drops finish.
    op.execute(
        f"LOCK TABLE {', '.join(tables)}, lotline_queue.procrastinate_jobs IN ACCESS EXCLUSIVE MODE"
    )
    records = " UNION ALL ".join(f"SELECT 1 FROM {table}" for table in tables)  # noqa: S608
    pending_jobs = "SELECT 1 FROM lotline_queue.procrastinate_jobs WHERE status IN ('todo', 'doing')"
    op.execute(f"""
        DO $$
        BEGIN
            IF EXISTS ({records}) THEN
                RAISE EXCEPTION 'Cannot downgrade to base with baseline data'
                    USING ERRCODE = '55000';
            END IF;
            IF EXISTS ({pending_jobs}) THEN
                RAISE EXCEPTION 'Cannot downgrade to base with queued or running jobs'
                    USING ERRCODE = '55000';
            END IF;
        END;
        $$
    """)

    op.execute("DROP SCHEMA lotline_queue CASCADE")
    for table in tables:
        op.drop_table(table)

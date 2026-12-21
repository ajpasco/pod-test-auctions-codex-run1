"""Index private record lookups without rewriting retained records."""

from alembic import op

revision = "0002"
down_revision = "0001"


def upgrade() -> None:
    op.create_index("ix_baseline_records_account_id", "baseline_records", ["account_id"])


def downgrade() -> None:
    op.drop_index("ix_baseline_records_account_id", table_name="baseline_records")

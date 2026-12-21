"""Record watch outcomes so a lost response can be retried safely."""

import sqlalchemy as sa

from alembic import op

revision = "0007_watch_operations"
down_revision = "0006"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "watch_operations",
        sa.Column(
            "user_id",
            sa.BigInteger,
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("operation_id", sa.Uuid, primary_key=True),
        sa.Column("auction_id", sa.BigInteger, nullable=False),
        sa.Column("watching", sa.Boolean, nullable=False),
    )


def downgrade() -> None:
    op.drop_table("watch_operations")

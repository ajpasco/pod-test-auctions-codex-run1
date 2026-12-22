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
    op.execute("LOCK TABLE watch_operations IN ACCESS EXCLUSIVE MODE")
    op.execute(
        """
        DO $$
        BEGIN
            IF EXISTS (SELECT 1 FROM watch_operations) THEN
                RAISE EXCEPTION 'Cannot downgrade with confirmed watch operation receipts'
                    USING ERRCODE = 'object_not_in_prerequisite_state';
            END IF;
        END
        $$;
        """
    )
    op.drop_table("watch_operations")

"""Store reset requests before looking up an account."""

import sqlalchemy as sa

from alembic import op

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "password_reset_requests",
        sa.Column("id", sa.BigInteger(), sa.Identity(), primary_key=True),
        sa.Column("sealed_destination", sa.Text(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.Column("retry_at", sa.DateTime(timezone=True)),
    )


def downgrade() -> None:
    op.execute("LOCK TABLE password_reset_requests IN ACCESS EXCLUSIVE MODE")
    op.execute(
        """
        DO $$
        BEGIN
            IF EXISTS (SELECT 1 FROM password_reset_requests) THEN
                RAISE EXCEPTION 'Cannot downgrade with pending password reset requests'
                    USING ERRCODE = 'object_not_in_prerequisite_state';
            END IF;
        END
        $$;
        """
    )
    op.drop_table("password_reset_requests")

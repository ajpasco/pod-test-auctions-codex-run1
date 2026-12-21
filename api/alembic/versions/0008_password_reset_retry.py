"""Quarantine password reset requests that cannot be opened with the current key."""

import sqlalchemy as sa

from alembic import op

revision = "0008"
down_revision = "0007"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("password_reset_requests", sa.Column("retry_at", sa.DateTime(timezone=True)))


def downgrade() -> None:
    op.execute("LOCK TABLE password_reset_requests IN ACCESS EXCLUSIVE MODE")
    op.execute(
        """
        DO $$
        BEGIN
            IF EXISTS (SELECT 1 FROM password_reset_requests WHERE retry_at IS NOT NULL) THEN
                RAISE EXCEPTION 'Cannot downgrade with pending password reset requests'
                    USING ERRCODE = 'object_not_in_prerequisite_state';
            END IF;
        END
        $$;
        """
    )
    op.drop_column("password_reset_requests", "retry_at")

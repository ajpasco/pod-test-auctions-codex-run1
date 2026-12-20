"""Validate appends against retained auction history."""

from pathlib import Path

from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Install the guard on databases created before revision 0003 included it.
    op.execute(Path(__file__).with_name("marketplace-log-append-v1.sql").read_text())


def downgrade() -> None:
    # Revisions 0003 and 0004 retain the same history and require the same guard.
    pass

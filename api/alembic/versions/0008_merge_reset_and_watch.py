"""Join the password reset and watch operation revisions."""

revision = "0008_merge_reset_and_watch"
down_revision = ("0007", "0007_watch_operations")
branch_labels = None
depends_on = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass

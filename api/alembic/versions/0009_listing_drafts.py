"""Store private seller drafts and the photo worker's durable inputs."""

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import ARRAY, UUID

from alembic import op

revision = "0009_listing_drafts"
down_revision = "0008_merge_reset_and_watch"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "seller_drafts",
        sa.Column(
            "seller_id",
            sa.BigInteger(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("title", sa.String(80), nullable=False),
        sa.Column("description", sa.String(2000), nullable=False),
        sa.Column("category", sa.String(16), nullable=False),
        sa.Column("starting_price_cents", sa.BigInteger(), nullable=False),
        sa.Column("duration_days", sa.Integer(), nullable=False),
        sa.Column("starts_at", sa.DateTime(timezone=True)),
        sa.Column("photo_ids", ARRAY(UUID()), nullable=False),
    )
    op.create_table(
        "seller_draft_photos",
        sa.Column("id", UUID(), primary_key=True),
        sa.Column(
            "seller_id",
            sa.BigInteger(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
            index=True,
        ),
        sa.Column("content_type", sa.String(24), nullable=False),
        sa.Column("original", sa.LargeBinary()),
        sa.Column("original_key", sa.Text()),
        sa.Column("upload_size", sa.Integer()),
        sa.Column("preview", sa.LargeBinary()),
        sa.Column("thumbnail", sa.LargeBinary()),
        sa.Column("storage_key", sa.Text()),
        sa.Column("status", sa.String(12), nullable=False, server_default="pending"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.clock_timestamp(),
        ),
        sa.CheckConstraint(
            "status IN ('uploading', 'pending', 'ready', 'rejected')",
            name="ck_seller_draft_photo_status",
        ),
    )


def downgrade() -> None:
    op.execute("LOCK TABLE seller_draft_photos, seller_drafts IN ACCESS EXCLUSIVE MODE")
    op.execute("""
        DO $$
        BEGIN
            IF EXISTS (SELECT 1 FROM seller_drafts)
                OR EXISTS (SELECT 1 FROM seller_draft_photos) THEN
                RAISE EXCEPTION 'Cannot downgrade with seller drafts or photos'
                    USING ERRCODE = '55000';
            END IF;
        END;
        $$
    """)
    op.drop_table("seller_draft_photos")
    op.drop_table("seller_drafts")

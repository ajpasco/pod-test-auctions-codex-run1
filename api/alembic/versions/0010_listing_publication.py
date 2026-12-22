"""Track draft versions and preserve published photo variants."""

import sqlalchemy as sa

from alembic import op

revision = "0010_listing_publication"
down_revision = "0009_listing_drafts"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "seller_drafts",
        sa.Column("version", sa.UUID(), nullable=False, server_default=sa.text("gen_random_uuid()")),
    )
    # Older app instances can still write a draft during rollout.
    op.execute("""
        CREATE FUNCTION version_seller_draft() RETURNS trigger
        LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
        BEGIN
            IF NEW IS DISTINCT FROM OLD THEN
                NEW.version := gen_random_uuid();
            END IF;
            RETURN NEW;
        END;
        $$;
        CREATE TRIGGER version_seller_draft
        BEFORE UPDATE ON seller_drafts FOR EACH ROW EXECUTE FUNCTION version_seller_draft();
    """)
    op.create_table(
        "listing_publications",
        sa.Column("draft_version", sa.UUID(), primary_key=True),
        sa.Column(
            "listing_id", sa.BigInteger(), sa.ForeignKey("listings.id"), nullable=False, unique=True
        ),
        sa.Column("title", sa.String(80), nullable=False),
        sa.Column("status", sa.String(12), nullable=False),
        sa.CheckConstraint("status IN ('scheduled', 'live')", name="ck_listing_publications_status"),
    )
    op.create_table(
        "published_listing_photos",
        sa.Column("id", sa.UUID(), primary_key=True),
        sa.Column(
            "listing_photo_id",
            sa.BigInteger(),
            sa.ForeignKey("listing_photos.id", ondelete="CASCADE"),
            nullable=False,
            unique=True,
        ),
        sa.Column("preview", sa.LargeBinary()),
        sa.Column("storage_key", sa.Text()),
        sa.CheckConstraint(
            "(preview IS NOT NULL) <> (storage_key IS NOT NULL)",
            name="ck_published_listing_photos_variant",
        ),
    )


def downgrade() -> None:
    op.execute("LOCK TABLE listing_publications, published_listing_photos IN ACCESS EXCLUSIVE MODE")
    op.execute("""
        DO $$
        BEGIN
            IF EXISTS (SELECT 1 FROM listing_publications)
                OR EXISTS (SELECT 1 FROM published_listing_photos) THEN
                RAISE EXCEPTION 'Cannot downgrade with published draft evidence or photos'
                    USING ERRCODE = '55000';
            END IF;
        END;
        $$
    """)
    op.drop_table("published_listing_photos")
    op.drop_table("listing_publications")
    op.execute("DROP TRIGGER version_seller_draft ON seller_drafts")
    op.execute("DROP FUNCTION version_seller_draft()")
    op.drop_column("seller_drafts", "version")

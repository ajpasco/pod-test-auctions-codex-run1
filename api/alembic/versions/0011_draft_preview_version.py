"""Distinguish a saved preview from later draft edits."""

import sqlalchemy as sa

from alembic import op

revision = "0011_draft_preview_version"
down_revision = "0010_listing_publication"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("seller_drafts", sa.Column("preview_version", sa.UUID()))
    op.execute("""
        CREATE FUNCTION invalidate_draft_preview() RETURNS trigger
        LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
        BEGIN
            IF NEW.preview_version IS NOT DISTINCT FROM OLD.preview_version
                AND NEW IS DISTINCT FROM OLD THEN
                NEW.preview_version := NULL;
            END IF;
            RETURN NEW;
        END;
        $$;
        CREATE TRIGGER invalidate_draft_preview
        BEFORE UPDATE ON seller_drafts FOR EACH ROW EXECUTE FUNCTION invalidate_draft_preview();
    """)


def downgrade() -> None:
    op.execute("DROP TRIGGER invalidate_draft_preview ON seller_drafts")
    op.execute("DROP FUNCTION invalidate_draft_preview()")
    op.drop_column("seller_drafts", "preview_version")

"""Validate appends against retained auction history."""

from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE FUNCTION validate_log_append() RETURNS trigger
        LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
        DECLARE
            head_sequence bigint;
            head_fingerprint text;
        BEGIN
            PERFORM 1 FROM auctions WHERE id = NEW.auction_id FOR NO KEY UPDATE;

            SELECT sequence, fingerprint INTO head_sequence, head_fingerprint
            FROM log_entries
            WHERE auction_id = NEW.auction_id
            ORDER BY sequence DESC
            LIMIT 1;

            IF NEW.sequence IS DISTINCT FROM COALESCE(head_sequence, -1) + 1
               OR NEW.previous_fingerprint IS DISTINCT FROM
                  COALESCE(head_fingerprint, repeat('0', 64)) THEN
                RAISE EXCEPTION 'Log entry does not extend the current auction log'
                    USING ERRCODE = '23000';
            END IF;
            RETURN NEW;
        END;
        $$
    """)
    # Validate while holding the lot lock. Update the cached head only after insertion succeeds.
    op.execute("""
        CREATE TRIGGER validate_log_append
        BEFORE INSERT ON log_entries FOR EACH ROW EXECUTE FUNCTION validate_log_append()
    """)
    op.execute("""
        CREATE OR REPLACE FUNCTION append_log_entry() RETURNS trigger
        LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
        BEGIN
            UPDATE auctions
            SET log_sequence = NEW.sequence, log_fingerprint = NEW.fingerprint
            WHERE id = NEW.auction_id;
            RETURN NULL;
        END;
        $$
    """)


def downgrade() -> None:
    op.execute("DROP TRIGGER validate_log_append ON log_entries")
    op.execute("DROP FUNCTION validate_log_append()")
    op.execute("""
        CREATE OR REPLACE FUNCTION append_log_entry() RETURNS trigger
        LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
        BEGIN
            UPDATE auctions
            SET log_sequence = NEW.sequence, log_fingerprint = NEW.fingerprint
            WHERE id = NEW.auction_id
              AND log_sequence = NEW.sequence - 1
              AND log_fingerprint = NEW.previous_fingerprint;
            IF NOT FOUND THEN
                RAISE EXCEPTION 'Log entry does not extend the current auction log'
                    USING ERRCODE = '23000';
            END IF;
            RETURN NULL;
        END;
        $$
    """)

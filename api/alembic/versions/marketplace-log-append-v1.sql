CREATE OR REPLACE FUNCTION validate_log_append() RETURNS trigger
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
$$;

CREATE OR REPLACE TRIGGER validate_log_append
BEFORE INSERT ON log_entries FOR EACH ROW EXECUTE FUNCTION validate_log_append();

-- Refresh the cache only after the entry is inserted.
CREATE OR REPLACE FUNCTION append_log_entry() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
    UPDATE auctions
    SET log_sequence = NEW.sequence, log_fingerprint = NEW.fingerprint
    WHERE id = NEW.auction_id;
    RETURN NULL;
END;
$$;

CREATE OR REPLACE TRIGGER append_log_entry
AFTER INSERT ON log_entries FOR EACH ROW EXECUTE FUNCTION append_log_entry();

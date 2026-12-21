from sqlalchemy import Connection, text

# Reserve a separate ID range from the normal example lots.
FIRST_PROOF_ID = 2_000_001
PROOF_COUNT = 100_000


def seed_proof_catalog(db: Connection) -> None:
    ids = {"first_id": FIRST_PROOF_ID, "last_id": FIRST_PROOF_ID + PROOF_COUNT - 1}
    db.execute(
        text("""
            INSERT INTO listings (id, title, description, category, starting_price_cents, duration_days)
            SELECT id, 'Proof listing ' || (id - :first_id + 1), 'Synthetic Browse workload',
                   'Other', 1000, 7
            FROM generate_series(:first_id, :last_id) AS proof(id)
            ON CONFLICT (id) DO NOTHING
        """),
        ids,
    )
    db.execute(
        text("""
            WITH deadlines AS (
                SELECT id, now() + interval '6 days'
                           + ((id - :first_id) / 1000) * interval '1 minute' AS deadline
                FROM generate_series(:first_id, :last_id) AS proof(id)
            )
            INSERT INTO auctions (
                id, listing_id, status, starts_at, ends_at, effective_end_at,
                current_price_cents, seller_pseudonym
            )
            SELECT id, id, 'live', deadline - interval '7 days', deadline, deadline, 1000, 'proof'
            FROM deadlines
            ON CONFLICT (id) DO NOTHING
        """),
        ids,
    )

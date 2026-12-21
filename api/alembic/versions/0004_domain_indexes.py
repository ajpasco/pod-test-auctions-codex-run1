"""domain_indexes"""

import sqlalchemy as sa

from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_index(
        "ix_auctions_catalog_bids",
        "auctions",
        ["status", sa.literal_column("bid_count DESC"), "id"],
        unique=False,
    )
    op.create_index(
        "ix_auctions_catalog_end", "auctions", ["status", "effective_end_at", "id"], unique=False
    )
    op.create_index(
        "ix_auctions_catalog_newest",
        "auctions",
        ["status", sa.literal_column("created_at DESC"), "id"],
        unique=False,
    )
    op.create_index(
        "ix_auctions_catalog_price",
        "auctions",
        ["status", "current_price_cents", "id"],
        unique=False,
    )
    op.create_index(
        "ix_auctions_live_deadline",
        "auctions",
        ["effective_end_at", "id"],
        unique=False,
        postgresql_where=sa.text("status = 'live'"),
    )
    op.create_index(
        "ix_auctions_scheduled_start",
        "auctions",
        ["starts_at", "id"],
        unique=False,
        postgresql_where=sa.text("status = 'scheduled'"),
    )
    op.create_index("ix_listings_category_id", "listings", ["category", "id"], unique=False)
    op.create_index(
        "ix_listings_search", "listings", ["search_vector"], unique=False, postgresql_using="gin"
    )
    op.create_index(
        "ix_notifications_recovery", "notifications", ["status", "lease_expires_at"], unique=False
    )
    op.create_index(
        "ix_orders_pending_deadline",
        "orders",
        ["deadline_at", "id"],
        unique=False,
        postgresql_where=sa.text("status = 'awaiting_payment'"),
    )
    op.create_index(
        "ix_payment_sessions_open_expiry",
        "payment_sessions",
        ["expires_at"],
        unique=False,
        postgresql_where=sa.text("status = 'open'"),
    )
    op.create_index("ix_worker_heartbeats_seen_at", "worker_heartbeats", ["seen_at"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_worker_heartbeats_seen_at", table_name="worker_heartbeats")
    op.drop_index(
        "ix_payment_sessions_open_expiry",
        table_name="payment_sessions",
        postgresql_where=sa.text("status = 'open'"),
    )
    op.drop_index(
        "ix_orders_pending_deadline",
        table_name="orders",
        postgresql_where=sa.text("status = 'awaiting_payment'"),
    )
    op.drop_index("ix_notifications_recovery", table_name="notifications")
    op.drop_index("ix_listings_search", table_name="listings", postgresql_using="gin")
    op.drop_index("ix_listings_category_id", table_name="listings")
    op.drop_index(
        "ix_auctions_scheduled_start",
        table_name="auctions",
        postgresql_where=sa.text("status = 'scheduled'"),
    )
    op.drop_index(
        "ix_auctions_live_deadline",
        table_name="auctions",
        postgresql_where=sa.text("status = 'live'"),
    )
    op.drop_index("ix_auctions_catalog_price", table_name="auctions")
    op.drop_index("ix_auctions_catalog_newest", table_name="auctions")
    op.drop_index("ix_auctions_catalog_end", table_name="auctions")
    op.drop_index("ix_auctions_catalog_bids", table_name="auctions")

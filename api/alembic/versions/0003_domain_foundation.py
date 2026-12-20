"""Create the marketplace schema and enforce append-only history."""

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "admin_actions",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=False), nullable=False),
        sa.Column("admin_id", sa.BigInteger(), nullable=False),
        sa.Column("action", sa.String(length=32), nullable=False),
        sa.Column("target_kind", sa.String(length=24), nullable=False),
        sa.Column("target_id", sa.BigInteger(), nullable=False),
        sa.Column("reason", sa.String(length=500), nullable=False),
        sa.Column("outcome", sa.String(length=32), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.CheckConstraint("reason <> ''", name="ck_admin_actions_reason"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_admin_actions_admin_id"), "admin_actions", ["admin_id"], unique=False)
    op.create_table(
        "rate_limits",
        sa.Column("kind", sa.String(length=24), nullable=False),
        sa.Column("key", sa.String(length=128), nullable=False),
        sa.Column("window_start", sa.DateTime(timezone=True), nullable=False),
        sa.Column("count", sa.Integer(), nullable=False),
        sa.Column("blocked_until", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("count > 0", name="ck_rate_limits_count"),
        sa.PrimaryKeyConstraint("kind", "key", "window_start"),
    )
    op.create_index(
        op.f("ix_rate_limits_window_start"), "rate_limits", ["window_start"], unique=False
    )
    op.create_table(
        "users",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=False), nullable=False),
        sa.Column("email", sa.String(length=254), nullable=False),
        sa.Column("display_name", sa.String(length=30), nullable=False),
        sa.Column("password_hash", sa.Text(), nullable=False),
        sa.Column("email_confirmed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("is_admin", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("suspended_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.CheckConstraint("char_length(display_name) >= 2", name="ck_users_display_name_length"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ux_users_display_name", "users", [sa.literal_column("lower(display_name)")], unique=True
    )
    op.create_index("ux_users_email", "users", [sa.literal_column("lower(email)")], unique=True)
    op.create_table(
        "invites",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=False), nullable=False),
        sa.Column("email", sa.String(length=254), nullable=False),
        sa.Column("issuer_id", sa.BigInteger(), nullable=True),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.ForeignKeyConstraint(["issuer_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("token_hash"),
    )
    op.create_table(
        "listings",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=False), nullable=False),
        sa.Column("seller_id", sa.BigInteger(), nullable=True),
        sa.Column("title", sa.String(length=80), nullable=False),
        sa.Column("description", sa.String(length=2000), nullable=False),
        sa.Column("category", sa.String(length=16), nullable=False),
        sa.Column("location", sa.Text(), nullable=True),
        sa.Column("starting_price_cents", sa.BigInteger(), nullable=False),
        sa.Column("duration_days", sa.Integer(), nullable=False),
        sa.Column("scheduled_start_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("revision", sa.BigInteger(), server_default=sa.text("1"), nullable=False),
        sa.Column("removed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.Column(
            "search_vector",
            postgresql.TSVECTOR(),
            sa.Computed(
                "to_tsvector('simple', title || ' ' || description || ' ' || category || ' ' || coalesce(location, '') || ' ' || id::text)",
                persisted=True,
            ),
            nullable=True,
        ),
        sa.CheckConstraint(
            "category IN ('Cars', 'Watches', 'Furniture', 'Cameras', 'Audio', 'Other')",
            name="ck_listings_category",
        ),
        sa.CheckConstraint(
            "title <> '' AND description <> '' AND revision > 0", name="ck_listings_content"
        ),
        sa.CheckConstraint("duration_days IN (1, 3, 5, 7)", name="ck_listings_duration"),
        sa.CheckConstraint(
            "starting_price_cents BETWEEN 100 AND 1000000", name="ck_listings_starting_price"
        ),
        sa.ForeignKeyConstraint(["seller_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_listings_seller_id"), "listings", ["seller_id"], unique=False)
    op.create_table(
        "notifications",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=False), nullable=False),
        sa.Column("event_id", sa.String(length=128), nullable=False),
        sa.Column("recipient_key", sa.String(length=128), nullable=False),
        sa.Column("user_id", sa.BigInteger(), nullable=True),
        sa.Column("kind", sa.String(length=32), nullable=False),
        sa.Column("subject", sa.Text(), nullable=False),
        sa.Column("payload", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("delivery_id", sa.UUID(), nullable=True),
        sa.Column("provider_receipt", sa.String(length=128), nullable=True),
        sa.Column("attempts", sa.Integer(), server_default=sa.text("0"), nullable=False),
        sa.Column("claimed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("lease_expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("sent_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("status", sa.String(length=20), server_default="pending", nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.CheckConstraint(
            "status IN ('pending', 'claimed', 'reconcile', 'sent', 'cancelled') AND attempts >= 0",
            name="ck_notifications_status",
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("delivery_id"),
        sa.UniqueConstraint("event_id", "recipient_key", "kind", name="uq_notifications_delivery"),
        sa.UniqueConstraint("provider_receipt"),
    )
    op.create_index(op.f("ix_notifications_user_id"), "notifications", ["user_id"], unique=False)
    op.create_table(
        "sessions",
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("user_id", sa.BigInteger(), nullable=False),
        sa.Column("device", sa.Text(), nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("token_hash"),
    )
    op.create_index(op.f("ix_sessions_expires_at"), "sessions", ["expires_at"], unique=False)
    op.create_index(op.f("ix_sessions_user_id"), "sessions", ["user_id"], unique=False)
    op.create_table(
        "user_settings",
        sa.Column("user_id", sa.BigInteger(), nullable=False),
        sa.Column("outbid", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("ending_soon", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("lost", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("unsold", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("payment_received", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("user_id"),
    )
    op.create_table(
        "auctions",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=False), nullable=False),
        sa.Column("listing_id", sa.BigInteger(), nullable=False),
        sa.Column("status", sa.String(length=12), nullable=False),
        sa.Column("starts_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ends_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("effective_end_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("closed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("current_price_cents", sa.BigInteger(), nullable=False),
        sa.Column("leading_bid_id", sa.BigInteger(), nullable=True),
        sa.Column("seller_pseudonym", sa.String(length=32), nullable=False),
        sa.Column("bid_count", sa.BigInteger(), server_default=sa.text("0"), nullable=False),
        sa.Column("revision", sa.BigInteger(), server_default=sa.text("1"), nullable=False),
        sa.Column("log_sequence", sa.BigInteger(), server_default=sa.text("-1"), nullable=False),
        sa.Column(
            "log_fingerprint",
            sa.String(length=64),
            server_default="0000000000000000000000000000000000000000000000000000000000000000",
            nullable=False,
        ),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.CheckConstraint(
            "status IN ('scheduled', 'live', 'sold', 'unsold', 'cancelled')",
            name="ck_auctions_status",
        ),
        sa.CheckConstraint(
            "current_price_cents BETWEEN 100 AND 99999999999 AND bid_count >= 0 AND revision > 0",
            name="ck_auctions_counters",
        ),
        sa.CheckConstraint(
            "starts_at < ends_at AND ends_at <= effective_end_at", name="ck_auctions_schedule"
        ),
        sa.ForeignKeyConstraint(
            ["listing_id"],
            ["listings.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("listing_id"),
    )
    op.create_table(
        "listing_photos",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=False), nullable=False),
        sa.Column("listing_id", sa.BigInteger(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("original_key", sa.Text(), nullable=False),
        sa.Column("public_key", sa.Text(), nullable=True),
        sa.Column("content_type", sa.String(length=24), nullable=False),
        sa.Column("bytes", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(length=12), server_default="pending", nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.CheckConstraint(
            "content_type IN ('image/jpeg', 'image/png', 'image/heic') AND bytes BETWEEN 1 AND 10000000",
            name="ck_listing_photos_content",
        ),
        sa.CheckConstraint(
            "status IN ('pending', 'ready', 'rejected')", name="ck_listing_photos_status"
        ),
        sa.CheckConstraint("position BETWEEN 1 AND 8", name="ck_listing_photos_position"),
        sa.ForeignKeyConstraint(["listing_id"], ["listings.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("listing_id", "position", name="uq_listing_photos_position"),
        sa.UniqueConstraint("original_key"),
    )
    op.create_table(
        "auction_bidders",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=False), nullable=False),
        sa.Column("auction_id", sa.BigInteger(), nullable=False),
        sa.Column("user_id", sa.BigInteger(), nullable=True),
        sa.Column("bidder_number", sa.BigInteger(), nullable=False),
        sa.CheckConstraint("bidder_number > 0", name="ck_auction_bidders_number"),
        sa.ForeignKeyConstraint(
            ["auction_id"],
            ["auctions.id"],
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("auction_id", "bidder_number", name="uq_auction_bidders_number"),
        sa.UniqueConstraint("auction_id", "id", name="uq_auction_bidders_auction_id"),
        sa.UniqueConstraint("auction_id", "user_id", name="uq_auction_bidders_user"),
    )
    op.create_index(op.f("ix_auction_bidders_user_id"), "auction_bidders", ["user_id"], unique=False)
    op.create_table(
        "auth_tokens",
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("user_id", sa.BigInteger(), nullable=False),
        sa.Column("kind", sa.String(length=24), nullable=False),
        sa.Column("auction_id", sa.BigInteger(), nullable=True),
        sa.Column("session_hash", sa.String(length=64), nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.CheckConstraint(
            "(kind IN ('confirm_email', 'reset_password') AND auction_id IS NULL AND session_hash IS NULL) OR (kind = 'socket_ticket' AND auction_id IS NOT NULL AND session_hash IS NOT NULL)",
            name="ck_auth_tokens_scope",
        ),
        sa.ForeignKeyConstraint(["auction_id"], ["auctions.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["session_hash"], ["sessions.token_hash"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("token_hash"),
    )
    op.create_index(op.f("ix_auth_tokens_expires_at"), "auth_tokens", ["expires_at"], unique=False)
    op.create_index(op.f("ix_auth_tokens_user_id"), "auth_tokens", ["user_id"], unique=False)
    op.create_table(
        "log_entries",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=False), nullable=False),
        sa.Column("auction_id", sa.BigInteger(), nullable=False),
        sa.Column("sequence", sa.BigInteger(), nullable=False),
        sa.Column("kind", sa.String(length=20), nullable=False),
        sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("canonical_at", sa.String(length=40), nullable=False),
        sa.Column("payload", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("previous_fingerprint", sa.String(length=64), nullable=False),
        sa.Column("fingerprint", sa.String(length=64), nullable=False),
        sa.CheckConstraint(
            "canonical_at::timestamptz = occurred_at AND jsonb_typeof(payload) = 'object'",
            name="ck_log_entries_payload",
        ),
        sa.CheckConstraint(
            "fingerprint ~ '^[0-9a-f]{64}$' AND previous_fingerprint ~ '^[0-9a-f]{64}$'",
            name="ck_log_entries_fingerprint",
        ),
        sa.CheckConstraint(
            "kind IN ('opened', 'bid_accepted', 'extended', 'closed', 'cancelled', 'revealed', 'listing_updated')",
            name="ck_log_entries_kind",
        ),
        sa.CheckConstraint("sequence >= 0", name="ck_log_entries_sequence"),
        sa.ForeignKeyConstraint(
            ["auction_id"],
            ["auctions.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("auction_id", "fingerprint", name="uq_log_entries_fingerprint"),
        sa.UniqueConstraint("auction_id", "sequence", "fingerprint", name="uq_log_entries_evidence"),
        sa.UniqueConstraint("auction_id", "sequence", name="uq_log_entries_sequence"),
    )
    op.create_table(
        "orders",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=False), nullable=False),
        sa.Column("auction_id", sa.BigInteger(), nullable=False),
        sa.Column("buyer_id", sa.BigInteger(), nullable=True),
        sa.Column("seller_id", sa.BigInteger(), nullable=True),
        sa.Column("final_price_cents", sa.BigInteger(), nullable=False),
        sa.Column("fee_cents", sa.BigInteger(), nullable=False),
        sa.Column("seller_amount_cents", sa.BigInteger(), nullable=False),
        sa.Column("status", sa.String(length=20), server_default="awaiting_payment", nullable=False),
        sa.Column("closed_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("deadline_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("paid_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("provider_payment_id", sa.String(length=255), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.CheckConstraint(
            "deadline_at = closed_at + interval '48 hours'", name="ck_orders_deadline"
        ),
        sa.CheckConstraint(
            "status IN ('awaiting_payment', 'paid', 'unpaid') AND (status = 'paid') = (paid_at IS NOT NULL) AND (paid_at IS NULL OR paid_at <= deadline_at)",
            name="ck_orders_status",
        ),
        sa.CheckConstraint(
            "buyer_id IS DISTINCT FROM seller_id OR buyer_id IS NULL", name="ck_orders_parties"
        ),
        sa.CheckConstraint(
            "final_price_cents BETWEEN 100 AND 99999999999 AND fee_cents = (final_price_cents * 5 + 50) / 100 AND seller_amount_cents = final_price_cents - fee_cents",
            name="ck_orders_amounts",
        ),
        sa.ForeignKeyConstraint(
            ["auction_id"],
            ["auctions.id"],
        ),
        sa.ForeignKeyConstraint(["buyer_id"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["seller_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("auction_id"),
        sa.UniqueConstraint("provider_payment_id"),
    )
    op.create_index(op.f("ix_orders_buyer_id"), "orders", ["buyer_id"], unique=False)
    op.create_index(op.f("ix_orders_seller_id"), "orders", ["seller_id"], unique=False)
    op.create_table(
        "watches",
        sa.Column("user_id", sa.BigInteger(), nullable=False),
        sa.Column("auction_id", sa.BigInteger(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.ForeignKeyConstraint(
            ["auction_id"],
            ["auctions.id"],
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("user_id", "auction_id"),
    )
    op.create_index(op.f("ix_watches_auction_id"), "watches", ["auction_id"], unique=False)
    op.create_table(
        "bids",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=False), nullable=False),
        sa.Column("auction_id", sa.BigInteger(), nullable=False),
        sa.Column("bidder_id", sa.BigInteger(), nullable=False),
        sa.Column("submission_id", sa.UUID(), nullable=False),
        sa.Column("sequence", sa.BigInteger(), nullable=False),
        sa.Column("maximum_cents", sa.BigInteger(), nullable=False),
        sa.Column("reviewed_revision", sa.BigInteger(), nullable=False),
        sa.Column("reviewed_minimum_cents", sa.BigInteger(), nullable=False),
        sa.Column("accepted_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("entry_fingerprint", sa.String(length=64), nullable=False),
        sa.Column(
            "receipt_code",
            sa.String(length=33),
            sa.Computed("sequence::text || '-' || left(entry_fingerprint, 12)", persisted=True),
            nullable=False,
        ),
        sa.Column("accepted_outcome", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.CheckConstraint(
            "sequence > 0 AND maximum_cents BETWEEN 1 AND 99999999999 AND reviewed_minimum_cents BETWEEN 1 AND maximum_cents AND reviewed_revision > 0",
            name="ck_bids_terms",
        ),
        sa.ForeignKeyConstraint(
            ["auction_id", "bidder_id"],
            ["auction_bidders.auction_id", "auction_bidders.id"],
            name="fk_bids_auction_bidder",
        ),
        sa.ForeignKeyConstraint(
            ["auction_id", "sequence", "entry_fingerprint"],
            ["log_entries.auction_id", "log_entries.sequence", "log_entries.fingerprint"],
            name="fk_bids_log_entry",
            initially="DEFERRED",
            deferrable=True,
        ),
        sa.ForeignKeyConstraint(
            ["auction_id"],
            ["auctions.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("auction_id", "bidder_id", "submission_id", name="uq_bids_submission"),
        sa.UniqueConstraint("auction_id", "id", name="uq_bids_auction_id"),
        sa.UniqueConstraint("auction_id", "sequence", name="uq_bids_sequence"),
        sa.UniqueConstraint("receipt_code"),
    )
    op.create_index(op.f("ix_bids_bidder_id"), "bids", ["bidder_id"], unique=False)
    op.create_table(
        "payment_events",
        sa.Column("provider_event_id", sa.String(length=255), nullable=False),
        sa.Column("order_id", sa.BigInteger(), nullable=True),
        sa.Column("kind", sa.String(length=100), nullable=False),
        sa.Column("payload", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("processed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.ForeignKeyConstraint(
            ["order_id"],
            ["orders.id"],
        ),
        sa.PrimaryKeyConstraint("provider_event_id"),
    )
    op.create_index(op.f("ix_payment_events_order_id"), "payment_events", ["order_id"], unique=False)
    op.create_table(
        "payment_sessions",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=False), nullable=False),
        sa.Column("order_id", sa.BigInteger(), nullable=False),
        sa.Column("reservation_id", sa.UUID(), nullable=False),
        sa.Column("provider_session_id", sa.String(length=255), nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("status", sa.String(length=16), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.CheckConstraint(
            "status IN ('reserved', 'open', 'complete', 'expired', 'failed')",
            name="ck_payment_sessions_status",
        ),
        sa.ForeignKeyConstraint(
            ["order_id"],
            ["orders.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("provider_session_id"),
        sa.UniqueConstraint("reservation_id"),
    )
    op.create_index(
        op.f("ix_payment_sessions_order_id"), "payment_sessions", ["order_id"], unique=False
    )
    op.create_index(
        "ux_payment_sessions_active_order",
        "payment_sessions",
        ["order_id"],
        unique=True,
        postgresql_where=sa.text("status IN ('reserved', 'open')"),
    )
    op.create_table(
        "published_fingerprints",
        sa.Column("auction_id", sa.BigInteger(), nullable=False),
        sa.Column("fingerprint", sa.String(length=64), nullable=False),
        sa.Column("path", sa.Text(), nullable=False),
        sa.Column("commit_sha", sa.String(length=64), nullable=True),
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("status", sa.String(length=12), server_default="pending", nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.CheckConstraint(
            "status IN ('pending', 'published', 'mismatch') AND (status <> 'published' OR (commit_sha IS NOT NULL AND published_at IS NOT NULL))",
            name="ck_published_fingerprints_status",
        ),
        sa.ForeignKeyConstraint(
            ["auction_id", "fingerprint"],
            ["log_entries.auction_id", "log_entries.fingerprint"],
            name="fk_published_fingerprints_entry",
        ),
        sa.ForeignKeyConstraint(
            ["auction_id"],
            ["auctions.id"],
        ),
        sa.PrimaryKeyConstraint("auction_id"),
        sa.UniqueConstraint("path"),
    )
    op.create_table(
        "ratings",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=False), nullable=False),
        sa.Column("order_id", sa.BigInteger(), nullable=False),
        sa.Column("rater_role", sa.String(length=6), nullable=False),
        sa.Column("rater_id", sa.BigInteger(), nullable=True),
        sa.Column("rated_user_id", sa.BigInteger(), nullable=True),
        sa.Column("stars", sa.Integer(), nullable=False),
        sa.Column("comment", sa.String(length=500), nullable=True),
        sa.Column("removed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("removed_by", sa.BigInteger(), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.CheckConstraint(
            "rater_role IN ('buyer', 'seller') AND stars BETWEEN 1 AND 5", name="ck_ratings_values"
        ),
        sa.CheckConstraint("rater_id <> rated_user_id", name="ck_ratings_distinct_accounts"),
        sa.ForeignKeyConstraint(
            ["order_id"],
            ["orders.id"],
        ),
        sa.ForeignKeyConstraint(["rated_user_id"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["rater_id"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["removed_by"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("order_id", "rater_id", name="uq_ratings_order_rater"),
        sa.UniqueConstraint("order_id", "rater_role", name="uq_ratings_order_role"),
    )
    op.create_index(op.f("ix_ratings_rated_user_id"), "ratings", ["rated_user_id"], unique=False)
    op.create_table(
        "bid_seals",
        sa.Column("bid_id", sa.BigInteger(), nullable=False),
        sa.Column("commitment", sa.String(length=64), nullable=False),
        sa.Column("encrypted_salt", sa.LargeBinary(), nullable=False),
        sa.Column("revealed_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("commitment ~ '^[0-9a-f]{64}$'", name="ck_bid_seals_commitment"),
        sa.ForeignKeyConstraint(
            ["bid_id"],
            ["bids.id"],
        ),
        sa.PrimaryKeyConstraint("bid_id"),
    )

    op.create_foreign_key(
        "fk_auctions_leading_bid", "auctions", "bids", ["id", "leading_bid_id"], ["auction_id", "id"]
    )
    op.execute("""
        CREATE FUNCTION append_log_entry() RETURNS trigger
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
    op.execute("""
        CREATE TRIGGER append_log_entry
        AFTER INSERT ON log_entries FOR EACH ROW EXECUTE FUNCTION append_log_entry()
    """)
    op.execute("""
        CREATE FUNCTION reject_history_change() RETURNS trigger
        LANGUAGE plpgsql AS $$
        BEGIN
            RAISE EXCEPTION 'Auction logs and admin audit records are append-only'
                USING ERRCODE = '23000';
        END;
        $$
    """)
    op.execute("""
        CREATE TRIGGER protect_log_entries
        BEFORE UPDATE OR DELETE OR TRUNCATE ON log_entries
        FOR EACH STATEMENT EXECUTE FUNCTION reject_history_change()
    """)
    op.execute("""
        CREATE TRIGGER protect_admin_actions
        BEFORE UPDATE OR DELETE OR TRUNCATE ON admin_actions
        FOR EACH STATEMENT EXECUTE FUNCTION reject_history_change()
    """)
    op.execute("REVOKE UPDATE, DELETE, TRUNCATE ON log_entries, admin_actions FROM PUBLIC")


def downgrade() -> None:
    tables = (
        "bid_seals",
        "ratings",
        "published_fingerprints",
        "payment_sessions",
        "payment_events",
        "bids",
        "watches",
        "orders",
        "log_entries",
        "auth_tokens",
        "auction_bidders",
        "listing_photos",
        "auctions",
        "user_settings",
        "sessions",
        "notifications",
        "listings",
        "invites",
        "users",
        "rate_limits",
        "admin_actions",
    )
    # Keep the emptiness check and the drops in the same locked transaction.
    op.execute(f"LOCK TABLE {', '.join(tables)} IN ACCESS EXCLUSIVE MODE")
    records = " UNION ALL ".join(f"SELECT 1 FROM {table}" for table in tables)  # noqa: S608
    op.execute(f"""
        DO $$
        BEGIN
            IF EXISTS ({records}) THEN
                RAISE EXCEPTION 'Cannot downgrade a populated marketplace schema'
                    USING ERRCODE = '55000';
            END IF;
        END;
        $$
    """)

    op.drop_constraint("fk_auctions_leading_bid", "auctions", type_="foreignkey")
    for table in tables:
        op.drop_table(table)
    op.execute("DROP FUNCTION append_log_entry()")
    op.execute("DROP FUNCTION reject_history_change()")

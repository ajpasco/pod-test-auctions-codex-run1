"""PostgreSQL tables shared by the feature packages."""

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Column,
    Computed,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Identity,
    Index,
    Integer,
    LargeBinary,
    MetaData,
    String,
    Table,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, TSVECTOR, UUID

from app.db.models import Base

metadata: MetaData = Base.metadata
utc_timestamp = DateTime(timezone=True)
zero_fingerprint = "0" * 64
catalog_categories = "category IN ('Cars', 'Watches', 'Furniture', 'Cameras', 'Audio', 'Other')"


def identity() -> Column[int]:
    return Column("id", BigInteger, Identity(), primary_key=True)


def created_at() -> Column[object]:
    return Column("created_at", utc_timestamp, nullable=False, server_default=text("now()"))


users = Table(
    "users",
    metadata,
    identity(),
    Column("email", String(254), nullable=False),
    Column("display_name", String(30), nullable=False),
    Column("password_hash", Text, nullable=False),
    Column("email_confirmed_at", utc_timestamp),
    Column("is_admin", Boolean, nullable=False, server_default=text("false")),
    Column("suspended_at", utc_timestamp),
    created_at(),
    CheckConstraint("char_length(display_name) >= 2", name="ck_users_display_name_length"),
)
Index("ux_users_email", text("lower(email)"), unique=True, _table=users)
Index("ux_users_display_name", text("lower(display_name)"), unique=True, _table=users)

invites = Table(
    "invites",
    metadata,
    identity(),
    Column("email", String(254), nullable=False),
    Column("issuer_id", ForeignKey("users.id", ondelete="SET NULL")),
    Column("token_hash", String(64), nullable=False, unique=True),
    Column("expires_at", utc_timestamp, nullable=False),
    Column("used_at", utc_timestamp),
    created_at(),
)

sessions = Table(
    "sessions",
    metadata,
    Column("token_hash", String(64), primary_key=True),
    Column("user_id", ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True),
    Column("device", Text),
    Column("expires_at", utc_timestamp, nullable=False, index=True),
    created_at(),
)

auth_tokens = Table(
    "auth_tokens",
    metadata,
    Column("token_hash", String(64), primary_key=True),
    Column("user_id", ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True),
    Column("kind", String(24), nullable=False),
    Column("auction_id", ForeignKey("auctions.id", ondelete="CASCADE")),
    Column("session_hash", ForeignKey("sessions.token_hash", ondelete="CASCADE")),
    Column("expires_at", utc_timestamp, nullable=False, index=True),
    Column("used_at", utc_timestamp),
    created_at(),
    CheckConstraint(
        "(kind IN ('confirm_email', 'reset_password') AND auction_id IS NULL "
        "AND session_hash IS NULL) OR "
        "(kind = 'socket_ticket' AND auction_id IS NOT NULL AND session_hash IS NOT NULL)",
        name="ck_auth_tokens_scope",
    ),
)

password_reset_requests = Table(
    "password_reset_requests",
    metadata,
    identity(),
    Column("sealed_destination", Text, nullable=False),
    created_at(),
    Column("retry_at", utc_timestamp),
)

rate_limits = Table(
    "rate_limits",
    metadata,
    Column("kind", String(24), primary_key=True),
    Column("key", String(128), primary_key=True),
    Column("window_start", utc_timestamp, primary_key=True, index=True),
    Column("count", Integer, nullable=False),
    Column("blocked_until", utc_timestamp),
    CheckConstraint("count > 0", name="ck_rate_limits_count"),
)

user_settings = Table(
    "user_settings",
    metadata,
    Column("user_id", ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
    Column("outbid", Boolean, nullable=False, server_default=text("true")),
    Column("ending_soon", Boolean, nullable=False, server_default=text("true")),
    Column("lost", Boolean, nullable=False, server_default=text("true")),
    Column("unsold", Boolean, nullable=False, server_default=text("true")),
    Column("payment_received", Boolean, nullable=False, server_default=text("true")),
)

listings = Table(
    "listings",
    metadata,
    identity(),
    Column("seller_id", ForeignKey("users.id", ondelete="SET NULL"), index=True),
    Column("title", String(80), nullable=False),
    Column("description", String(2000), nullable=False),
    Column("category", String(16), nullable=False),
    Column("location", Text),
    Column("starting_price_cents", BigInteger, nullable=False),
    Column("duration_days", Integer, nullable=False),
    Column("scheduled_start_at", utc_timestamp),
    Column("revision", BigInteger, nullable=False, server_default=text("1")),
    Column("removed_at", utc_timestamp),
    created_at(),
    Column(
        "search_vector",
        TSVECTOR,
        Computed(
            "to_tsvector('simple', title || ' ' || description || ' ' || category "
            "|| ' ' || coalesce(location, '') || ' ' || id::text)",
            persisted=True,
        ),
    ),
    CheckConstraint(catalog_categories, name="ck_listings_category"),
    CheckConstraint("duration_days IN (1, 3, 5, 7)", name="ck_listings_duration"),
    CheckConstraint(
        "starting_price_cents BETWEEN 100 AND 1000000", name="ck_listings_starting_price"
    ),
    CheckConstraint(
        "title <> '' AND description <> '' AND revision > 0", name="ck_listings_content"
    ),
)

listing_photos = Table(
    "listing_photos",
    metadata,
    identity(),
    Column("listing_id", ForeignKey("listings.id", ondelete="CASCADE"), nullable=False),
    Column("position", Integer, nullable=False),
    Column("original_key", Text, nullable=False, unique=True),
    Column("public_key", Text),
    Column("content_type", String(24), nullable=False),
    Column("bytes", Integer, nullable=False),
    Column("status", String(12), nullable=False, server_default="pending"),
    created_at(),
    CheckConstraint("position BETWEEN 1 AND 8", name="ck_listing_photos_position"),
    CheckConstraint(
        "content_type IN ('image/jpeg', 'image/png', 'image/heic') AND bytes BETWEEN 1 AND 10000000",
        name="ck_listing_photos_content",
    ),
    CheckConstraint("status IN ('pending', 'ready', 'rejected')", name="ck_listing_photos_status"),
    UniqueConstraint("listing_id", "position", name="uq_listing_photos_position"),
)

listing_publications = Table(
    "listing_publications",
    metadata,
    Column("draft_version", UUID, primary_key=True),
    Column("listing_id", ForeignKey("listings.id"), nullable=False, unique=True),
    Column("title", String(80), nullable=False),
    Column("status", String(12), nullable=False),
    CheckConstraint("status IN ('scheduled', 'live')", name="ck_listing_publications_status"),
)

published_listing_photos = Table(
    "published_listing_photos",
    metadata,
    Column("id", UUID, primary_key=True),
    Column(
        "listing_photo_id",
        ForeignKey("listing_photos.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    ),
    Column("preview", LargeBinary),
    Column("storage_key", Text),
    CheckConstraint(
        "(preview IS NOT NULL) <> (storage_key IS NOT NULL)",
        name="ck_published_listing_photos_variant",
    ),
)

seller_drafts = Table(
    "seller_drafts",
    metadata,
    Column("seller_id", ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
    Column("title", String(80), nullable=False),
    Column("description", String(2000), nullable=False),
    Column("category", String(16), nullable=False),
    Column("starting_price_cents", BigInteger, nullable=False),
    Column("duration_days", Integer, nullable=False),
    Column("starts_at", utc_timestamp),
    Column("photo_ids", ARRAY(UUID), nullable=False),
    Column("version", UUID, nullable=False, server_default=func.gen_random_uuid()),
    Column("preview_version", UUID),
)

seller_draft_photos = Table(
    "seller_draft_photos",
    metadata,
    Column("id", UUID, primary_key=True),
    Column("seller_id", ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True),
    Column("content_type", String(24), nullable=False),
    Column("original", LargeBinary),
    Column("original_key", Text),
    Column("upload_size", Integer),
    Column("preview", LargeBinary),
    Column("thumbnail", LargeBinary),
    Column("storage_key", Text),
    Column("status", String(12), nullable=False, server_default="pending"),
    Column("created_at", utc_timestamp, nullable=False, server_default=func.clock_timestamp()),
    CheckConstraint(
        "status IN ('uploading', 'pending', 'ready', 'rejected')",
        name="ck_seller_draft_photo_status",
    ),
)


auctions = Table(
    "auctions",
    metadata,
    identity(),
    Column("listing_id", ForeignKey("listings.id"), nullable=False, unique=True),
    Column("status", String(12), nullable=False),
    Column("starts_at", utc_timestamp, nullable=False),
    Column("ends_at", utc_timestamp, nullable=False),
    Column("effective_end_at", utc_timestamp, nullable=False),
    Column("closed_at", utc_timestamp),
    Column("current_price_cents", BigInteger, nullable=False),
    Column("leading_bid_id", BigInteger),
    Column("seller_pseudonym", String(32), nullable=False),
    Column("bid_count", BigInteger, nullable=False, server_default=text("0")),
    Column("revision", BigInteger, nullable=False, server_default=text("1")),
    Column("log_sequence", BigInteger, nullable=False, server_default=text("-1")),
    Column("log_fingerprint", String(64), nullable=False, server_default=zero_fingerprint),
    created_at(),
    CheckConstraint(
        "status IN ('scheduled', 'live', 'sold', 'unsold', 'cancelled')", name="ck_auctions_status"
    ),
    CheckConstraint(
        "starts_at < ends_at AND ends_at <= effective_end_at", name="ck_auctions_schedule"
    ),
    CheckConstraint(
        "current_price_cents BETWEEN 100 AND 99999999999 AND bid_count >= 0 AND revision > 0",
        name="ck_auctions_counters",
    ),
    ForeignKeyConstraint(
        ["id", "leading_bid_id"],
        ["bids.auction_id", "bids.id"],
        name="fk_auctions_leading_bid",
        use_alter=True,
    ),
)

auction_bidders = Table(
    "auction_bidders",
    metadata,
    identity(),
    Column("auction_id", ForeignKey("auctions.id"), nullable=False),
    Column("user_id", ForeignKey("users.id", ondelete="SET NULL"), index=True),
    Column("bidder_number", BigInteger, nullable=False),
    UniqueConstraint("auction_id", "bidder_number", name="uq_auction_bidders_number"),
    UniqueConstraint("auction_id", "user_id", name="uq_auction_bidders_user"),
    UniqueConstraint("auction_id", "id", name="uq_auction_bidders_auction_id"),
    CheckConstraint("bidder_number > 0", name="ck_auction_bidders_number"),
)

log_entries = Table(
    "log_entries",
    metadata,
    identity(),
    Column("auction_id", ForeignKey("auctions.id"), nullable=False),
    Column("sequence", BigInteger, nullable=False),
    Column("kind", String(20), nullable=False),
    Column("occurred_at", utc_timestamp, nullable=False),
    # Preserve the timestamp spelling used as input to the evidence fingerprint.
    Column("canonical_at", String(40), nullable=False),
    Column("payload", JSONB, nullable=False),
    Column("previous_fingerprint", String(64), nullable=False),
    Column("fingerprint", String(64), nullable=False),
    UniqueConstraint("auction_id", "sequence", name="uq_log_entries_sequence"),
    UniqueConstraint("auction_id", "sequence", "fingerprint", name="uq_log_entries_evidence"),
    UniqueConstraint("auction_id", "fingerprint", name="uq_log_entries_fingerprint"),
    CheckConstraint("sequence >= 0", name="ck_log_entries_sequence"),
    CheckConstraint(
        "kind IN ('opened', 'bid_accepted', 'extended', 'closed', 'cancelled', 'revealed', 'listing_updated')",
        name="ck_log_entries_kind",
    ),
    CheckConstraint(
        "canonical_at::timestamptz = occurred_at AND jsonb_typeof(payload) = 'object'",
        name="ck_log_entries_payload",
    ),
    CheckConstraint(
        "fingerprint ~ '^[0-9a-f]{64}$' AND previous_fingerprint ~ '^[0-9a-f]{64}$'",
        name="ck_log_entries_fingerprint",
    ),
)

bids = Table(
    "bids",
    metadata,
    identity(),
    Column("auction_id", ForeignKey("auctions.id"), nullable=False),
    Column("bidder_id", BigInteger, nullable=False, index=True),
    Column("submission_id", UUID(as_uuid=True), nullable=False),
    Column("sequence", BigInteger, nullable=False),
    Column("maximum_cents", BigInteger, nullable=False),
    Column("reviewed_revision", BigInteger, nullable=False),
    Column("reviewed_minimum_cents", BigInteger, nullable=False),
    Column("accepted_at", utc_timestamp, nullable=False),
    Column("entry_fingerprint", String(64), nullable=False),
    Column(
        "receipt_code",
        String(33),
        Computed("sequence::text || '-' || left(entry_fingerprint, 12)", persisted=True),
        nullable=False,
        unique=True,
    ),
    Column("accepted_outcome", JSONB, nullable=False),
    ForeignKeyConstraint(
        ["auction_id", "bidder_id"],
        ["auction_bidders.auction_id", "auction_bidders.id"],
        name="fk_bids_auction_bidder",
    ),
    ForeignKeyConstraint(
        ["auction_id", "sequence", "entry_fingerprint"],
        ["log_entries.auction_id", "log_entries.sequence", "log_entries.fingerprint"],
        name="fk_bids_log_entry",
        deferrable=True,
        initially="DEFERRED",
    ),
    UniqueConstraint("auction_id", "bidder_id", "submission_id", name="uq_bids_submission"),
    UniqueConstraint("auction_id", "sequence", name="uq_bids_sequence"),
    UniqueConstraint("auction_id", "id", name="uq_bids_auction_id"),
    CheckConstraint(
        "sequence > 0 AND maximum_cents BETWEEN 1 AND 99999999999 "
        "AND reviewed_minimum_cents BETWEEN 1 AND maximum_cents AND reviewed_revision > 0",
        name="ck_bids_terms",
    ),
)

bid_seals = Table(
    "bid_seals",
    metadata,
    Column("bid_id", ForeignKey("bids.id"), primary_key=True),
    Column("commitment", String(64), nullable=False),
    Column("encrypted_salt", LargeBinary, nullable=False),
    Column("revealed_at", utc_timestamp),
    CheckConstraint("commitment ~ '^[0-9a-f]{64}$'", name="ck_bid_seals_commitment"),
)

watches = Table(
    "watches",
    metadata,
    Column("user_id", ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
    Column("auction_id", ForeignKey("auctions.id"), primary_key=True, index=True),
    created_at(),
)

watch_operations = Table(
    "watch_operations",
    metadata,
    Column("user_id", ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
    Column("operation_id", UUID(as_uuid=True), primary_key=True),
    Column("auction_id", BigInteger, nullable=False),
    Column("watching", Boolean, nullable=False),
)

notifications = Table(
    "notifications",
    metadata,
    identity(),
    Column("event_id", String(128), nullable=False),
    Column("recipient_key", String(128), nullable=False),
    Column("user_id", ForeignKey("users.id", ondelete="SET NULL"), index=True),
    Column("kind", String(32), nullable=False),
    Column("subject", Text, nullable=False),
    Column("payload", JSONB),
    Column("delivery_id", UUID(as_uuid=True), unique=True),
    Column("provider_receipt", String(128), unique=True),
    Column("attempts", Integer, nullable=False, server_default=text("0")),
    Column("claimed_at", utc_timestamp),
    Column("lease_expires_at", utc_timestamp),
    Column("submitted_at", utc_timestamp),
    Column("sent_at", utc_timestamp),
    Column("status", String(20), nullable=False, server_default="pending"),
    created_at(),
    UniqueConstraint("event_id", "recipient_key", "kind", name="uq_notifications_delivery"),
    CheckConstraint(
        "status IN ('pending', 'claimed', 'reconcile', 'sent', 'cancelled') AND attempts >= 0",
        name="ck_notifications_status",
    ),
)

orders = Table(
    "orders",
    metadata,
    identity(),
    Column("auction_id", ForeignKey("auctions.id"), nullable=False, unique=True),
    Column("buyer_id", ForeignKey("users.id", ondelete="SET NULL"), index=True),
    Column("seller_id", ForeignKey("users.id", ondelete="SET NULL"), index=True),
    Column("final_price_cents", BigInteger, nullable=False),
    Column("fee_cents", BigInteger, nullable=False),
    Column("seller_amount_cents", BigInteger, nullable=False),
    Column("status", String(20), nullable=False, server_default="awaiting_payment"),
    Column("closed_at", utc_timestamp, nullable=False),
    Column("deadline_at", utc_timestamp, nullable=False),
    Column("paid_at", utc_timestamp),
    Column("provider_payment_id", String(255), unique=True),
    created_at(),
    CheckConstraint(
        "buyer_id IS DISTINCT FROM seller_id OR buyer_id IS NULL", name="ck_orders_parties"
    ),
    CheckConstraint(
        "status IN ('awaiting_payment', 'paid', 'unpaid') "
        "AND (status = 'paid') = (paid_at IS NOT NULL) "
        "AND (paid_at IS NULL OR paid_at <= deadline_at)",
        name="ck_orders_status",
    ),
    CheckConstraint("deadline_at = closed_at + interval '48 hours'", name="ck_orders_deadline"),
    CheckConstraint(
        "final_price_cents BETWEEN 100 AND 99999999999 "
        "AND fee_cents = (final_price_cents * 5 + 50) / 100 "
        "AND seller_amount_cents = final_price_cents - fee_cents",
        name="ck_orders_amounts",
    ),
)

payment_sessions = Table(
    "payment_sessions",
    metadata,
    identity(),
    Column("order_id", ForeignKey("orders.id"), nullable=False, index=True),
    Column("reservation_id", UUID(as_uuid=True), nullable=False, unique=True),
    Column("provider_session_id", String(255), unique=True),
    Column("expires_at", utc_timestamp, nullable=False),
    Column("status", String(16), nullable=False),
    created_at(),
    CheckConstraint(
        "status IN ('reserved', 'open', 'complete', 'expired', 'failed')",
        name="ck_payment_sessions_status",
    ),
)
Index(
    "ux_payment_sessions_active_order",
    payment_sessions.c.order_id,
    unique=True,
    postgresql_where=text("status IN ('reserved', 'open')"),
)

payment_events = Table(
    "payment_events",
    metadata,
    Column("provider_event_id", String(255), primary_key=True),
    Column("order_id", ForeignKey("orders.id"), index=True),
    Column("kind", String(100), nullable=False),
    Column("payload", JSONB, nullable=False),
    Column("processed_at", utc_timestamp),
    created_at(),
)

ratings = Table(
    "ratings",
    metadata,
    identity(),
    Column("order_id", ForeignKey("orders.id"), nullable=False),
    Column("rater_role", String(6), nullable=False),
    Column("rater_id", ForeignKey("users.id", ondelete="SET NULL")),
    Column("rated_user_id", ForeignKey("users.id", ondelete="SET NULL"), index=True),
    Column("stars", Integer, nullable=False),
    Column("comment", String(500)),
    Column("removed_at", utc_timestamp),
    Column("removed_by", ForeignKey("users.id", ondelete="SET NULL")),
    created_at(),
    UniqueConstraint("order_id", "rater_role", name="uq_ratings_order_role"),
    UniqueConstraint("order_id", "rater_id", name="uq_ratings_order_rater"),
    CheckConstraint(
        "rater_role IN ('buyer', 'seller') AND stars BETWEEN 1 AND 5", name="ck_ratings_values"
    ),
    CheckConstraint("rater_id <> rated_user_id", name="ck_ratings_distinct_accounts"),
)

admin_actions = Table(
    "admin_actions",
    metadata,
    identity(),
    # Keep the historical actor ID without retaining the account's personal fields.
    Column("admin_id", BigInteger, nullable=False, index=True),
    Column("action", String(32), nullable=False),
    Column("target_kind", String(24), nullable=False),
    Column("target_id", BigInteger, nullable=False),
    Column("reason", String(500), nullable=False),
    Column("outcome", String(32), nullable=False),
    created_at(),
    CheckConstraint("reason <> ''", name="ck_admin_actions_reason"),
)

published_fingerprints = Table(
    "published_fingerprints",
    metadata,
    Column("auction_id", ForeignKey("auctions.id"), primary_key=True),
    Column("fingerprint", String(64), nullable=False),
    Column("path", Text, nullable=False, unique=True),
    Column("commit_sha", String(64)),
    Column("published_at", utc_timestamp),
    Column("status", String(12), nullable=False, server_default="pending"),
    created_at(),
    ForeignKeyConstraint(
        ["auction_id", "fingerprint"],
        ["log_entries.auction_id", "log_entries.fingerprint"],
        name="fk_published_fingerprints_entry",
    ),
    CheckConstraint(
        "status IN ('pending', 'published', 'mismatch') "
        "AND (status <> 'published' OR (commit_sha IS NOT NULL AND published_at IS NOT NULL))",
        name="ck_published_fingerprints_status",
    ),
)

# Reversible access paths are added after the initial, retained domain schema.
Index("ix_listings_search", listings.c.search_vector, postgresql_using="gin")
Index("ix_listings_category_id", listings.c.category, listings.c.id)
Index(
    "ix_auctions_live_deadline",
    auctions.c.effective_end_at,
    auctions.c.id,
    postgresql_where=text("status = 'live'"),
)
Index(
    "ix_auctions_scheduled_start",
    auctions.c.starts_at,
    auctions.c.id,
    postgresql_where=text("status = 'scheduled'"),
)
Index("ix_auctions_catalog_end", auctions.c.status, auctions.c.effective_end_at, auctions.c.id)
Index("ix_auctions_catalog_newest", auctions.c.status, auctions.c.created_at.desc(), auctions.c.id)
Index("ix_auctions_catalog_bids", auctions.c.status, auctions.c.bid_count.desc(), auctions.c.id)
Index("ix_auctions_catalog_price", auctions.c.status, auctions.c.current_price_cents, auctions.c.id)
Index("ix_notifications_recovery", notifications.c.status, notifications.c.lease_expires_at)
Index(
    "ix_orders_pending_deadline",
    orders.c.deadline_at,
    orders.c.id,
    postgresql_where=text("status = 'awaiting_payment'"),
)
Index(
    "ix_payment_sessions_open_expiry",
    payment_sessions.c.expires_at,
    postgresql_where=text("status = 'open'"),
)
Index("ix_worker_heartbeats_seen_at", Base.metadata.tables["worker_heartbeats"].c.seen_at)

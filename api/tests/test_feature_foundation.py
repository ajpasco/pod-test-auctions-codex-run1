import hashlib
import json
import subprocess
import sys
from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Connection, inspect, text
from sqlalchemy.exc import IntegrityError

from app.db.engine import make_sync_engine
from app.main import app
from app.settings import load_settings

ROOT = Path(__file__).resolve().parents[2]
DOMAIN_TABLES = (
    "users invites auth_tokens sessions rate_limits user_settings listings listing_photos "
    "auctions auction_bidders bids bid_seals log_entries watches notifications orders "
    "payment_events payment_sessions ratings admin_actions published_fingerprints worker_heartbeats"
).split()


@pytest.fixture
def db() -> Connection:
    engine = make_sync_engine(load_settings("api").database_connect_args)
    try:
        with engine.connect() as connection:
            yield connection
    finally:
        engine.dispose()


def test_feature_schema(db: Connection) -> None:
    schema = inspect(db)
    assert set(DOMAIN_TABLES) <= set(schema.get_table_names())
    assert schema.has_table("procrastinate_jobs", schema="lotline_queue")
    indexes = {index["name"] for table in DOMAIN_TABLES for index in schema.get_indexes(table)}
    assert {
        "ix_listings_search",
        "ix_auctions_live_deadline",
        "ix_orders_pending_deadline",
    } <= indexes


def test_feature_validation_uses_documented_problem_fields() -> None:
    paths = app.openapi()["paths"]
    with TestClient(app) as client:
        for method, route, url, payload, field in (
            ("post", "/auth/sign-in", "/auth/sign-in", {"password": "example password"}, "email"),
            ("get", "/listings", "/listings?page=0", None, "page"),
            ("get", "/auctions/{auction_id}", "/auctions/invalid", None, "auction_id"),
        ):
            response = client.request(method.upper(), url, json=payload)
            assert response.status_code == 422
            assert response.json() == {"code": "invalid_input", "field": field}
            validation = paths[route][method]["responses"]["422"]["content"]["application/json"]
            assert validation["schema"]["$ref"] == "#/components/schemas/Problem"

        malformed = client.post(
            "/auth/sign-in", content='{"email":', headers={"Content-Type": "application/json"}
        )
        assert malformed.status_code == 422
        assert malformed.json() == {"code": "invalid_input", "field": None}


def test_feature_operations_and_privacy() -> None:
    schema = app.openapi()
    for method, path, operation, model in (
        ("post", "/auth/sign-in", "signIn", "PrivateAccount"),
        ("patch", "/account/settings", "updateSettings", "PrivateSettings"),
        ("get", "/profiles/{user_id}", "getProfile", "PublicProfile"),
        ("get", "/listings", "browseListings", "PublicLotPage"),
        ("post", "/seller/listings", "createListing", "PrivateListing"),
        ("get", "/auctions/{auction_id}", "getAuction", "PublicAuction"),
        ("post", "/auctions/{auction_id}/bids", "submitBid", "PrivateBid"),
        ("get", "/account/watchlist", "getWatchlist", "PublicLotPage"),
        ("get", "/auctions/{auction_id}/log", "getAuctionLog", "PublicLog"),
        ("get", "/receipts/{receipt_code}", "getReceipt", "PublicReceipt"),
        ("get", "/orders/{order_id}", "getOrder", "PrivateOrder"),
        ("post", "/orders/{order_id}/checkout", "openCheckout", "PrivateCheckout"),
        ("post", "/orders/{order_id}/ratings", "createRating", "PublicRating"),
        ("get", "/admin/actions", "getAdminActions", "AdminAuditPage"),
    ):
        route = schema["paths"][path][method]
        assert route["operationId"] == operation
        result = route["responses"]["200"]["content"]["application/json"]["schema"]
        assert result["$ref"] == f"#/components/schemas/{model}"

    private_fields = {
        "user_id",
        "email",
        "account_id",
        "bidder_id",
        "password_hash",
        "maximum_cents",
        "token_hash",
        "salt",
        "buyer_id",
        "seller_id",
    }
    for name, model in schema["components"]["schemas"].items():
        if name.startswith("Public"):
            assert private_fields.isdisjoint(model.get("properties", {}))


def test_domain_migration_retains_records_and_evidence(db: Connection) -> None:
    def migrate(direction: str, revision: str) -> None:
        subprocess.run([sys.executable, "-m", "alembic", direction, revision], check=True)

    def snapshot() -> dict[str, list[str]]:
        records = {}
        for table in DOMAIN_TABLES:
            if table == "worker_heartbeats":
                continue
            records[table] = list(
                db.scalars(text(f"SELECT to_jsonb(row)::text AS record FROM {table} row ORDER BY 1"))  # noqa: S608 - fixed table names
            )
        db.commit()
        return records

    def verify_log() -> None:
        entries = db.execute(
            text(
                "SELECT auction_id, sequence, kind, occurred_at, payload, "
                "previous_fingerprint, fingerprint, canonical_at "
                "FROM log_entries ORDER BY auction_id, sequence"
            )
        ).mappings()
        previous = "0" * 64
        last_auction = None
        expected_sequence = 0
        for entry in entries:
            if entry["auction_id"] != last_auction:
                previous = "0" * 64
                expected_sequence = 0
                last_auction = entry["auction_id"]
            assert entry["sequence"] == expected_sequence
            assert entry["previous_fingerprint"] == previous
            canonical = {
                "at": entry["canonical_at"],
                "kind": entry["kind"],
                "lot": entry["auction_id"],
                "payload": entry["payload"],
                "sequence": entry["sequence"],
            }
            content = json.dumps(
                canonical, sort_keys=True, separators=(",", ":"), ensure_ascii=False
            )
            previous = hashlib.sha256((previous + content).encode()).hexdigest()
            assert entry["fingerprint"] == previous
            expected_sequence += 1
        assert last_auction is not None
        assert (
            db.scalar(
                text(
                    "SELECT count(*) FROM published_fingerprints p WHERE NOT EXISTS "
                    "(SELECT 1 FROM log_entries l WHERE l.auction_id = p.auction_id "
                    "AND l.fingerprint = p.fingerprint AND l.sequence = "
                    "(SELECT max(sequence) FROM log_entries WHERE auction_id = p.auction_id))"
                )
            )
            == 0
        )
        db.commit()

    migrate("downgrade", "0003")
    subprocess.run([ROOT / "bin" / "seed"], check=True)
    original = snapshot()
    assert all(original.values())
    verify_log()
    try:
        for direction, revision in (("upgrade", "head"), ("downgrade", "0003"), ("upgrade", "head")):
            migrate(direction, revision)
            assert snapshot() == original
            verify_log()
            for table in ("log_entries", "admin_actions"):
                for action in (
                    f"UPDATE {table} SET id = id",  # noqa: S608 - fixed table names
                    f"DELETE FROM {table}",  # noqa: S608 - fixed table names
                    f"TRUNCATE {table} CASCADE",
                ):
                    with pytest.raises(IntegrityError), db.begin():
                        db.execute(text(action))
        original_revision = db.scalar(text("SELECT version_num FROM alembic_version"))
        db.commit()
        refused = subprocess.run(
            [sys.executable, "-m", "alembic", "downgrade", "0002"],
            check=False,
            capture_output=True,
            text=True,
        )
        assert refused.returncode != 0
        assert "Cannot downgrade a populated marketplace schema" in refused.stderr
        assert db.scalar(text("SELECT version_num FROM alembic_version")) == original_revision
        assert snapshot() == original
        verify_log()
    finally:
        migrate("upgrade", "head")


@pytest.mark.parametrize(
    ("table", "key"),
    [
        ("log_entries", ("auction_id", "sequence")),
        ("auction_bidders", ("auction_id", "bidder_number")),
        ("auction_bidders", ("auction_id", "user_id")),
        ("bids", ("auction_id", "bidder_id", "submission_id")),
        ("bids", ("auction_id", "sequence")),
        ("bids", ("receipt_code",)),
        ("orders", ("auction_id",)),
        ("watches", ("user_id", "auction_id")),
        ("notifications", ("event_id", "recipient_key", "kind")),
        ("ratings", ("order_id", "rater_role")),
        ("published_fingerprints", ("auction_id",)),
        ("payment_events", ("provider_event_id",)),
        ("payment_sessions", ("provider_session_id",)),
    ],
)
def test_natural_keys_are_unique(db: Connection, table: str, key: tuple[str, ...]) -> None:
    schema = inspect(db)
    constraints = {tuple(item["column_names"]) for item in schema.get_unique_constraints(table)}
    constraints.add(tuple(schema.get_pk_constraint(table)["constrained_columns"]))
    constraints.update(
        tuple(item["column_names"]) for item in schema.get_indexes(table) if item["unique"]
    )
    assert key in constraints


def test_log_rejects_sequence_gaps_and_disconnected_entries(db: Connection) -> None:
    subprocess.run([ROOT / "bin" / "seed"], check=True)
    row = (
        db.execute(
            text(
                "SELECT auction_id, max(sequence) AS sequence FROM log_entries "
                "GROUP BY auction_id ORDER BY auction_id LIMIT 1"
            )
        )
        .mappings()
        .one()
    )
    db.commit()
    append = text(
        "INSERT INTO log_entries "
        "(auction_id, sequence, kind, occurred_at, canonical_at, payload, previous_fingerprint, fingerprint) "
        "VALUES (:auction_id, :sequence, 'extended', '2026-12-20T12:00:00Z', "
        "'2026-12-20T12:00:00Z', '{}', repeat('0', 64), repeat('f', 64))"
    )
    for offset in (1, 2):
        with pytest.raises(IntegrityError), db.begin():
            db.execute(
                append, {"auction_id": row["auction_id"], "sequence": row["sequence"] + offset}
            )


@pytest.fixture(params=["0003", "0004", "head"])
def retained_log_revision(request: pytest.FixtureRequest) -> Iterator[None]:
    if request.param == "head":
        yield
        return
    subprocess.run([sys.executable, "-m", "alembic", "downgrade", request.param], check=True)
    try:
        yield
    finally:
        subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"], check=True)


@pytest.mark.usefixtures("retained_log_revision")
@pytest.mark.parametrize("offset", [1, 2])
def test_log_append_uses_retained_history_when_cached_head_drifts(
    db: Connection, offset: int
) -> None:
    append = text(
        "INSERT INTO log_entries "
        "(auction_id, sequence, kind, occurred_at, canonical_at, payload, previous_fingerprint, fingerprint) "
        "VALUES (:auction_id, :sequence, 'extended', '2026-12-20T12:00:00Z', "
        "'2026-12-20T12:00:00Z', '{}', :previous, repeat('f', 64))"
    )
    with db.begin() as transaction:
        head = (
            db.execute(
                text(
                    "SELECT e.auction_id, e.sequence, e.fingerprint FROM log_entries e "
                    "JOIN auctions a ON a.id = e.auction_id WHERE a.status = 'live' "
                    "ORDER BY e.auction_id, e.sequence DESC LIMIT 1"
                )
            )
            .mappings()
            .one()
        )
        false_sequence = head["sequence"] + offset - 1
        false_fingerprint = "0" * 64 if offset == 1 else head["fingerprint"]
        db.execute(
            text(
                "UPDATE auctions SET log_sequence = :sequence, log_fingerprint = :fingerprint "
                "WHERE id = :auction_id"
            ),
            {
                "auction_id": head["auction_id"],
                "sequence": false_sequence,
                "fingerprint": false_fingerprint,
            },
        )
        with pytest.raises(IntegrityError), db.begin_nested():
            db.execute(
                append,
                {
                    "auction_id": head["auction_id"],
                    "sequence": false_sequence + 1,
                    "previous": false_fingerprint,
                },
            )

        db.execute(
            append,
            {
                "auction_id": head["auction_id"],
                "sequence": head["sequence"] + 1,
                "previous": head["fingerprint"],
            },
        )
        new_head = db.execute(
            text("SELECT log_sequence, log_fingerprint FROM auctions WHERE id = :auction_id"),
            {"auction_id": head["auction_id"]},
        ).one()
        assert new_head == (head["sequence"] + 1, "f" * 64)
        transaction.rollback()


def test_seeded_bidders_were_confirmed_at_acceptance(db: Connection) -> None:
    eligibility = db.scalars(
        text(
            "SELECT COALESCE(u.created_at <= u.email_confirmed_at "
            "AND u.email_confirmed_at <= b.accepted_at, false) "
            "FROM bids b JOIN auction_bidders ab ON ab.id = b.bidder_id "
            "LEFT JOIN users u ON u.id = ab.user_id"
        )
    ).all()
    assert eligibility and all(eligibility)


def test_seed_includes_a_checkout_ready_order(db: Connection) -> None:
    orders = db.execute(
        text(
            "SELECT o.status FROM orders o "
            "JOIN auctions a ON a.id = o.auction_id "
            "JOIN listings l ON l.id = a.listing_id AND l.seller_id = o.seller_id "
            "JOIN bids b ON b.id = a.leading_bid_id AND b.auction_id = a.id "
            "JOIN auction_bidders ab ON ab.id = b.bidder_id AND ab.user_id = o.buyer_id "
            "WHERE a.status = 'sold' AND a.closed_at = o.closed_at AND o.closed_at <= now() "
            "AND o.final_price_cents = a.current_price_cents AND (o.status = 'paid' OR "
            "(o.status = 'awaiting_payment' AND o.deadline_at > now() "
            "AND o.paid_at IS NULL AND o.provider_payment_id IS NULL "
            "AND NOT EXISTS (SELECT 1 FROM payment_sessions ps WHERE ps.order_id = o.id) "
            "AND NOT EXISTS (SELECT 1 FROM payment_events pe WHERE pe.order_id = o.id)))"
        )
    ).scalars()
    assert {"paid", "awaiting_payment"} <= set(orders)

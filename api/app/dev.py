import argparse
import json
from datetime import UTC, datetime

from sqlalchemy import text
from sqlalchemy.dialects.postgresql import insert

from app.baseline import fingerprint
from app.db.engine import make_sync_engine
from app.db.models import BaselineAccount, BaselineMessage, BaselineRecord
from app.sample_data import FEATURES, seed_features
from app.sample_data.proof import PROOF_COUNT, seed_proof_catalog
from app.settings import environment, load_settings


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=("seed", "sent-messages", "seed-proof"))
    scope = parser.add_mutually_exclusive_group()
    scope.add_argument("--feature", choices=FEATURES, help="Seed one feature and its prerequisites")
    scope.add_argument("--baseline-only", action="store_true", help="Seed only the worked example")
    args = parser.parse_args()
    if (args.feature or args.baseline_only) and args.action != "seed":
        parser.error("--feature and --baseline-only require seed")
    if args.action == "seed-proof" and environment() != "test":
        parser.error("seed-proof requires APP_ENV=test")
    settings = load_settings("developer")
    engine = make_sync_engine(settings.database_connect_args)
    try:
        with engine.begin() as connection:
            if args.action == "seed" and args.feature:
                seed_features(connection, args.feature)
            elif args.action == "seed":
                for identifier, label, cents in (
                    (1, "Sample camera", 123450),
                    (2, "Sample turntable", 84500),
                ):
                    connection.execute(
                        insert(BaselineAccount)
                        .values(id=identifier, sample_code="ab"[identifier - 1])
                        .on_conflict_do_nothing()
                    )
                    connection.execute(
                        insert(BaselineRecord)
                        .values(
                            id=identifier,
                            account_id=identifier,
                            label=label,
                            amount_cents=cents,
                            sequence=identifier,
                            created_at=datetime(2026, 12, 20, 12, tzinfo=UTC),
                            fingerprint=fingerprint(label),
                        )
                        .on_conflict_do_nothing()
                    )
                connection.execute(
                    text(
                        "INSERT INTO baseline_messages (id, subject) "
                        "OVERRIDING SYSTEM VALUE VALUES (1, 'Sample Lotline message') "
                        "ON CONFLICT DO NOTHING"
                    )
                )
                connection.execute(
                    text(
                        "SELECT setval(pg_get_serial_sequence('baseline_messages', 'id'), "
                        "(SELECT max(id) FROM baseline_messages))"
                    )
                )
                if not args.baseline_only:
                    # The general test seed must allow the legacy migration round trips.
                    seed_features(connection, None, include_drafts=settings.environment != "test")
            elif args.action == "seed-proof":
                seed_proof_catalog(connection)
                print(f"{PROOF_COUNT:,} proof listings seeded for Browse")
            else:
                for row in connection.execute(
                    BaselineMessage.__table__.select().order_by(BaselineMessage.id)
                ).mappings():
                    print(json.dumps(dict(row)))
    finally:
        engine.dispose()


if __name__ == "__main__":
    main()

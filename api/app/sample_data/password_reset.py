"""Seed the disposable reset account and inspect its queued link locally."""

from sqlalchemy import Connection, select

from app.db.domain import notifications, users
from app.db.engine import make_sync_engine
from app.sample_data.accounts import DEMO_ARGON2_DIGEST
from app.sample_data.common import DEMO, database_time, put
from app.settings import load_settings, require_developer_environment

EMAIL = "demo-reset@lotline.invalid"


def seed(db: Connection) -> None:
    put(
        db,
        users,
        id=DEMO + 30,
        email=EMAIL,
        display_name="Sample Password Reset",
        password_hash=DEMO_ARGON2_DIGEST,
        email_confirmed_at=database_time(db),
    )


def main() -> None:
    require_developer_environment()
    settings = load_settings("api")
    engine = make_sync_engine(settings.database_connect_args)
    try:
        with engine.connect() as db:
            sealed = db.scalar(
                select(notifications.c.payload["sealed_body"].astext)
                .where(
                    notifications.c.kind == "reset_password",
                    notifications.c.payload["recipient"].astext == EMAIL,
                )
                .order_by(notifications.c.id.desc())
                .limit(1)
            )
    finally:
        engine.dispose()
    if not sealed or settings.seal_key is None:
        raise SystemExit("The sample reset link is unavailable in the pending queue")
    body = settings.seal_key.decrypt(sealed.encode()).decode()
    print(next(word for word in body.split() if word.startswith("http")))


if __name__ == "__main__":
    main()

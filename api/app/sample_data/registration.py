"""Read the queued confirmation link for the local registration sample."""

from sqlalchemy import select

from app.db.domain import notifications
from app.db.engine import make_sync_engine
from app.sample_data.accounts import SAMPLE_EMAIL
from app.settings import load_settings, require_developer_environment


def main() -> None:
    require_developer_environment()
    settings = load_settings("api")
    engine = make_sync_engine(settings.database_connect_args)
    try:
        with engine.connect() as db:
            body = db.scalar(
                select(notifications.c.payload["sealed_body"].astext)
                .where(
                    notifications.c.kind == "confirm_email",
                    notifications.c.payload["recipient"].astext == SAMPLE_EMAIL,
                )
                .order_by(notifications.c.id.desc())
                .limit(1)
            )
    finally:
        engine.dispose()
    if not body or settings.seal_key is None:
        raise SystemExit("The sample confirmation is unavailable in the pending queue")
    message = settings.seal_key.decrypt(body.encode()).decode()
    print(next(word for word in message.split() if word.startswith("http")))


if __name__ == "__main__":
    main()

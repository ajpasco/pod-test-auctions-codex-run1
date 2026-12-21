from alembic import context
from app.db.domain import metadata
from app.db.engine import make_sync_engine
from app.settings import load_settings

settings = load_settings("migration")
engine = make_sync_engine(settings.database_connect_args)
with engine.connect() as connection:
    # Downgrade guards must see writes committed before they acquired their locks.
    connection.execution_options(isolation_level="READ COMMITTED")
    context.configure(connection=connection, target_metadata=metadata)
    with context.begin_transaction():
        context.run_migrations()
engine.dispose()

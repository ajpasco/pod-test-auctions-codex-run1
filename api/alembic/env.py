from sqlalchemy import create_engine

from alembic import context
from app.db.engine import sqlalchemy_url
from app.db.models import Base
from app.settings import load_settings

settings = load_settings("migration")
engine = create_engine(sqlalchemy_url(settings.database_url), hide_parameters=True)
with engine.connect() as connection:
    context.configure(connection=connection, target_metadata=Base.metadata)
    with context.begin_transaction():
        context.run_migrations()
engine.dispose()

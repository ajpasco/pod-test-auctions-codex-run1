from sqlalchemy import Engine, create_engine
from sqlalchemy.ext.asyncio import AsyncEngine, create_async_engine


def make_sync_engine(connect_args: dict[str, str]) -> Engine:
    return create_engine("postgresql+psycopg://", connect_args=connect_args, hide_parameters=True)


def make_engine(connect_args: dict[str, str]) -> AsyncEngine:
    return create_async_engine(
        "postgresql+psycopg://",
        connect_args=connect_args,
        pool_pre_ping=True,
        hide_parameters=True,
    )

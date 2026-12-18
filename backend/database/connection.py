from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import DeclarativeBase
from contextlib import asynccontextmanager

from config import settings
from database.models import Base


class BaseModel(DeclarativeBase):
    pass


def create_engine():
    db_url = settings.db_connection_string
    if db_url.startswith("sqlite"):
        return create_async_engine(
            db_url,
            echo=False,
            connect_args={"check_same_thread": False, "timeout": 30},
        )
    else:
        return create_async_engine(
            db_url,
            echo=False,
            pool_pre_ping=True,
            pool_size=5,
            max_overflow=10,
        )


engine = create_engine()

AsyncSessionLocal = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False,
)


async def init_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        if settings.db_connection_string.startswith("sqlite"):
            from sqlalchemy import inspect, text

            def existing_columns(sync_conn, table):
                return {column["name"] for column in inspect(sync_conn).get_columns(table)}

            for table, column, ddl in [
                ("financial_months", "transactions", "ALTER TABLE financial_months ADD COLUMN transactions TEXT DEFAULT '[]'"),
                ("chat_messages", "conversation_id", "ALTER TABLE chat_messages ADD COLUMN conversation_id CHAR(36)"),
            ]:
                if column not in await conn.run_sync(existing_columns, table):
                    await conn.execute(text(ddl))


async def close_db():
    await engine.dispose()


@asynccontextmanager
async def get_db():
    async with AsyncSessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()


async def get_db_session():
    async with AsyncSessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()
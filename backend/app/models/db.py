from __future__ import annotations

from flask import Flask, g
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, scoped_session, sessionmaker, Session


class Base(DeclarativeBase):
    pass


_engine = None
_SessionLocal: sessionmaker | None = None
db_session: scoped_session | None = None


def init_db(app: Flask) -> None:
    """Initialize the engine and session, attach teardown."""
    global _engine, _SessionLocal, db_session

    url = app.config["DATABASE_URL"]
    if url.startswith("sqlite"):
        connect_args = {"check_same_thread": False}
        _engine = create_engine(url, future=True, connect_args=connect_args)
    else:
        # Production ready pool tuning
        _engine = create_engine(
            url,
            future=True,
            pool_size=20,
            max_overflow=40,
            pool_recycle=3600,
            pool_pre_ping=True
        )
    _SessionLocal = sessionmaker(
        bind=_engine, autoflush=False, autocommit=False, future=True
    )
    db_session = scoped_session(_SessionLocal)

    # Import models so create_all sees them.
    from . import entities  # noqa: F401

    Base.metadata.create_all(_engine)

    @app.teardown_appcontext
    def remove_session(_exc=None) -> None:
        if db_session is not None:
            db_session.remove()


def get_session() -> Session:
    if db_session is None:
        raise RuntimeError("DB not initialized — call init_db() first.")
    return db_session()

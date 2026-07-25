from __future__ import annotations

import logging
from typing import Generator
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker, Session
from app.core.config import settings
from app.models.entities import Base, User, Tenant, Policy
import bcrypt

logger = logging.getLogger(__name__)

connect_args = {}
if settings.DATABASE_URL.startswith("sqlite"):
    connect_args = {"check_same_thread": False}
    engine = create_engine(settings.DATABASE_URL, connect_args=connect_args, future=True)
    
    # Enable WAL mode for SQLite for safe concurrent reads/writes
    @event.listens_for(engine, "connect")
    def set_sqlite_pragma(dbapi_connection, connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA journal_mode=WAL")
        cursor.execute("PRAGMA synchronous=NORMAL")
        cursor.close()
else:
    engine = create_engine(
        settings.DATABASE_URL,
        future=True,
        pool_size=20,
        max_overflow=40,
        pool_recycle=3600,
        pool_pre_ping=True
    )

SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)

def init_db() -> None:
    """Initialize database tables and seed default admin/tenant if not present."""
    Base.metadata.create_all(engine)
    
    with SessionLocal() as db:
        try:
            # Ensure default tenant exists
            tenant = db.query(Tenant).filter_by(name="Default Org").first()
            if not tenant:
                tenant = Tenant(name="Default Org", active=True)
                db.add(tenant)
                db.commit()
                db.refresh(tenant)
            
            # Ensure default admin user exists
            admin = db.query(User).filter_by(email="admin@shield.ai").first()
            if not admin:
                pwd_bytes = "Admin@Shield2026!".encode('utf-8')
                hashed = bcrypt.hashpw(pwd_bytes, bcrypt.gensalt()).decode('utf-8')
                admin = User(
                    username="admin",
                    email="admin@shield.ai",
                    display_name="Admin User",
                    password_hash=hashed,
                    role="org_owner",
                    department="Security",
                    tenant_id=tenant.id,
                    permissions={"canAccessChat": True, "canManageUsers": True, "canViewAuditLogs": True}
                )
                db.add(admin)
                db.commit()
                logger.info("Seeded default admin user: admin@shield.ai")
                
            # Ensure default policy exists
            policy = db.query(Policy).first()
            if not policy:
                policy = Policy(
                    name="Default DLP Policy",
                    description="Standard endpoint monitoring policy",
                    enabled=True,
                    block_threshold=60,
                    blocked_domains=["openai.com", "chatgpt.com", "anthropic.com"],
                    enforcement_level="warn",
                    created_by="admin"
                )
                db.add(policy)
                db.commit()
        except Exception as e:
            db.rollback()
            logger.error(f"Error seeding database: {e}")

def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

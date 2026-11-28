from __future__ import annotations

import logging
from typing import Generator

import bcrypt
from sqlalchemy import create_engine, event, text
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings
from app.models.entities import (
    Base,
    ManagedModel,
    Policy,
    ShadowAIApp,
    SupportTicket,
    Tenant,
    TenantSetting,
    User,
)

logger = logging.getLogger(__name__)

connect_args = {}
if settings.DATABASE_URL.startswith("sqlite"):
    connect_args = {"check_same_thread": False}
    engine = create_engine(settings.DATABASE_URL, connect_args=connect_args, future=True)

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
        pool_pre_ping=True,
    )

SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)

DEFAULT_SHADOW_AI_CATALOG = [
    {"name": "ChatGPT / OpenAI", "category": "Conversational AI", "domains": ["chatgpt.com", "chat.openai.com", "api.openai.com"], "process_names": ["chatgpt.exe", "chatgpt"], "risk_level": "critical", "blocked": True},
    {"name": "Claude / Anthropic", "category": "Conversational AI", "domains": ["claude.ai", "api.anthropic.com"], "process_names": ["claude.exe", "claude"], "risk_level": "critical", "blocked": True},
    {"name": "Google Gemini", "category": "Conversational AI", "domains": ["gemini.google.com", "generativelanguage.googleapis.com", "bard.google.com"], "process_names": [], "risk_level": "high", "blocked": True},
    {"name": "DeepSeek", "category": "Conversational AI", "domains": ["deepseek.com", "chat.deepseek.com", "api.deepseek.com"], "process_names": [], "risk_level": "critical", "blocked": True},
    {"name": "Perplexity AI", "category": "AI Search", "domains": ["perplexity.ai", "www.perplexity.ai"], "process_names": ["perplexity.exe"], "risk_level": "high", "blocked": True},
    {"name": "xAI Grok", "category": "Conversational AI", "domains": ["grok.com", "x.ai"], "process_names": [], "risk_level": "high", "blocked": True},
    {"name": "Microsoft Copilot (Consumer)", "category": "AI Assistant", "domains": ["copilot.microsoft.com"], "process_names": [], "risk_level": "medium", "blocked": False},
    {"name": "Poe by Quora", "category": "AI Aggregator", "domains": ["poe.com"], "process_names": ["poe.exe"], "risk_level": "high", "blocked": True},
    {"name": "Character.AI", "category": "Conversational AI", "domains": ["character.ai", "beta.character.ai"], "process_names": [], "risk_level": "medium", "blocked": True},
    {"name": "Mistral Le Chat", "category": "Conversational AI", "domains": ["chat.mistral.ai", "api.mistral.ai"], "process_names": [], "risk_level": "high", "blocked": True},
    {"name": "HuggingChat", "category": "Open Model Hub", "domains": ["huggingface.co"], "process_names": [], "risk_level": "medium", "blocked": False},
    {"name": "AI Code Builders (Bolt / v0 / Lovable)", "category": "Shadow Code Gen", "domains": ["bolt.new", "v0.dev", "lovable.dev"], "process_names": [], "risk_level": "high", "blocked": True},
]


def init_db() -> None:
    """Initialize database tables and seed defaults safely."""
    Base.metadata.create_all(engine)

    if settings.DATABASE_URL.startswith("sqlite"):
        with engine.begin() as conn:
            for tbl in ("tenant_settings", "support_tickets"):
                cols = {row[1] for row in conn.execute(text(f"PRAGMA table_info({tbl})")).fetchall()}
                if cols and "tenant_id" not in cols:
                    conn.execute(text(f"ALTER TABLE {tbl} ADD COLUMN tenant_id VARCHAR"))

    with SessionLocal() as db:
        try:
            tenant = db.query(Tenant).filter_by(name="Default Org").first()
            if not tenant:
                tenant = Tenant(name="Default Org", active=True)
                db.add(tenant)
                db.commit()
                db.refresh(tenant)

            # Backfill legacy global settings/integrations/tickets into Default Org
            legacy_tickets = db.query(SupportTicket).filter(SupportTicket.tenant_id.is_(None)).all()
            for tkt in legacy_tickets:
                tkt.tenant_id = tenant.id

            for base_key in ("console_settings", "integrations"):
                legacy_row = (
                    db.query(TenantSetting)
                    .filter(TenantSetting.key == base_key, TenantSetting.tenant_id.is_(None))
                    .first()
                )
                if legacy_row:
                    scoped = f"{tenant.id}:{base_key}"
                    exists = db.query(TenantSetting).filter(TenantSetting.key == scoped).first()
                    if not exists:
                        legacy_row.key = scoped
                        legacy_row.tenant_id = tenant.id
                    else:
                        db.delete(legacy_row)
            if legacy_tickets or db.dirty or db.deleted:
                db.commit()

            admin = db.query(User).filter_by(email="admin@shield.ai").first()
            if not admin and settings.ENVIRONMENT.lower() != "production":
                pwd_bytes = "Admin@Shield2026!".encode("utf-8")
                hashed = bcrypt.hashpw(pwd_bytes, bcrypt.gensalt()).decode("utf-8")
                admin = User(
                    username="admin",
                    email="admin@shield.ai",
                    display_name="Security Admin",
                    password_hash=hashed,
                    role="org_owner",
                    department="Security",
                    mfa_enabled=True,
                    tenant_id=tenant.id,
                    permissions={
                        "canAccessChat": True,
                        "canManageUsers": True,
                        "canViewAuditLogs": True,
                        "canManageKeys": True,
                        "canKillModels": True,
                        "canConfigurePrivateLLM": True,
                        "canExportData": True,
                    },
                )
                db.add(admin)
                db.commit()
                logger.info("Seeded default development admin user: admin@shield.ai")

            if db.query(ShadowAIApp).count() == 0:
                for item in DEFAULT_SHADOW_AI_CATALOG:
                    db.add(ShadowAIApp(tenant_id=tenant.id, **item))
                db.commit()

            policy = db.query(Policy).first()
            if not policy:
                blocked_domains = [
                    d
                    for item in DEFAULT_SHADOW_AI_CATALOG
                    if item["blocked"]
                    for d in item["domains"]
                ]
                blocked_procs = [
                    p
                    for item in DEFAULT_SHADOW_AI_CATALOG
                    if item["blocked"]
                    for p in item["process_names"]
                ]
                policy = Policy(
                    name="Default DLP & Shadow AI Policy",
                    description="Blocks sensitive PII/secrets and unapproved Shadow AI tools on managed endpoints.",
                    enabled=True,
                    block_threshold=60,
                    blocked_domains=blocked_domains,
                    blocked_processes=blocked_procs,
                    enforcement_level="block",
                    created_by="admin",
                    tenant_id=tenant.id,
                )
                db.add(policy)
                db.commit()

            if db.query(ManagedModel).count() == 0:
                db.add_all([
                    ManagedModel(name="GPT-4o (Sanitized Proxy)", provider="openai", model_type="cloud", endpoint="https://api.openai.com/v1", status="active", latency=210, cost_per_1k=0.005, color="#10b981", tenant_id=tenant.id),
                    ManagedModel(name="Claude 3.5 Sonnet (Sanitized)", provider="anthropic", model_type="cloud", endpoint="https://api.anthropic.com/v1", status="active", latency=240, cost_per_1k=0.006, color="#6366f1", tenant_id=tenant.id),
                    ManagedModel(name="Llama 3.2 3B (Private)", provider="ollama", model_type="local", endpoint="http://localhost:11434", status="active", latency=85, cost_per_1k=0.0, color="#06b6d4", tenant_id=tenant.id),
                ])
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

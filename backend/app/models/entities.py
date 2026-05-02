from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any, List, Optional

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _id(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:10]}"


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: _id("u"))
    username: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    password_hash: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    department: Mapped[str] = mapped_column(String(64), default="General")
    role: Mapped[str] = mapped_column(String(32), default="employee")
    risk_score: Mapped[int] = mapped_column(Integer, default=0)
    incident_count: Mapped[int] = mapped_column(Integer, default=0)
    last_incident_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    status: Mapped[str] = mapped_column(String(16), default="active")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    incidents: Mapped[List["Incident"]] = relationship(back_populates="user")

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "username": self.username,
            "email": self.email,
            "department": self.department,
            "role": self.role,
            "riskScore": self.risk_score,
            "incidentCount": self.incident_count,
            "lastIncidentAt": self.last_incident_at.isoformat() if self.last_incident_at else None,
            "status": self.status,
            "createdAt": self.created_at.isoformat() if self.created_at else None,
        }


class Endpoint(Base):
    __tablename__ = "endpoints"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: _id("e"))
    hostname: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    username: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    os: Mapped[str] = mapped_column(String(16), default="macos")
    os_version: Mapped[str] = mapped_column(String(64), default="")
    agent_version: Mapped[str] = mapped_column(String(32), default="0.1.0")
    ip_address: Mapped[str] = mapped_column(String(64), default="")
    last_seen: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    incident_count: Mapped[int] = mapped_column(Integer, default=0)

    def status(self, now: Optional[datetime] = None) -> str:
        now = now or _utcnow()
        if not self.last_seen:
            return "offline"
        last = self.last_seen
        # SQLite stores tz-naive; normalise so we can subtract.
        if last.tzinfo is None:
            last = last.replace(tzinfo=timezone.utc)
        delta = (now - last).total_seconds()
        if delta < 5 * 60:
            return "online"
        if delta < 24 * 3600:
            return "stale"
        return "offline"

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "hostname": self.hostname,
            "username": self.username,
            "os": self.os,
            "osVersion": self.os_version,
            "agentVersion": self.agent_version,
            "ipAddress": self.ip_address,
            "lastSeen": self.last_seen.isoformat() if self.last_seen else None,
            "incidentCount": self.incident_count,
            "status": self.status(),
        }


class Incident(Base):
    __tablename__ = "incidents"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: _id("inc"))
    timestamp: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, index=True
    )
    user_id: Mapped[Optional[str]] = mapped_column(ForeignKey("users.id"), nullable=True, index=True)
    username: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    hostname: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    source: Mapped[str] = mapped_column(String(32), default="clipboard")
    destination: Mapped[str] = mapped_column(String(255), default="")
    incident_type: Mapped[str] = mapped_column(String(64), default="Generic")
    risk_score: Mapped[int] = mapped_column(Integer, default=0, index=True)
    findings: Mapped[List[Any]] = mapped_column(JSON, default=list)
    content_snippet: Mapped[str] = mapped_column(Text, default="")
    blocked: Mapped[bool] = mapped_column(Boolean, default=False)
    resolved: Mapped[bool] = mapped_column(Boolean, default=False)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    user: Mapped[Optional[User]] = relationship(back_populates="incidents")

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "timestamp": self.timestamp.isoformat() if self.timestamp else None,
            "username": self.username,
            "hostname": self.hostname,
            "source": self.source,
            "destination": self.destination,
            "incidentType": self.incident_type,
            "riskScore": self.risk_score,
            "findings": self.findings or [],
            "contentSnippet": self.content_snippet,
            "blocked": self.blocked,
            "resolved": self.resolved,
            "notes": self.notes,
        }


class AuditLog(Base):
    """Append-only record of admin actions. Required for SOC2 / GDPR audit."""

    __tablename__ = "audit_logs"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: _id("aud"))
    timestamp: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, index=True
    )
    actor_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, index=True)
    actor_email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    actor_ip: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    action: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    target_type: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    target_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, index=True)
    detail: Mapped[Optional[Any]] = mapped_column(JSON, nullable=True)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "timestamp": self.timestamp.isoformat() if self.timestamp else None,
            "actorId": self.actor_id,
            "actorEmail": self.actor_email,
            "actorIp": self.actor_ip,
            "action": self.action,
            "targetType": self.target_type,
            "targetId": self.target_id,
            "detail": self.detail,
        }


class ApiKey(Base):
    """Agent API keys. Multiple per environment, individually rotatable."""

    __tablename__ = "api_keys"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: _id("ak"))
    label: Mapped[str] = mapped_column(String(128), nullable=False)
    key_prefix: Mapped[str] = mapped_column(String(16), nullable=False, index=True)
    key_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    created_by: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    revoked: Mapped[bool] = mapped_column(Boolean, default=False)
    last_used_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    request_count: Mapped[int] = mapped_column(Integer, default=0)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "label": self.label,
            "maskedKey": f"{self.key_prefix}…{self.id[-4:]}",
            "createdAt": self.created_at.isoformat() if self.created_at else None,
            "createdBy": self.created_by,
            "revoked": self.revoked,
            "lastUsedAt": self.last_used_at.isoformat() if self.last_used_at else None,
            "requestCount": self.request_count,
            "status": "revoked" if self.revoked else "active",
        }


class Policy(Base):
    __tablename__ = "policies"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: _id("pol"))
    name: Mapped[str] = mapped_column(String(128), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="")
    enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    block_threshold: Mapped[int] = mapped_column(Integer, default=60)
    blocked_domains: Mapped[List[str]] = mapped_column(JSON, default=list)
    enforcement_level: Mapped[str] = mapped_column(String(16), default="warn")
    scope: Mapped[str] = mapped_column(String(16), default="all")
    scope_values: Mapped[List[str]] = mapped_column(JSON, default=list)
    created_by: Mapped[str] = mapped_column(String(64), default="admin")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow
    )

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "description": self.description,
            "enabled": self.enabled,
            "blockThreshold": self.block_threshold,
            "blockedDomains": self.blocked_domains or [],
            "enforcementLevel": self.enforcement_level,
            "scope": self.scope,
            "scopeValues": self.scope_values or [],
            "createdBy": self.created_by,
            "createdAt": self.created_at.isoformat() if self.created_at else None,
            "updatedAt": self.updated_at.isoformat() if self.updated_at else None,
        }

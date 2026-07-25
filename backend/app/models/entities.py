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


class Tenant(Base):
    __tablename__ = "tenants"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: _id("ten"))
    name: Mapped[str] = mapped_column(String(128), nullable=False, unique=True, index=True)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "active": self.active,
            "createdAt": self.created_at.isoformat() if self.created_at else None,
        }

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
    tenant_id: Mapped[Optional[str]] = mapped_column(ForeignKey("tenants.id"), nullable=True, index=True)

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
            "tenantId": self.tenant_id,
        }


class Endpoint(Base):
    __tablename__ = "endpoints"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: _id("e"))
    hostname: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    username: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    os: Mapped[str] = mapped_column(String(16), default="macos")
    os_version: Mapped[str] = mapped_column(String(64), default="")
    agent_version: Mapped[str] = mapped_column(String(32), default="1.0.0")
    ip_address: Mapped[str] = mapped_column(String(64), default="")
    mac_address: Mapped[str] = mapped_column(String(32), default="")
    architecture: Mapped[str] = mapped_column(String(16), default="")
    last_seen: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    incident_count: Mapped[int] = mapped_column(Integer, default=0)
    trust_score: Mapped[int] = mapped_column(Integer, default=100)

    # Telemetry fields
    cpu_usage: Mapped[float] = mapped_column(Float, default=0.0)
    memory_usage: Mapped[float] = mapped_column(Float, default=0.0)
    disk_usage: Mapped[float] = mapped_column(Float, default=0.0)
    network_bytes_sent: Mapped[int] = mapped_column(Integer, default=0)
    network_bytes_received: Mapped[int] = mapped_column(Integer, default=0)
    uptime_seconds: Mapped[int] = mapped_column(Integer, default=0)
    blocked_requests: Mapped[int] = mapped_column(Integer, default=0)
    active_window: Mapped[str] = mapped_column(String(512), default="")

    # Policy tracking
    policy_id: Mapped[Optional[str]] = mapped_column(ForeignKey("policies.id"), nullable=True)
    policy_version: Mapped[str] = mapped_column(String(64), default="")

    # Component health (JSON blob)
    components: Mapped[Optional[Any]] = mapped_column(JSON, nullable=True)

    tenant_id: Mapped[Optional[str]] = mapped_column(ForeignKey("tenants.id"), nullable=True, index=True)

    def computed_status(self, now: Optional[datetime] = None) -> str:
        now = now or _utcnow()
        if not self.last_seen:
            return "offline"
        last = self.last_seen
        if last.tzinfo is None:
            last = last.replace(tzinfo=timezone.utc)
        delta = (now - last).total_seconds()
        if delta < 5 * 60:
            return "online"
        if delta < 24 * 3600:
            return "stale"
        return "offline"

    # Keep backward compat with existing code that calls .status()
    def status(self, now: Optional[datetime] = None) -> str:
        return self.computed_status(now)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "hostname": self.hostname,
            "username": self.username,
            "os": self.os,
            "osVersion": self.os_version,
            "agentVersion": self.agent_version,
            "ipAddress": self.ip_address,
            "macAddress": self.mac_address,
            "architecture": self.architecture,
            "lastSeen": self.last_seen.isoformat() if self.last_seen else None,
            "incidentCount": self.incident_count,
            "trustScore": self.trust_score,
            "status": self.computed_status(),
            "cpuUsage": self.cpu_usage,
            "memoryUsage": self.memory_usage,
            "diskUsage": self.disk_usage,
            "networkBytesSent": self.network_bytes_sent,
            "networkBytesReceived": self.network_bytes_received,
            "uptimeSeconds": self.uptime_seconds,
            "blockedRequests": self.blocked_requests,
            "activeWindow": self.active_window,
            "policyId": self.policy_id,
            "policyVersion": self.policy_version,
            "components": self.components,
            "tenantId": self.tenant_id,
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
    severity: Mapped[str] = mapped_column(String(16), default="medium")
    findings: Mapped[List[Any]] = mapped_column(JSON, default=list)
    content_snippet: Mapped[str] = mapped_column(Text, default="")
    blocked: Mapped[bool] = mapped_column(Boolean, default=False)
    resolved: Mapped[bool] = mapped_column(Boolean, default=False)
    assigned_to: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    tenant_id: Mapped[Optional[str]] = mapped_column(ForeignKey("tenants.id"), nullable=True, index=True)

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
            "severity": self.severity,
            "findings": self.findings or [],
            "contentSnippet": self.content_snippet,
            "blocked": self.blocked,
            "resolved": self.resolved,
            "assignedTo": self.assigned_to,
            "notes": self.notes,
            "tenantId": self.tenant_id,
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
    tenant_id: Mapped[Optional[str]] = mapped_column(ForeignKey("tenants.id"), nullable=True, index=True)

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
            "tenantId": self.tenant_id,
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
    tenant_id: Mapped[Optional[str]] = mapped_column(ForeignKey("tenants.id"), nullable=True, index=True)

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
            "tenantId": self.tenant_id,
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
    expression_rule: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_by: Mapped[str] = mapped_column(String(64), default="admin")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow
    )
    tenant_id: Mapped[Optional[str]] = mapped_column(ForeignKey("tenants.id"), nullable=True, index=True)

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
            "expressionRule": self.expression_rule,
            "createdBy": self.created_by,
            "createdAt": self.created_at.isoformat() if self.created_at else None,
            "updatedAt": self.updated_at.isoformat() if self.updated_at else None,
            "tenantId": self.tenant_id,
        }


class BrowserSession(Base):
    """Tracks remote browser isolation sessions."""

    __tablename__ = "browser_sessions"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: _id("rbi"))
    user_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    target_url: Mapped[str] = mapped_column(String(2048), nullable=False)
    status: Mapped[str] = mapped_column(String(16), default="active")
    container_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    stream_url: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    restrictions: Mapped[Optional[Any]] = mapped_column(JSON, nullable=True)
    tenant_id: Mapped[Optional[str]] = mapped_column(ForeignKey("tenants.id"), nullable=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    expires_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    terminated_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "userId": self.user_id,
            "targetUrl": self.target_url,
            "status": self.status,
            "streamUrl": self.stream_url,
            "restrictions": self.restrictions,
            "tenantId": self.tenant_id,
            "createdAt": self.created_at.isoformat() if self.created_at else None,
            "expiresAt": self.expires_at.isoformat() if self.expires_at else None,
            "terminatedAt": self.terminated_at.isoformat() if self.terminated_at else None,
        }


class DeviceCommand(Base):
    """Remote commands sent from dashboard to endpoint agents."""

    __tablename__ = "device_commands"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: _id("cmd"))
    device_id: Mapped[str] = mapped_column(String, nullable=False, index=True)
    command_type: Mapped[str] = mapped_column(String(64), nullable=False)
    payload: Mapped[Optional[Any]] = mapped_column(JSON, nullable=True)
    status: Mapped[str] = mapped_column(String(16), default="pending")  # pending, sent, completed, failed
    result: Mapped[Optional[Any]] = mapped_column(JSON, nullable=True)
    issued_by: Mapped[str] = mapped_column(String(64), default="admin")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    sent_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    tenant_id: Mapped[Optional[str]] = mapped_column(ForeignKey("tenants.id"), nullable=True, index=True)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "deviceId": self.device_id,
            "commandType": self.command_type,
            "payload": self.payload,
            "status": self.status,
            "result": self.result,
            "issuedBy": self.issued_by,
            "createdAt": self.created_at.isoformat() if self.created_at else None,
            "sentAt": self.sent_at.isoformat() if self.sent_at else None,
            "completedAt": self.completed_at.isoformat() if self.completed_at else None,
        }

class ActivityLog(Base):
    """Continuous activity and browser telemetry."""

    __tablename__ = "activity_logs"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: _id("act"))
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, index=True)
    username: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    hostname: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    
    app_name: Mapped[str] = mapped_column(String(128), default="")
    window_title: Mapped[str] = mapped_column(Text, default="")
    url: Mapped[str] = mapped_column(Text, default="")
    duration_seconds: Mapped[int] = mapped_column(Integer, default=0)
    
    tenant_id: Mapped[Optional[str]] = mapped_column(ForeignKey("tenants.id"), nullable=True, index=True)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "timestamp": self.timestamp.isoformat() if self.timestamp else None,
            "username": self.username,
            "hostname": self.hostname,
            "appName": self.app_name,
            "windowTitle": self.window_title,
            "url": self.url,
            "durationSeconds": self.duration_seconds,
            "tenantId": self.tenant_id,
        }

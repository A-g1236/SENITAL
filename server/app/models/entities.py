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
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _id(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:10]}"


class Base(DeclarativeBase):
    pass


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
    display_name: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    department: Mapped[str] = mapped_column(String(64), default="General")
    role: Mapped[str] = mapped_column(String(32), default="employee")
    auth_method: Mapped[str] = mapped_column(String(32), default="email")
    risk_score: Mapped[int] = mapped_column(Integer, default=0)
    incident_count: Mapped[int] = mapped_column(Integer, default=0)
    last_incident_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    last_login: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    mfa_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    avatar: Mapped[str] = mapped_column(String(32), default="#2563eb")
    status: Mapped[str] = mapped_column(String(16), default="active")
    permissions: Mapped[Optional[Any]] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    tenant_id: Mapped[Optional[str]] = mapped_column(ForeignKey("tenants.id"), nullable=True, index=True)

    incidents: Mapped[List["Incident"]] = relationship(back_populates="user")

    def to_dict(self) -> dict[str, Any]:
        default_perms = {
            "canAccessChat": True,
            "canViewAuditLogs": self.role in {"org_owner", "admin", "manager", "analyst"},
            "canManageKeys": self.role in {"org_owner", "admin"},
            "canKillModels": self.role in {"org_owner", "admin"},
            "canManageUsers": self.role in {"org_owner", "admin"},
            "canConfigurePrivateLLM": self.role in {"org_owner", "admin"},
            "canExportData": self.role in {"org_owner", "admin", "manager", "analyst"},
            "maxDailyRequests": 500,
            "allowedModels": ["*"],
            "redactionLevel": "strict",
            "dataRetentionDays": 90,
        }
        return {
            "id": self.id,
            "username": self.username,
            "email": self.email,
            "displayName": self.display_name or self.username,
            "department": self.department,
            "role": self.role,
            "authMethod": self.auth_method,
            "riskScore": self.risk_score,
            "incidentCount": self.incident_count,
            "lastIncidentAt": self.last_incident_at.isoformat() if self.last_incident_at else None,
            "lastLogin": self.last_login.isoformat() if self.last_login else None,
            "mfaEnabled": self.mfa_enabled,
            "avatar": self.avatar,
            "status": self.status,
            "permissions": self.permissions or default_perms,
            "createdAt": self.created_at.isoformat() if self.created_at else None,
            "tenantId": self.tenant_id,
        }


class Endpoint(Base):
    __tablename__ = "endpoints"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: _id("e"))
    hostname: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    username: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    os: Mapped[str] = mapped_column(String(16), default="windows")
    os_version: Mapped[str] = mapped_column(String(64), default="")
    agent_version: Mapped[str] = mapped_column(String(32), default="1.0.0")
    ip_address: Mapped[str] = mapped_column(String(64), default="")
    mac_address: Mapped[str] = mapped_column(String(32), default="")
    architecture: Mapped[str] = mapped_column(String(16), default="")
    last_seen: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    incident_count: Mapped[int] = mapped_column(Integer, default=0)
    trust_score: Mapped[int] = mapped_column(Integer, default=100)

    cpu_usage: Mapped[float] = mapped_column(Float, default=0.0)
    memory_usage: Mapped[float] = mapped_column(Float, default=0.0)
    disk_usage: Mapped[float] = mapped_column(Float, default=0.0)
    network_bytes_sent: Mapped[int] = mapped_column(Integer, default=0)
    network_bytes_received: Mapped[int] = mapped_column(Integer, default=0)
    uptime_seconds: Mapped[int] = mapped_column(Integer, default=0)
    blocked_requests: Mapped[int] = mapped_column(Integer, default=0)
    active_window: Mapped[str] = mapped_column(String(512), default="")

    policy_id: Mapped[Optional[str]] = mapped_column(ForeignKey("policies.id"), nullable=True)
    policy_version: Mapped[str] = mapped_column(String(64), default="")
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
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, index=True)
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


class Policy(Base):
    __tablename__ = "policies"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: _id("pol"))
    name: Mapped[str] = mapped_column(String(128), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="")
    enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    block_threshold: Mapped[int] = mapped_column(Integer, default=60)
    blocked_domains: Mapped[List[str]] = mapped_column(JSON, default=list)
    blocked_processes: Mapped[List[str]] = mapped_column(JSON, default=list)
    enforcement_level: Mapped[str] = mapped_column(String(16), default="block")
    scope: Mapped[str] = mapped_column(String(16), default="all")
    scope_values: Mapped[List[str]] = mapped_column(JSON, default=list)
    expression_rule: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_by: Mapped[str] = mapped_column(String(64), default="admin")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow)
    tenant_id: Mapped[Optional[str]] = mapped_column(ForeignKey("tenants.id"), nullable=True, index=True)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "description": self.description,
            "enabled": self.enabled,
            "blockThreshold": self.block_threshold,
            "blockedDomains": self.blocked_domains or [],
            "blockedProcesses": self.blocked_processes or [],
            "enforcementLevel": self.enforcement_level,
            "scope": self.scope,
            "scopeValues": self.scope_values or [],
            "expressionRule": self.expression_rule,
            "createdBy": self.created_by,
            "createdAt": self.created_at.isoformat() if self.created_at else None,
            "updatedAt": self.updated_at.isoformat() if self.updated_at else None,
            "tenantId": self.tenant_id,
        }


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: _id("aud"))
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, index=True)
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
    __tablename__ = "api_keys"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: _id("ak"))
    label: Mapped[str] = mapped_column(String(128), nullable=False)
    key_prefix: Mapped[str] = mapped_column(String(24), nullable=False, index=True)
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


class DeviceCommand(Base):
    __tablename__ = "device_commands"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: _id("cmd"))
    device_id: Mapped[str] = mapped_column(String, nullable=False, index=True)
    command_type: Mapped[str] = mapped_column(String(64), nullable=False)
    payload: Mapped[Optional[Any]] = mapped_column(JSON, nullable=True)
    status: Mapped[str] = mapped_column(String(16), default="pending")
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


class VaultKey(Base):
    __tablename__ = "vault_keys"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: _id("vk"))
    provider: Mapped[str] = mapped_column(String(64), nullable=False)
    label: Mapped[str] = mapped_column(String(128), nullable=False)
    masked_key: Mapped[str] = mapped_column(String(64), nullable=False)
    encrypted_key: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(16), default="active")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    last_used: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    request_count: Mapped[int] = mapped_column(Integer, default=0)
    tenant_id: Mapped[Optional[str]] = mapped_column(ForeignKey("tenants.id"), nullable=True, index=True)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "provider": self.provider,
            "maskedKey": self.masked_key,
            "label": self.label,
            "status": self.status,
            "createdAt": self.created_at.isoformat() if self.created_at else None,
            "lastUsed": self.last_used.isoformat() if self.last_used else None,
            "requestCount": self.request_count,
        }


class ManagedModel(Base):
    __tablename__ = "managed_models"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: _id("mod"))
    name: Mapped[str] = mapped_column(String(128), nullable=False)
    provider: Mapped[str] = mapped_column(String(64), nullable=False)
    model_type: Mapped[str] = mapped_column(String(16), default="cloud")
    endpoint: Mapped[str] = mapped_column(String(512), default="")
    status: Mapped[str] = mapped_column(String(16), default="active")
    latency: Mapped[int] = mapped_column(Integer, default=180)
    requests_24h: Mapped[int] = mapped_column(Integer, default=0)
    cost_per_1k: Mapped[float] = mapped_column(Float, default=0.005)
    color: Mapped[str] = mapped_column(String(32), default="#10b981")
    added_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    tenant_id: Mapped[Optional[str]] = mapped_column(ForeignKey("tenants.id"), nullable=True, index=True)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "provider": self.provider,
            "type": self.model_type,
            "endpoint": self.endpoint,
            "status": self.status,
            "latency": self.latency,
            "requests24h": self.requests_24h,
            "costPer1k": self.cost_per_1k,
            "color": self.color,
            "addedAt": self.added_at.isoformat() if self.added_at else None,
        }


class PrivateLLM(Base):
    __tablename__ = "private_llms"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: _id("pllm"))
    name: Mapped[str] = mapped_column(String(128), nullable=False)
    engine: Mapped[str] = mapped_column(String(64), nullable=False)
    endpoint: Mapped[str] = mapped_column(String(512), nullable=False)
    model: Mapped[str] = mapped_column(String(128), nullable=False)
    purpose: Mapped[str] = mapped_column(String(32), default="general")
    status: Mapped[str] = mapped_column(String(16), default="disconnected")
    max_tokens: Mapped[int] = mapped_column(Integer, default=4096)
    context_window: Mapped[int] = mapped_column(Integer, default=8192)
    gpu_layers: Mapped[int] = mapped_column(Integer, default=0)
    added_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    last_ping: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    latency_ms: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    tenant_id: Mapped[Optional[str]] = mapped_column(ForeignKey("tenants.id"), nullable=True, index=True)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "engine": self.engine,
            "endpoint": self.endpoint,
            "model": self.model,
            "purpose": self.purpose,
            "status": self.status,
            "maxTokens": self.max_tokens,
            "contextWindow": self.context_window,
            "gpuLayers": self.gpu_layers,
            "addedAt": self.added_at.isoformat() if self.added_at else None,
            "lastPing": self.last_ping.isoformat() if self.last_ping else None,
            "latencyMs": self.latency_ms,
        }


class CustomDlpPolicy(Base):
    __tablename__ = "custom_dlp_policies"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: _id("dlp"))
    pattern: Mapped[str] = mapped_column(String(256), nullable=False)
    label: Mapped[str] = mapped_column(String(64), default="INTERNAL_CODENAME")
    enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    tenant_id: Mapped[Optional[str]] = mapped_column(ForeignKey("tenants.id"), nullable=True, index=True)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "pattern": self.pattern,
            "label": self.label,
            "enabled": self.enabled,
            "createdAt": self.created_at.isoformat() if self.created_at else None,
        }


class ShadowAIApp(Base):
    __tablename__ = "shadow_ai_apps"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: _id("sai"))
    name: Mapped[str] = mapped_column(String(128), nullable=False)
    category: Mapped[str] = mapped_column(String(64), default="Generative AI")
    domains: Mapped[List[str]] = mapped_column(JSON, default=list)
    process_names: Mapped[List[str]] = mapped_column(JSON, default=list)
    risk_level: Mapped[str] = mapped_column(String(16), default="high")
    blocked: Mapped[bool] = mapped_column(Boolean, default=True)
    detections: Mapped[int] = mapped_column(Integer, default=0)
    last_detected_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    tenant_id: Mapped[Optional[str]] = mapped_column(ForeignKey("tenants.id"), nullable=True, index=True)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "category": self.category,
            "domains": self.domains or [],
            "processNames": self.process_names or [],
            "riskLevel": self.risk_level,
            "blocked": self.blocked,
            "detections": self.detections,
            "lastDetectedAt": self.last_detected_at.isoformat() if self.last_detected_at else None,
        }


class PasswordResetToken(Base):
    __tablename__ = "password_reset_tokens"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: _id("prt"))
    token_hash: Mapped[str] = mapped_column(String(128), unique=True, nullable=False, index=True)
    email: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    used: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)


class UserInvitation(Base):
    __tablename__ = "user_invitations"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: _id("inv"))
    token: Mapped[str] = mapped_column(String(128), unique=True, nullable=False, index=True)
    email: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(32), default="employee")
    department: Mapped[str] = mapped_column(String(64), default="General")
    accepted: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    tenant_id: Mapped[Optional[str]] = mapped_column(ForeignKey("tenants.id"), nullable=True, index=True)


class TokenUsage(Base):
    __tablename__ = "token_usage"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: _id("tok"))
    user_id: Mapped[str] = mapped_column(String(128), nullable=False)
    department: Mapped[str] = mapped_column(String(64), default="General")
    model: Mapped[str] = mapped_column(String(128), nullable=False)
    input_tokens: Mapped[int] = mapped_column(Integer, default=0)
    output_tokens: Mapped[int] = mapped_column(Integer, default=0)
    cost_usd: Mapped[float] = mapped_column(Float, default=0.0)
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, index=True)
    tenant_id: Mapped[Optional[str]] = mapped_column(ForeignKey("tenants.id"), nullable=True, index=True)

    def to_dict(self) -> dict[str, Any]:
        in_tok = int(self.input_tokens or 0)
        out_tok = int(self.output_tokens or 0)
        return {
            "id": self.id,
            "userId": self.user_id,
            "department": self.department,
            "model": self.model,
            "inputTokens": in_tok,
            "outputTokens": out_tok,
            "totalTokens": in_tok + out_tok,
            "costUsd": round(self.cost_usd, 6),
            "timestamp": self.timestamp.isoformat() if self.timestamp else None,
        }


class TenantSetting(Base):
    __tablename__ = "tenant_settings"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: _id("cfg"))
    key: Mapped[str] = mapped_column(String(128), unique=True, nullable=False, index=True)
    value: Mapped[Any] = mapped_column(JSON, default=dict)
    tenant_id: Mapped[Optional[str]] = mapped_column(ForeignKey("tenants.id"), nullable=True, index=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow)


class SupportTicket(Base):
    __tablename__ = "support_tickets"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: _id("tkt"))
    subject: Mapped[str] = mapped_column(String(200), nullable=False)
    channel: Mapped[str] = mapped_column(String(64), default="Priority SOC support")
    priority: Mapped[str] = mapped_column(String(16), default="P2")
    description: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(24), default="open")
    created_by: Mapped[str] = mapped_column(String(255), default="admin@shield.ai")
    tenant_id: Mapped[Optional[str]] = mapped_column(ForeignKey("tenants.id"), nullable=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "subject": self.subject,
            "channel": self.channel,
            "priority": self.priority,
            "description": self.description,
            "status": self.status,
            "createdBy": self.created_by,
            "tenantId": self.tenant_id,
            "createdAt": self.created_at.isoformat() if self.created_at else None,
        }

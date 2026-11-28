from __future__ import annotations

import io
import re
import secrets
from collections import Counter
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

import bcrypt
from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, Response
from fastapi.responses import Response as RawResponse
from sqlalchemy import desc, func, or_, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import get_db
from app.core.security import (
    get_current_user,
    require_agent_key,
    require_agent_or_admin,
    require_role,
)
from app.detection.engine import PATTERNS, redact_text, scan_text
from app.models.entities import (
    ActivityLog,
    ApiKey,
    AuditLog,
    DeviceCommand,
    Endpoint,
    Incident,
    Policy,
    ShadowAIApp,
    Tenant,
    User,
)
from app.models.schemas import (
    BulkCommandRequest,
    DeviceCommandRequest,
    DeviceEnrollRequest,
    IncidentCreate,
    IncidentUpdate,
    PolicyCreate,
    PolicyUpdate,
    ScanRequest,
    ShadowAIToggleRequest,
)
from app.services.reports import compliance_pdf, incidents_csv, weekly_summary_pdf

router = APIRouter(prefix="/api/sentinel/v1", tags=["Sentinel Endpoint DLP"])

ALLOWED_DEVICE_COMMANDS = {
    "run_scan",
    "sync_policies",
    "update_policy",
    "diagnostic",
    "restart_agent",
    "isolate_network",
    "quarantine_file",
    "wipe_cache",
    "start_stream",
    "stop_stream",
}


# ─────────────────────────────────────────────────────────────────────────────
# FLEET STATS & DEVICE STATS
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/stats")
async def get_sentinel_stats(
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin", "manager", "analyst"])),
):
    now = datetime.now(timezone.utc)
    cutoff_24h = now - timedelta(hours=24)

    all_incidents = db.query(Incident).all()
    total_incidents = len(all_incidents)
    critical_incidents = sum(1 for i in all_incidents if i.severity == "critical")
    blocked_actions = sum(1 for i in all_incidents if i.blocked)

    def _ts(dt: Optional[datetime]) -> datetime:
        if not dt:
            return datetime.min.replace(tzinfo=timezone.utc)
        return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)

    incidents_24h = sum(1 for i in all_incidents if _ts(i.timestamp) >= cutoff_24h)
    avg_risk = round(sum(i.risk_score or 0 for i in all_incidents) / total_incidents, 1) if total_incidents else 0.0

    endpoints = db.query(Endpoint).all()
    online_agents = sum(1 for e in endpoints if e.computed_status(now) == "online")
    active_agents = len(endpoints)
    health_pct = round((online_agents / active_agents) * 100, 1) if active_agents > 0 else 100.0

    type_counts: Counter[str] = Counter()
    user_stats: Dict[str, Dict[str, Any]] = {}
    day_buckets: Dict[str, int] = {}
    for i in range(6, -1, -1):
        d = (now - timedelta(days=i)).strftime("%Y-%m-%d")
        day_buckets[d] = 0

    for inc in all_incidents:
        type_counts[inc.incident_type or "Generic"] += 1
        u = inc.username or "unknown"
        if u not in user_stats:
            user_stats[u] = {"username": u, "risk": 0, "incidents": 0}
        user_stats[u]["incidents"] += 1
        user_stats[u]["risk"] = max(user_stats[u]["risk"], inc.risk_score or 0)
        day_key = _ts(inc.timestamp).strftime("%Y-%m-%d")
        if day_key in day_buckets:
            day_buckets[day_key] += 1

    top_users = sorted(user_stats.values(), key=lambda x: (x["risk"], x["incidents"]), reverse=True)[:5]
    by_type = [{"type": k, "count": v} for k, v in type_counts.most_common(6)]

    return {
        "totalIncidents": total_incidents,
        "criticalIncidents": critical_incidents,
        "activeAgents": active_agents,
        "activeEndpoints": active_agents,
        "blockedActions": blocked_actions,
        "blockedTotal": blocked_actions,
        "incidents24h": incidents_24h,
        "avgRiskScore": avg_risk,
        "totalUsers": db.query(User).count(),
        "sparkline": [{"v": v} for v in day_buckets.values()],
        "byType": by_type,
        "topUsers": top_users,
        "agentHealth": f"{health_pct}%",
    }


@router.get("/devices/stats")
@router.get("/endpoints/stats")
async def get_device_stats(
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin", "manager", "analyst"])),
):
    endpoints = db.query(Endpoint).all()
    now = datetime.now(timezone.utc)
    total = len(endpoints)
    online = 0
    stale = 0
    offline = 0
    total_trust = 0
    blocked_requests = 0
    total_cpu = 0.0
    total_mem = 0.0
    total_incidents = 0
    plat_counts: Counter[str] = Counter()

    for ep in endpoints:
        st = ep.computed_status(now)
        if st == "online":
            online += 1
        elif st == "stale":
            stale += 1
        else:
            offline += 1
        total_trust += (ep.trust_score or 100)
        blocked_requests += (ep.blocked_requests or 0)
        total_cpu += float(ep.cpu_usage or 0.0)
        total_mem += float(ep.memory_usage or 0.0)
        total_incidents += int(ep.incident_count or 0)
        plat_counts[(ep.os or "unknown").lower()] += 1

    avg_trust = round(total_trust / total, 1) if total > 0 else 100.0
    healthy_percent = round((online / total) * 100, 1) if total > 0 else 100.0
    avg_cpu = round(total_cpu / total, 1) if total > 0 else 0.0
    avg_mem = round(total_mem / total, 1) if total > 0 else 0.0

    return {
        "totalDevices": total,
        "onlineDevices": online,
        "staleDevices": stale,
        "offlineDevices": offline,
        "avgTrustScore": avg_trust,
        "blockedRequests": blocked_requests,
        "healthyPercent": f"{healthy_percent}%",
        "agentHealth": f"{healthy_percent}%",
        "total": total,
        "online": online,
        "stale": stale,
        "offline": offline,
        "avgCpu": avg_cpu,
        "avgMemory": avg_mem,
        "totalIncidents": total_incidents,
        "byPlatform": [{"platform": k, "count": v} for k, v in plat_counts.most_common()],
    }


# ─────────────────────────────────────────────────────────────────────────────
# DEVICES & ENDPOINTS (UEM)
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/devices")
@router.get("/endpoints")
async def list_devices(
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin", "manager", "analyst"])),
    status: Optional[str] = None,
    platform: Optional[str] = None,
    search: Optional[str] = None,
):
    query = db.query(Endpoint).order_by(Endpoint.last_seen.desc())
    if platform and platform.lower() != "all":
        query = query.filter(Endpoint.os.ilike(f"%{platform}%"))
    if search:
        s = f"%{search}%"
        query = query.filter(or_(Endpoint.hostname.ilike(s), Endpoint.username.ilike(s), Endpoint.ip_address.ilike(s)))

    endpoints = query.all()
    if status and status.lower() != "all":
        now = datetime.now(timezone.utc)
        endpoints = [e for e in endpoints if e.computed_status(now) == status.lower()]

    dev_list = [ep.to_dict() for ep in endpoints]
    return {
        "devices": dev_list,
        "endpoints": dev_list,
        "total": len(dev_list),
    }


@router.post("/devices", status_code=201)
@router.post("/endpoints", status_code=201)
async def enroll_device(
    req_body: DeviceEnrollRequest,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin"])),
):
    now = datetime.now(timezone.utc)
    ep = Endpoint(
        hostname=req_body.hostname.strip(),
        username=(req_body.username or "endpoint.user").strip(),
        os=(req_body.os or "windows").strip().lower(),
        ip_address=(req_body.ip_address or "127.0.0.1").strip(),
        agent_version="2.0.0",
        last_seen=now,
    )
    db.add(ep)
    db.commit()
    db.refresh(ep)
    return {"device": ep.to_dict(), "endpoint": ep.to_dict()}


@router.get("/devices/{device_id}")
@router.get("/endpoints/{device_id}")
async def get_device(
    device_id: str,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin", "manager", "analyst"])),
):
    ep = db.query(Endpoint).filter(or_(Endpoint.id == device_id, Endpoint.hostname == device_id)).first()
    if not ep:
        raise HTTPException(status_code=404, detail="Device not found")
    return {"device": ep.to_dict(), "endpoint": ep.to_dict()}


@router.delete("/devices/{device_id}")
@router.delete("/endpoints/{device_id}")
async def delete_device(
    device_id: str,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin"])),
):
    ep = db.query(Endpoint).filter(or_(Endpoint.id == device_id, Endpoint.hostname == device_id)).first()
    if not ep:
        raise HTTPException(status_code=404, detail="Device not found")
    db.delete(ep)
    db.commit()
    return {"ok": True, "message": "Device removed from fleet"}


@router.put("/devices/{device_id}/policy")
@router.put("/endpoints/{device_id}/policy")
async def assign_device_policy(
    device_id: str,
    req: Request,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin"])),
):
    body = await req.json()
    policy_id = body.get("policyId")
    ep = db.query(Endpoint).filter(or_(Endpoint.id == device_id, Endpoint.hostname == device_id)).first()
    if not ep:
        raise HTTPException(status_code=404, detail="Device not found")
    if policy_id:
        pol = db.query(Policy).filter(Policy.id == policy_id).first()
        if not pol:
            raise HTTPException(status_code=404, detail="Policy not found")
        ep.policy_id = pol.id
    else:
        ep.policy_id = None
    db.commit()
    db.refresh(ep)
    return {"device": ep.to_dict(), "ok": True}


@router.post("/devices/{device_id}/command")
async def send_device_command(
    device_id: str,
    req: Request,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin"])),
):
    body = await req.json()
    cmd_type = str(body.get("commandType") or body.get("type") or "").strip()
    if cmd_type not in ALLOWED_DEVICE_COMMANDS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported command type {cmd_type!r}. Allowed: {sorted(ALLOWED_DEVICE_COMMANDS)}",
        )
    payload = body.get("payload")

    ep = db.query(Endpoint).filter(or_(Endpoint.id == device_id, Endpoint.hostname == device_id)).first()
    target_id = ep.id if ep else device_id

    cmd = DeviceCommand(
        device_id=target_id,
        command_type=cmd_type,
        payload=payload,
        status="pending",
        issued_by=current_user.get("username", "admin"),
    )
    db.add(cmd)
    db.commit()
    db.refresh(cmd)
    return {"command": cmd.to_dict(), "ok": True}


@router.post("/devices/bulk-command")
async def send_bulk_command(
    req: BulkCommandRequest,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin"])),
):
    if req.type not in ALLOWED_DEVICE_COMMANDS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported command type {req.type!r}. Allowed: {sorted(ALLOWED_DEVICE_COMMANDS)}",
        )
    cmds = []
    for did in req.deviceIds:
        ep = db.query(Endpoint).filter(or_(Endpoint.id == did, Endpoint.hostname == did)).first()
        target_id = ep.id if ep else did
        c = DeviceCommand(
            device_id=target_id,
            command_type=req.type,
            status="pending",
            issued_by=current_user.get("username", "admin"),
        )
        db.add(c)
        cmds.append(c)
    db.commit()
    return {"commands": [c.to_dict() for c in cmds], "queued": len(cmds)}


@router.get("/devices/{device_id}/stream")
async def get_device_stream(
    device_id: str,
    current_user: dict = Depends(require_role(["org_owner", "admin", "manager", "analyst"])),
):
    return {
        "frame": "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "deviceId": device_id,
        "status": "streaming",
    }


@router.post("/devices/{device_id}/input")
async def send_device_input(
    device_id: str,
    req: Request,
    current_user: dict = Depends(require_role(["org_owner", "admin"])),
):
    return {"status": "delivered", "deviceId": device_id}


# ─────────────────────────────────────────────────────────────────────────────
# AGENT COMMUNICATION (HEARTBEAT & TELEMETRY)
# ─────────────────────────────────────────────────────────────────────────────

def _build_effective_policy_bundle(db: Session) -> tuple[dict[str, Any], str]:
    policies = db.query(Policy).filter(Policy.enabled == True).all()
    shadow_apps = db.query(ShadowAIApp).filter(ShadowAIApp.blocked == True).all()

    blocked_domains: set[str] = set()
    blocked_processes: set[str] = set()
    enforcement_level = "monitor"
    rank = {"monitor": 0, "warn": 1, "block": 2}

    for p in policies:
        for d in (p.blocked_domains or []):
            if d:
                blocked_domains.add(str(d).lower().strip())
        for pr in (p.blocked_processes or []):
            if pr:
                blocked_processes.add(str(pr).lower().strip())
        lvl = (p.enforcement_level or "monitor").lower()
        if rank.get(lvl, 0) > rank.get(enforcement_level, 0):
            enforcement_level = lvl

    for app in shadow_apps:
        for d in (app.domains or []):
            if d:
                blocked_domains.add(str(d).lower().strip())
        for pr in (app.process_names or []):
            if pr:
                blocked_processes.add(str(pr).lower().strip())
        if enforcement_level == "monitor":
            enforcement_level = "block"

    latest_updated = max((p.updated_at for p in policies if p.updated_at), default=datetime.now(timezone.utc))
    version = f"{latest_updated.isoformat()}-{len(policies)}-{len(blocked_domains)}-{len(blocked_processes)}"
    bundle = {
        "version": version,
        "enforcementLevel": enforcement_level,
        "blockedDomains": sorted(blocked_domains),
        "blockedProcesses": sorted(blocked_processes),
        "blockedApps": sorted(blocked_processes),
        "policies": [p.to_dict() for p in policies],
    }
    return bundle, version


@router.post("/heartbeat")
async def agent_heartbeat(
    req: Request,
    db: Session = Depends(get_db),
    agent_ctx: dict = Depends(require_agent_key),
):
    body = await req.json()
    hostname = body.get("hostname", "")
    if not hostname:
        raise HTTPException(status_code=400, detail="hostname required")

    device_id = body.get("device_id", "")
    ep = None
    if device_id:
        ep = db.query(Endpoint).filter(Endpoint.id == device_id).first()
    if not ep:
        ep = db.query(Endpoint).filter(Endpoint.hostname == hostname).first()

    now = datetime.now(timezone.utc)
    if not ep:
        ep = Endpoint(
            id=device_id or None,
            hostname=hostname,
            username=body.get("username", "unknown"),
            os=body.get("platform_name", body.get("os", "windows")),
            os_version=body.get("os_version", ""),
            agent_version=body.get("agent_version", "1.0.0"),
            ip_address=body.get("ip_address", req.client.host if req.client else "127.0.0.1"),
            mac_address=body.get("mac_address", ""),
            architecture=body.get("architecture", ""),
            cpu_usage=float(body.get("cpu_usage", 0.0)),
            memory_usage=float(body.get("memory_usage", 0.0)),
            disk_usage=float(body.get("disk_usage", 0.0)),
            network_bytes_sent=int(body.get("network_bytes_sent", 0)),
            network_bytes_received=int(body.get("network_bytes_received", 0)),
            uptime_seconds=int(body.get("uptime_seconds", 0)),
            incident_count=int(body.get("incident_count", 0)),
            blocked_requests=int(body.get("blocked_requests", 0)),
            active_window=body.get("active_window", ""),
            components=body.get("components", {}),
            last_seen=now,
        )
        db.add(ep)
    else:
        ep.last_seen = now
        ep.username = body.get("username", ep.username)
        ep.os = body.get("platform_name", ep.os)
        ep.os_version = body.get("os_version", ep.os_version)
        ep.agent_version = body.get("agent_version", ep.agent_version)
        ep.ip_address = body.get("ip_address", ep.ip_address)
        ep.mac_address = body.get("mac_address", ep.mac_address)
        ep.architecture = body.get("architecture", ep.architecture)
        ep.cpu_usage = float(body.get("cpu_usage", ep.cpu_usage))
        ep.memory_usage = float(body.get("memory_usage", ep.memory_usage))
        ep.disk_usage = float(body.get("disk_usage", ep.disk_usage))
        ep.network_bytes_sent = int(body.get("network_bytes_sent", ep.network_bytes_sent))
        ep.network_bytes_received = int(body.get("network_bytes_received", ep.network_bytes_received))
        ep.uptime_seconds = int(body.get("uptime_seconds", ep.uptime_seconds))
        if "incident_count" in body:
            ep.incident_count = int(body["incident_count"])
        if "blocked_requests" in body:
            ep.blocked_requests = int(body["blocked_requests"])
        ep.active_window = body.get("active_window", ep.active_window)
        ep.components = body.get("components", ep.components)

    policy_bundle, policy_version = _build_effective_policy_bundle(db)
    policy_update = None
    if policy_version != body.get("policy_version", ""):
        policy_update = policy_bundle
    ep.policy_version = policy_version

    # Check for pending commands
    pending_cmds = (
        db.query(DeviceCommand)
        .filter(DeviceCommand.device_id.in_([ep.id, hostname]), DeviceCommand.status == "pending")
        .all()
    )
    for c in pending_cmds:
        c.status = "sent"
        c.sent_at = now

    db.commit()

    return {
        "status": "ok",
        "deviceId": ep.id,
        "policyUpdate": policy_update,
        "commands": [c.to_dict() for c in pending_cmds],
    }


@router.post("/telemetry")
async def ingest_telemetry(
    req: Request,
    db: Session = Depends(get_db),
    agent_ctx: dict = Depends(require_agent_key),
):
    body = await req.json()
    batch = body.get("batch", [])
    hostname = body.get("hostname", "unknown")
    username = body.get("username", "unknown")

    if not isinstance(batch, list):
        raise HTTPException(status_code=400, detail="batch must be a list")

    ep = db.query(Endpoint).filter(Endpoint.hostname == hostname).first()
    if ep:
        ep.last_seen = datetime.now(timezone.utc)

    logs = []
    for item in batch:
        ts_str = item.get("timestamp")
        if ts_str:
            try:
                ts_dt = datetime.fromisoformat(ts_str.replace("Z", "+00:00"))
            except Exception:
                ts_dt = datetime.now(timezone.utc)
        else:
            ts_dt = datetime.now(timezone.utc)

        log_entry = ActivityLog(
            timestamp=ts_dt,
            username=username,
            hostname=hostname,
            app_name=item.get("app_name", ""),
            window_title=item.get("window_title", ""),
            url=item.get("url", ""),
            duration_seconds=int(item.get("duration_seconds", 0)),
        )
        logs.append(log_entry)

    if logs:
        db.add_all(logs)
        db.commit()

    return {"status": "success", "ingested": len(logs)}


# ─────────────────────────────────────────────────────────────────────────────
# INCIDENTS
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/incidents")
async def list_incidents(
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin", "manager", "analyst"])),
    limit: int = Query(100, ge=1, le=1000),
    severity: Optional[str] = None,
    username: Optional[str] = None,
    risk_min: Optional[int] = None,
    blocked: Optional[bool] = None,
):
    query = db.query(Incident).order_by(Incident.timestamp.desc())
    if severity:
        query = query.filter(Incident.severity == severity)
    if username:
        query = query.filter(Incident.username == username)
    if risk_min is not None:
        query = query.filter(Incident.risk_score >= risk_min)
    if blocked is not None:
        query = query.filter(Incident.blocked == blocked)

    total = query.count()
    incidents = query.limit(limit).all()
    inc_dicts = [inc.to_dict() for inc in incidents]
    return {
        "incidents": inc_dicts,
        "total": total,
    }


@router.get("/incidents/{incident_id}")
async def get_incident(
    incident_id: str,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin", "manager", "analyst"])),
):
    incident = db.query(Incident).filter(Incident.id == incident_id).first()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")
    return {"incident": incident.to_dict(), **incident.to_dict()}


@router.post("/incidents")
async def create_incident(
    inc_req: IncidentCreate,
    db: Session = Depends(get_db),
    user_or_agent: dict = Depends(require_agent_or_admin),
):
    safe_snippet = redact_text((inc_req.contentSnippet or "")[:512], inc_req.findings or [])
    incident = Incident(
        username=inc_req.username,
        hostname=inc_req.hostname,
        source=inc_req.source or "clipboard",
        destination=inc_req.destination or "",
        incident_type=inc_req.incidentType or "Generic",
        risk_score=inc_req.riskScore or 0,
        severity=inc_req.severity or "medium",
        findings=inc_req.findings or [],
        content_snippet=safe_snippet,
        blocked=inc_req.blocked or False,
    )
    db.add(incident)

    # Update endpoint stats
    ep = db.query(Endpoint).filter(Endpoint.hostname == inc_req.hostname).first()
    if ep:
        ep.incident_count = (ep.incident_count or 0) + 1
        if inc_req.blocked:
            ep.blocked_requests = (ep.blocked_requests or 0) + 1

    db.commit()
    db.refresh(incident)
    return {"incident": incident.to_dict(), **incident.to_dict()}


@router.patch("/incidents/{incident_id}")
async def update_incident(
    incident_id: str,
    inc_update: IncidentUpdate,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin", "manager", "analyst"])),
):
    incident = db.query(Incident).filter(Incident.id == incident_id).first()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")

    if inc_update.resolved is not None:
        incident.resolved = inc_update.resolved
    if inc_update.assignedTo is not None:
        incident.assigned_to = inc_update.assignedTo
    if inc_update.notes is not None:
        incident.notes = inc_update.notes
    if inc_update.severity is not None:
        incident.severity = inc_update.severity

    db.commit()
    return {"incident": incident.to_dict(), **incident.to_dict()}


# ─────────────────────────────────────────────────────────────────────────────
# POLICIES
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/policies")
async def list_policies(
    db: Session = Depends(get_db),
    user_or_agent: dict = Depends(require_agent_or_admin),
):
    policies = db.query(Policy).order_by(Policy.created_at.desc()).all()
    pol_dicts = [p.to_dict() for p in policies]
    return {
        "policies": pol_dicts,
        "total": len(pol_dicts),
    }


@router.get("/policies/{policy_id}")
async def get_policy(
    policy_id: str,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin", "manager", "analyst"])),
):
    policy = db.query(Policy).filter(Policy.id == policy_id).first()
    if not policy:
        raise HTTPException(status_code=404, detail="Policy not found")
    return {"policy": policy.to_dict(), **policy.to_dict()}


@router.post("/policies")
async def create_policy(
    pol_req: PolicyCreate,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin"])),
):
    policy = Policy(
        name=pol_req.name,
        description=pol_req.description or "",
        enabled=pol_req.enabled if pol_req.enabled is not None else True,
        block_threshold=pol_req.blockThreshold or 60,
        blocked_domains=pol_req.blockedDomains or [],
        blocked_processes=getattr(pol_req, "blockedProcesses", []),
        enforcement_level=pol_req.enforcementLevel or "warn",
        scope=pol_req.scope or "all",
        scope_values=pol_req.scopeValues or [],
        expression_rule=pol_req.expressionRule,
        created_by=current_user.get("username", "admin"),
    )
    db.add(policy)
    db.commit()
    db.refresh(policy)
    return {"policy": policy.to_dict(), **policy.to_dict()}


@router.patch("/policies/{policy_id}")
async def update_policy(
    policy_id: str,
    pol_update: PolicyUpdate,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin"])),
):
    policy = db.query(Policy).filter(Policy.id == policy_id).first()
    if not policy:
        raise HTTPException(status_code=404, detail="Policy not found")

    for field, val in pol_update.model_dump(exclude_unset=True).items():
        if field == "blockThreshold":
            setattr(policy, "block_threshold", val)
        elif field == "blockedDomains":
            setattr(policy, "blocked_domains", val)
        elif field == "blockedProcesses":
            setattr(policy, "blocked_processes", val)
        elif field == "enforcementLevel":
            setattr(policy, "enforcement_level", val)
        elif field == "scopeValues":
            setattr(policy, "scope_values", val)
        elif field == "expressionRule":
            setattr(policy, "expression_rule", val)
        else:
            setattr(policy, field, val)

    policy.updated_at = datetime.now(timezone.utc)
    db.commit()
    return {"policy": policy.to_dict(), **policy.to_dict()}


@router.delete("/policies/{policy_id}")
async def delete_policy(
    policy_id: str,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin"])),
):
    policy = db.query(Policy).filter(Policy.id == policy_id).first()
    if not policy:
        raise HTTPException(status_code=404, detail="Policy not found")
    db.delete(policy)
    db.commit()
    return {"message": "Policy deleted successfully", "ok": True}


# ─────────────────────────────────────────────────────────────────────────────
# SHADOW AI BLOCKER CATALOG
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/shadow-ai/catalog")
async def get_shadow_ai_catalog(
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin", "manager", "analyst"])),
):
    apps = db.query(ShadowAIApp).order_by(ShadowAIApp.name.asc()).all()
    if not apps:
        from app.core.db import DEFAULT_SHADOW_AI_CATALOG
        tenant = db.query(Tenant).first()
        for item in DEFAULT_SHADOW_AI_CATALOG:
            db.add(ShadowAIApp(tenant_id=tenant.id if tenant else None, **item))
        db.commit()
        apps = db.query(ShadowAIApp).order_by(ShadowAIApp.name.asc()).all()

    blocked_domains = sorted({
        d.lower()
        for a in apps
        if a.blocked
        for d in (a.domains or [])
        if d
    })
    return {
        "apps": [a.to_dict() for a in apps],
        "blockedDomains": blocked_domains,
        "total": len(apps),
    }


@router.post("/shadow-ai/toggle")
async def toggle_shadow_ai_app(
    req_body: ShadowAIToggleRequest,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin"])),
):
    app_row = db.query(ShadowAIApp).filter(ShadowAIApp.id == req_body.id).first()
    if not app_row:
        raise HTTPException(status_code=404, detail="Shadow AI catalog entry not found")

    app_row.blocked = bool(req_body.blocked)
    policy = db.query(Policy).filter(Policy.enabled == True).first()
    if policy:
        all_apps = db.query(ShadowAIApp).all()
        domains = set(policy.blocked_domains or [])
        procs = set(policy.blocked_processes or [])
        for d in (app_row.domains or []):
            if app_row.blocked:
                domains.add(d)
            else:
                domains.discard(d)
        for pr in (app_row.process_names or []):
            if app_row.blocked:
                procs.add(pr)
            else:
                procs.discard(pr)
        for other in all_apps:
            if other.blocked:
                domains.update(other.domains or [])
                procs.update(other.process_names or [])
        policy.blocked_domains = sorted(domains)
        policy.blocked_processes = sorted(procs)
        policy.updated_at = datetime.now(timezone.utc)

    db.add(AuditLog(
        actor_id=current_user.get("uid"),
        actor_email=current_user.get("sub"),
        action="shadow_ai.toggle",
        target_type="shadow_ai_app",
        target_id=app_row.id,
        detail={"name": app_row.name, "blocked": app_row.blocked},
        tenant_id=current_user.get("tenant_id"),
    ))
    db.commit()
    db.refresh(app_row)
    return {"app": app_row.to_dict(), "ok": True}


# ─────────────────────────────────────────────────────────────────────────────
# USERS
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/users")
async def list_users(
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin", "manager", "analyst"])),
):
    users = db.query(User).order_by(User.risk_score.desc()).all()
    user_dicts = [u.to_dict() for u in users]
    return {
        "users": user_dicts,
        "total": len(user_dicts),
    }


# ─────────────────────────────────────────────────────────────────────────────
# SCAN & DETECTION
# ─────────────────────────────────────────────────────────────────────────────

@router.post("/scan")
async def scan_content(
    req: Request,
    db: Session = Depends(get_db),
    agent_ctx: dict = Depends(require_agent_key),
):
    body = await req.json()
    content = body.get("content") or ""
    if not isinstance(content, str):
        raise HTTPException(status_code=400, detail="content must be a string")

    destination = body.get("destination") or ""
    source = body.get("source") or "clipboard"
    hostname = body.get("hostname") or "unknown"
    username = body.get("username") or "unknown"
    report = body.get("report", False)

    # Context override if present
    if "context" in body and isinstance(body["context"], dict):
        destination = body["context"].get("destination", destination)
        source = body["context"].get("source", source)

    shadow_apps = db.query(ShadowAIApp).filter(ShadowAIApp.blocked == True).all()
    extra_ai_domains = [d for a in shadow_apps for d in (a.domains or []) if d]

    result = scan_text(content, destination=destination, extra_ai_domains=extra_ai_domains)

    # Check active policy threshold
    active_policy = db.query(Policy).filter(Policy.enabled == True).first()
    threshold = active_policy.block_threshold if active_policy else 60
    blocked = result["riskScore"] >= threshold or bool(result["shadowAiDetected"] and active_policy and active_policy.enforcement_level == "block")

    created_incident = None
    # Inline reporting if requested and findings present
    if report and result["riskScore"] > 0:
        snippet = redact_text(content[:512], result["findings"])
        inc = Incident(
            username=username,
            hostname=hostname,
            source=source,
            destination=destination,
            incident_type="Shadow AI & DLP Alert" if result["shadowAiDetected"] else "Detected sensitive content",
            risk_score=result["riskScore"],
            severity=result["severity"],
            findings=result["findings"],
            content_snippet=snippet,
            blocked=blocked,
        )
        db.add(inc)

        # Update user risk metrics
        usr = db.query(User).filter(User.username == username).first()
        if usr:
            usr.incident_count = (usr.incident_count or 0) + 1
            usr.risk_score = min(100, (usr.risk_score or 0) + int(result["riskScore"] * 0.2))
            usr.last_incident_at = datetime.now(timezone.utc)

        # Update endpoint metrics
        ep = db.query(Endpoint).filter(Endpoint.hostname == hostname).first()
        if ep:
            ep.incident_count = (ep.incident_count or 0) + 1
            if blocked:
                ep.blocked_requests = (ep.blocked_requests or 0) + 1

        # Update matching Shadow AI app detection metrics
        dest_l = destination.lower()
        if dest_l:
            for a in shadow_apps:
                if any(d.lower() in dest_l for d in (a.domains or [])):
                    a.detections = (a.detections or 0) + 1
                    a.last_detected_at = datetime.now(timezone.utc)

        db.commit()
        db.refresh(inc)
        created_incident = inc.to_dict()

    resp = {
        "findings": result["findings"],
        "riskScore": result["riskScore"],
        "severity": result["severity"],
        "matchCount": result["matchCount"],
        "shadowAiDetected": result["shadowAiDetected"],
        "blocked": blocked,
        "threshold": threshold,
    }
    if created_incident:
        resp["incident"] = created_incident
    return resp


@router.get("/patterns")
async def get_patterns(
    user_or_agent: dict = Depends(require_agent_or_admin),
):
    return {
        "version": "2.0.0",
        "patterns": PATTERNS,
        "total": len(PATTERNS),
    }


# ─────────────────────────────────────────────────────────────────────────────
# FORENSICS
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/forensics/users/{username}/timeline")
async def user_timeline(
    username: str,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin", "manager", "analyst"])),
):
    rows = db.query(Incident).filter(Incident.username == username).order_by(Incident.timestamp.desc()).all()
    user = db.query(User).filter(User.username == username).first()
    max_user_risk = max((r.risk_score or 0 for r in rows), default=0)
    user_dict = user.to_dict() if user else {
        "id": f"usr_{username}",
        "username": username,
        "email": f"{username}@local",
        "role": "endpoint_user",
        "riskScore": max_user_risk,
        "createdAt": datetime.now(timezone.utc).isoformat(),
    }
    if "riskScore" not in user_dict:
        user_dict["riskScore"] = max_user_risk

    finding_counter: Counter[str] = Counter()
    dest_counter: Counter[str] = Counter()
    for r in rows:
        for f in r.findings or []:
            finding_counter[f.get("type", f.get("patternName", "?"))] += int(f.get("count", 1) or 1)
        if r.destination:
            dest_counter[r.destination] += 1

    blocked_count = sum(1 for r in rows if r.blocked)
    narrative = f"{username} has triggered {len(rows)} incidents. "
    if len(rows) == 0:
        narrative += "No sensitive data exposure detected."
    else:
        top_dest = dest_counter.most_common(1)
        top_find = finding_counter.most_common(1)
        narrative += f"Primary exposure risk is {top_find[0][0] if top_find else 'general data'} "
        narrative += f"flowing primarily to {top_dest[0][0] if top_dest and top_dest[0][0] else 'unknown destinations'}. "
        if blocked_count > 0:
            narrative += f"The gateway successfully blocked {blocked_count} of these attempts."
        else:
            narrative += "All incidents were logged but not blocked."

    return {
        "user": user_dict,
        "timeline": [r.to_dict() for r in rows],
        "summary": {
            "totalIncidents": len(rows),
            "blocked": blocked_count,
            "topFindings": finding_counter.most_common(5),
            "topDestinations": dest_counter.most_common(5),
            "narrative": narrative,
        },
    }


@router.get("/forensics/users/{username}/activity")
async def user_activity(
    username: str,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin", "manager", "analyst"])),
):
    user = db.query(User).filter(User.username == username).first()
    user_dict = user.to_dict() if user else {
        "id": f"usr_{username}",
        "username": username,
        "email": f"{username}@local",
        "role": "endpoint_user",
        "createdAt": datetime.now(timezone.utc).isoformat(),
    }

    activities = (
        db.query(ActivityLog)
        .filter(ActivityLog.username == username)
        .order_by(ActivityLog.timestamp.desc())
        .limit(500)
        .all()
    )
    return {
        "user": user_dict,
        "activities": [a.to_dict() for a in activities],
        "total": len(activities),
    }


@router.get("/forensics/correlate")
async def forensics_correlate(
    by: str = Query("destination"),
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin", "manager", "analyst"])),
):
    allowed_keys = {"destination", "user", "username", "hostname", "incidentType"}
    if by not in allowed_keys:
        raise HTTPException(status_code=400, detail=f"Invalid correlate key: {by}")

    incidents = db.query(Incident).all()
    grouped: Dict[str, List[dict]] = {}
    for inc in incidents:
        if by == "destination":
            key = inc.destination or "unknown"
        elif by in ("user", "username"):
            key = inc.username or "unknown"
        elif by == "hostname":
            key = inc.hostname or "unknown"
        else:
            key = inc.incident_type or "unknown"

        if key not in grouped:
            grouped[key] = []
        grouped[key].append(inc.to_dict())

    clusters = []
    for k, incs in grouped.items():
        cnt = len(incs)
        tot_risk = sum(int(i.get("riskScore") or 0) for i in incs)
        blocked_cnt = sum(1 for i in incs if i.get("blocked"))
        clusters.append({
            "key": k,
            "count": cnt,
            "incidents": incs,
            "blocked": blocked_cnt,
            "blockedCount": blocked_cnt,
            "totalRisk": tot_risk,
            "avgRisk": round(tot_risk / cnt, 1) if cnt else 0.0,
            "maxRisk": max((i.get("riskScore", 0) for i in incs), default=0),
        })
    clusters.sort(key=lambda x: x["count"], reverse=True)
    return {"clusters": clusters, "by": by}


# ─────────────────────────────────────────────────────────────────────────────
# REPORTS
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/reports/weekly-summary.pdf")
async def report_weekly_summary_pdf(
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin", "manager", "analyst"])),
):
    pdf_bytes = weekly_summary_pdf(db)
    return RawResponse(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": "inline; filename=weekly-summary.pdf"},
    )


@router.get("/reports/incidents.csv")
async def report_incidents_csv(
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin", "manager", "analyst"])),
):
    csv_text = incidents_csv(db)
    return RawResponse(
        content=csv_text,
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=incidents.csv"},
    )


@router.get("/reports/compliance.pdf")
async def report_compliance_pdf(
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin", "manager", "analyst"])),
):
    pdf_bytes = compliance_pdf(db)
    return RawResponse(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": "inline; filename=compliance.pdf"},
    )


# ─────────────────────────────────────────────────────────────────────────────
# API KEYS
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/api-keys")
async def list_api_keys(
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin"])),
):
    keys = db.query(ApiKey).order_by(ApiKey.created_at.desc()).all()
    return {"keys": [k.to_dict() for k in keys]}


@router.post("/api-keys", status_code=201)
async def create_api_key(
    req: Request,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin"])),
):
    body = await req.json()
    label = (body.get("label") or "").strip()
    if not label:
        raise HTTPException(status_code=400, detail="label required")

    raw = secrets.token_urlsafe(32)
    plaintext = f"sk_sentinel_{raw}"
    prefix = plaintext[:16]
    key_hash = bcrypt.hashpw(plaintext.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")

    model = ApiKey(
        label=label[:128],
        key_prefix=prefix,
        key_hash=key_hash,
        created_by=current_user.get("username", "admin"),
    )
    db.add(model)
    db.commit()
    db.refresh(model)

    res = model.to_dict()
    return {"key": res, "plaintextKey": plaintext}


@router.patch("/api-keys/{key_id}")
async def revoke_api_key(
    key_id: str,
    req: Request,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin"])),
):
    ak = db.query(ApiKey).filter(ApiKey.id == key_id).first()
    if not ak:
        raise HTTPException(status_code=404, detail="API Key not found")
    raw_body = await req.body()
    body = await req.json() if raw_body else {}
    if not body or body.get("action") == "revoke" or body.get("revoked") is True:
        ak.revoked = True
        db.commit()
    elif body.get("action") == "activate" or body.get("revoked") is False:
        ak.revoked = False
        db.commit()
    return {"key": ak.to_dict()}


@router.delete("/api-keys/{key_id}")
async def delete_api_key(
    key_id: str,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin"])),
):
    ak = db.query(ApiKey).filter(ApiKey.id == key_id).first()
    if not ak:
        raise HTTPException(status_code=404, detail="API Key not found")
    db.delete(ak)
    db.commit()
    return {"ok": True, "message": "Key deleted"}


# ─────────────────────────────────────────────────────────────────────────────
# AUDIT LOGS
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/audit")
async def list_audit_logs(
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin", "manager", "analyst"])),
    action: Optional[str] = None,
):
    query = db.query(AuditLog).order_by(AuditLog.timestamp.desc())
    if action:
        query = query.filter(AuditLog.action == action)
    logs = query.limit(100).all()
    log_dicts = [l.to_dict() for l in logs]
    return {
        "events": log_dicts,
        "logs": log_dicts,
        "total": len(log_dicts),
    }


# ─────────────────────────────────────────────────────────────────────────────
# MARKETPLACE
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/marketplace/status")
async def marketplace_status():
    return {
        "status": "operational",
        "services": {
            "core-api": "healthy",
            "content-scanning": "healthy",
            "browser-isolation": "healthy",
        },
    }


@router.get("/marketplace/sdk")
async def get_sdk_examples():
    return {
        "sdk": {
            "python": (
                "import requests\n\n"
                "headers = {'X-Sentinel-Agent-Key': 'YOUR_API_KEY'}\n"
                "res = requests.post(\n"
                "    'http://localhost:8000/api/sentinel/v1/scan',\n"
                "    headers=headers,\n"
                "    json={'content': 'API Secret AKIA123', 'destination': 'openai.com'}\n"
                ")\n"
                "print(res.json())"
            ),
            "go": (
                "package main\n"
                "import (\n"
                "\t\"bytes\"\n"
                "\t\"net/http\"\n"
                ")\n"
                "func main() {\n"
                "\turl := \"http://localhost:8000/api/sentinel/v1/scan\"\n"
                "\tpayload := []byte(`{\"content\":\"Secret data\",\"destination\":\"openai.com\"}`)\n"
                "\treq, _ := http.NewRequest(\"POST\", url, bytes.NewBuffer(payload))\n"
                "\treq.Header.Set(\"X-Sentinel-Agent-Key\", \"YOUR_API_KEY\")\n"
                "\treq.Header.Set(\"Content-Type\", \"application/json\")\n"
                "\thttp.DefaultClient.Do(req)\n"
                "}"
            ),
            "curl": (
                "curl -X POST http://localhost:8000/api/sentinel/v1/scan \\\n"
                "  -H 'X-Sentinel-Agent-Key: YOUR_API_KEY' \\\n"
                "  -H 'Content-Type: application/json' \\\n"
                "  -d '{\"content\":\"Secret data\",\"destination\":\"openai.com\"}'"
            ),
        }
    }


@router.get("/marketplace/usage")
async def get_api_usage_analytics(
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin", "manager", "analyst"])),
):
    incidents = db.query(Incident).all()
    domain_counts: Counter[str] = Counter()
    for inc in incidents:
        if inc.destination:
            domain_counts[inc.destination] += 1
    return {
        "totalScans": len(incidents),
        "totalIncidentsBlocked": sum(1 for i in incidents if i.blocked),
        "usageByDomain": [{"domain": d, "requests": c} for d, c in domain_counts.most_common(10)],
    }

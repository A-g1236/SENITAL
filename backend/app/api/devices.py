"""Device management API — heartbeat, commands, bulk ops, detail views.

This is the central management API for the Sentinel endpoint fleet. It provides:
  - POST /heartbeat      — agent heartbeat with metrics & health
  - GET  /devices        — paginated, filterable device list
  - GET  /devices/<id>   — single device detail with metrics history
  - POST /devices/<id>/command — send remote command to device
  - POST /devices/bulk-command — send command to multiple devices
  - DELETE /devices/<id> — remove device from fleet
  - GET  /devices/stats  — fleet-wide device statistics
"""
from __future__ import annotations

from datetime import datetime, timezone

from flask import Blueprint, current_app, g, jsonify, request
from sqlalchemy import select, func, desc, or_

from ..auth import require_agent_key, require_session
from ..models.db import get_session
from ..models.entities import Endpoint, Incident, Policy, DeviceCommand as DeviceCommandModel
from ..services import audit

bp = Blueprint("devices", __name__)

def _build_effective_policy_bundle(db):
    stmt = select(Policy).where(Policy.enabled == True)
    if g.tenant_id:
        stmt = stmt.where(Policy.tenant_id == g.tenant_id)
    policies = db.scalars(stmt).all()
    if not policies:
        return [], "none"

    latest_updated = max((p.updated_at for p in policies if p.updated_at), default=datetime.now(timezone.utc))
    version = f"{latest_updated.isoformat()}-{len(policies)}"
    return [p.to_dict() for p in policies], version


# ═══════════════════════════════════════════════════════════════
# HEARTBEAT — called by agent every N seconds
# ═══════════════════════════════════════════════════════════════
@bp.post("/heartbeat")
@require_agent_key
def heartbeat():
    body = request.get_json(silent=True) or {}
    hostname = body.get("hostname", "")
    if not hostname:
        return jsonify({"detail": "hostname required"}), 400

    db = get_session()
    device_id = body.get("device_id", "")

    stmt = select(Endpoint)
    if device_id:
        stmt = stmt.where(Endpoint.id == device_id)
    else:
        stmt = stmt.where(Endpoint.hostname == hostname)
    if g.tenant_id:
        stmt = stmt.where(Endpoint.tenant_id == g.tenant_id)
    ep = db.scalar(stmt)

    if ep is None and device_id:
        stmt = select(Endpoint).where(Endpoint.hostname == hostname)
        if g.tenant_id:
            stmt = stmt.where(Endpoint.tenant_id == g.tenant_id)
        ep = db.scalar(stmt)

    now = datetime.now(timezone.utc)

    if ep is None:
        endpoint_args = {
            "hostname": hostname,
            "username": body.get("username", "unknown"),
            "os": body.get("platform_name", "unknown"),
            "os_version": body.get("os_version", ""),
            "agent_version": body.get("agent_version", "1.0.0"),
            "ip_address": body.get("ip_address", request.remote_addr or ""),
            "mac_address": body.get("mac_address", ""),
            "architecture": body.get("architecture", ""),
            "cpu_usage": body.get("cpu_usage", 0.0),
            "memory_usage": body.get("memory_usage", 0.0),
            "disk_usage": body.get("disk_usage", 0.0),
            "network_bytes_sent": body.get("network_bytes_sent", 0),
            "uptime_seconds": body.get("uptime_seconds", 0),
            "active_window": body.get("active_window", ""),
            "policy_version": body.get("policy_version", ""),
            "components": body.get("components", {}),
            "tenant_id": g.tenant_id,
        }
        if device_id:
            endpoint_args["id"] = device_id
        ep = Endpoint(**endpoint_args)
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
        ep.cpu_usage = body.get("cpu_usage", ep.cpu_usage)
        ep.memory_usage = body.get("memory_usage", ep.memory_usage)
        ep.disk_usage = body.get("disk_usage", ep.disk_usage)
        ep.network_bytes_sent = body.get("network_bytes_sent", ep.network_bytes_sent)
        ep.network_bytes_received = body.get("network_bytes_received", ep.network_bytes_received)
        ep.uptime_seconds = body.get("uptime_seconds", ep.uptime_seconds)
        ep.active_window = body.get("active_window", ep.active_window)
        ep.components = body.get("components", ep.components)

    policy_bundle, policy_version = _build_effective_policy_bundle(db)
    policy_update = None
    if policy_bundle and policy_version != body.get("policy_version", ""):
        policy_update = policy_bundle
    ep.policy_version = policy_version

    db.commit()

    # Collect pending commands for this device
    cmd_stmt = (
        select(DeviceCommandModel)
        .where(DeviceCommandModel.device_id == ep.id)
        .where(DeviceCommandModel.status == "pending")
        .order_by(DeviceCommandModel.created_at)
    )
    pending_cmds = db.scalars(cmd_stmt).all()
    commands = []
    for cmd in pending_cmds:
        commands.append(cmd.to_dict())
        cmd.status = "sent"
        cmd.sent_at = now
    db.commit()

    return jsonify({
        "status": "ok",
        "deviceId": ep.id,
        "commands": commands,
        "policyUpdate": policy_update,
    })


# ═══════════════════════════════════════════════════════════════
# DEVICE LIST — paginated, filterable
# ═══════════════════════════════════════════════════════════════
@bp.get("/devices")
@require_session
def list_devices():
    db = get_session()
    stmt = select(Endpoint).order_by(desc(Endpoint.last_seen))
    if g.tenant_id:
        stmt = stmt.where(Endpoint.tenant_id == g.tenant_id)

    # Filters
    status_filter = request.args.get("status", "all")
    platform_filter = request.args.get("platform", "all")
    search = request.args.get("search", "").strip()

    if search:
        stmt = stmt.where(
            or_(
                Endpoint.hostname.ilike(f"%{search}%"),
                Endpoint.username.ilike(f"%{search}%"),
                Endpoint.ip_address.ilike(f"%{search}%"),
            )
        )
    if platform_filter != "all":
        stmt = stmt.where(Endpoint.os == platform_filter)

    rows = db.scalars(stmt).all()

    # Status filter (computed, not stored)
    if status_filter != "all":
        rows = [r for r in rows if r.computed_status() == status_filter]

    # Pagination
    page = int(request.args.get("page", 0))
    page_size = min(int(request.args.get("pageSize", 50)), 200)
    total = len(rows)
    paginated = rows[page * page_size : (page + 1) * page_size]

    return jsonify({
        "devices": [d.to_dict() for d in paginated],
        "total": total,
        "page": page,
        "pageSize": page_size,
    })


# ═══════════════════════════════════════════════════════════════
# CREATE / SIMULATE DEVICE
# ═══════════════════════════════════════════════════════════════
@bp.post("/devices")
@require_session
def create_device():
    body = request.get_json(silent=True) or {}
    hostname = body.get("hostname", "")
    if not hostname:
        return jsonify({"detail": "hostname required"}), 400

    db = get_session()
    
    # Check if duplicate hostname exists for this tenant
    stmt = select(Endpoint).where(Endpoint.hostname == hostname)
    if g.tenant_id:
        stmt = stmt.where(Endpoint.tenant_id == g.tenant_id)
    existing = db.scalar(stmt)
    if existing:
        return jsonify({"detail": f"Device with hostname '{hostname}' already exists"}), 400

    import uuid
    import random
    
    device_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc)
    
    ep = Endpoint(
        id=device_id,
        hostname=hostname,
        username=body.get("username", "simulated.user"),
        os=body.get("os", "windows"),
        os_version=body.get("os_version", "10.0.19045"),
        agent_version=body.get("agent_version", "1.2.0"),
        ip_address=body.get("ip_address", "192.168.1.100"),
        mac_address=body.get("mac_address", "00:1A:2B:3C:4D:5E"),
        architecture=body.get("architecture", "x86_64"),
        cpu_usage=float(body.get("cpu_usage", random.randint(5, 25))),
        memory_usage=float(body.get("memory_usage", random.randint(30, 60))),
        disk_usage=float(body.get("disk_usage", random.randint(20, 80))),
        network_bytes_sent=random.randint(1024 * 1024, 1024 * 1024 * 50),
        network_bytes_received=random.randint(1024 * 1024, 1024 * 1024 * 150),
        uptime_seconds=random.randint(3600, 86400 * 5),
        active_window="Browser",
        policy_version="default",
        components={
            "local_scanning": {"name": "local_scanning", "status": "healthy"},
            "network_monitor": {"name": "network_monitor", "status": "healthy"},
            "process_shield": {"name": "process_shield", "status": "healthy"},
        },
        tenant_id=g.tenant_id,
        last_seen=now,
    )
    db.add(ep)
    db.commit()
    
    audit.record(
        action="device.simulate_enroll",
        target_type="endpoint",
        target_id=device_id,
        detail=f"Simulated enrollment for endpoint {hostname}",
    )
    
    return jsonify({"status": "ok", "device": ep.to_dict()}), 201


# ═══════════════════════════════════════════════════════════════
# DEVICE DETAIL
# ═══════════════════════════════════════════════════════════════
@bp.get("/devices/<device_id>")
@require_session
def get_device(device_id: str):
    db = get_session()
    ep = db.get(Endpoint, device_id)
    if not ep:
        return jsonify({"detail": "Device not found"}), 404

    # Get recent incidents for this device
    inc_stmt = (
        select(Incident)
        .where(Incident.hostname == ep.hostname)
        .order_by(desc(Incident.timestamp))
        .limit(20)
    )
    if g.tenant_id:
        inc_stmt = inc_stmt.where(Incident.tenant_id == g.tenant_id)
    incidents = db.scalars(inc_stmt).all()

    # Get recent commands
    cmd_stmt = (
        select(DeviceCommandModel)
        .where(DeviceCommandModel.device_id == device_id)
        .order_by(desc(DeviceCommandModel.created_at))
        .limit(20)
    )
    commands = db.scalars(cmd_stmt).all()

    return jsonify({
        "device": ep.to_dict(),
        "recentIncidents": [i.to_dict() for i in incidents],
        "recentCommands": [c.to_dict() for c in commands],
    })


# ═══════════════════════════════════════════════════════════════
# SEND COMMAND TO DEVICE
# ═══════════════════════════════════════════════════════════════
@bp.post("/devices/<device_id>/command")
@require_session
def send_command(device_id: str):
    db = get_session()
    ep = db.get(Endpoint, device_id)
    if not ep:
        return jsonify({"detail": "Device not found"}), 404

    body = request.get_json(silent=True) or {}
    cmd_type = body.get("type", "")
    if not cmd_type:
        return jsonify({"detail": "command type required"}), 400

    cmd = DeviceCommandModel(
        device_id=device_id,
        command_type=cmd_type,
        payload=body.get("payload", {}),
        issued_by=getattr(g, "user_email", "admin"),
        tenant_id=g.tenant_id,
    )
    db.add(cmd)
    db.commit()

    return jsonify({"command": cmd.to_dict()}), 201

# ═══════════════════════════════════════════════════════════════
# INTERACTIVE REMOTE DESKTOP (STREAMING & INPUT)
# ═══════════════════════════════════════════════════════════════
# In-memory cache for the latest screen frames
_FRAME_CACHE = {}

@bp.post("/devices/<device_id>/stream")
@require_agent_key
def post_stream_frame(device_id: str):
    """Agent POSTs the latest base64 JPEG frame here."""
    body = request.get_json(silent=True) or {}
    frame = body.get("frame")
    if not frame:
        return jsonify({"detail": "frame required"}), 400
    
    _FRAME_CACHE[device_id] = {
        "frame": frame,
        "timestamp": datetime.now(timezone.utc).isoformat()
    }
    return jsonify({"status": "ok"}), 200

@bp.get("/devices/<device_id>/stream")
@require_session
def get_stream_frame(device_id: str):
    """Dashboard polls this to get the latest frame."""
    data = _FRAME_CACHE.get(device_id)
    if not data:
        return jsonify({"detail": "No active stream"}), 404
    return jsonify(data)

@bp.post("/devices/<device_id>/input")
@require_session
def send_remote_input(device_id: str):
    """Dashboard POSTs mouse/keyboard events to be forwarded to agent."""
    db = get_session()
    ep = db.get(Endpoint, device_id)
    if not ep:
        return jsonify({"detail": "Device not found"}), 404

    body = request.get_json(silent=True) or {}
    # Payload format: {"events": [{"type": "mousemove", "x": 100, "y": 200}]}
    
    cmd = DeviceCommandModel(
        device_id=device_id,
        command_type="remote_input",
        payload=body,
        issued_by=getattr(g, "user_email", "admin"),
        tenant_id=g.tenant_id,
    )
    db.add(cmd)
    db.commit()

    return jsonify({"command": cmd.to_dict()}), 201


@bp.put("/devices/<device_id>/policy")
@require_session
def assign_policy(device_id: str):
    body = request.get_json(silent=True) or {}
    policy_id = body.get("policyId") or body.get("policy_id")
    if not policy_id:
        return jsonify({"detail": "policyId is required"}), 400

    db = get_session()
    ep = db.get(Endpoint, device_id)
    if not ep:
        return jsonify({"detail": "Device not found"}), 404
    if g.tenant_id and ep.tenant_id != g.tenant_id:
        return jsonify({"detail": "Device not found"}), 404

    stmt = select(Policy).where(Policy.id == policy_id)
    if g.tenant_id:
        stmt = stmt.where(Policy.tenant_id == g.tenant_id)
    policy = db.scalar(stmt)
    if not policy:
        return jsonify({"detail": "Policy not found"}), 404

    ep.policy_id = policy.id
    ep.policy_version = policy.updated_at.isoformat() if policy.updated_at else ""
    db.commit()

    audit.record(
        "device.assign_policy",
        target_type="endpoint",
        target_id=device_id,
        detail={"policyId": policy.id},
    )

    return jsonify({"device": ep.to_dict()})




# ═══════════════════════════════════════════════════════════════
# BULK COMMAND
# ═══════════════════════════════════════════════════════════════
@bp.post("/devices/bulk-command")
@require_session
def bulk_command():
    body = request.get_json(silent=True) or {}
    device_ids = body.get("deviceIds", [])
    cmd_type = body.get("type", "")
    if not cmd_type or not device_ids:
        return jsonify({"detail": "type and deviceIds required"}), 400

    db = get_session()
    created = []
    for did in device_ids:
        cmd = DeviceCommandModel(
            device_id=did,
            command_type=cmd_type,
            payload=body.get("payload", {}),
            issued_by=getattr(g, "user_email", "admin"),
            tenant_id=g.tenant_id,
        )
        db.add(cmd)
        created.append(cmd)
    db.commit()

    return jsonify({"commands": [c.to_dict() for c in created]}), 201


# ═══════════════════════════════════════════════════════════════
# DELETE DEVICE
# ═══════════════════════════════════════════════════════════════
@bp.delete("/devices/<device_id>")
@require_session
def delete_device(device_id: str):
    db = get_session()
    ep = db.get(Endpoint, device_id)
    if not ep:
        return jsonify({"detail": "Device not found"}), 404
    db.delete(ep)
    db.commit()
    return jsonify({"status": "deleted"}), 200


# ═══════════════════════════════════════════════════════════════
# FLEET STATISTICS
# ═══════════════════════════════════════════════════════════════
@bp.get("/devices/stats")
@require_session
def device_stats():
    db = get_session()
    stmt = select(Endpoint)
    if g.tenant_id:
        stmt = stmt.where(Endpoint.tenant_id == g.tenant_id)
    all_devices = db.scalars(stmt).all()

    total = len(all_devices)
    online = sum(1 for d in all_devices if d.computed_status() == "online")
    stale = sum(1 for d in all_devices if d.computed_status() == "stale")
    offline = total - online - stale

    by_platform = {}
    for d in all_devices:
        by_platform[d.os] = by_platform.get(d.os, 0) + 1

    avg_cpu = sum(d.cpu_usage or 0 for d in all_devices) / max(total, 1)
    avg_mem = sum(d.memory_usage or 0 for d in all_devices) / max(total, 1)
    total_incidents = sum(d.incident_count or 0 for d in all_devices)

    return jsonify({
        "total": total,
        "online": online,
        "stale": stale,
        "offline": offline,
        "byPlatform": [{"platform": k, "count": v} for k, v in by_platform.items()],
        "avgCpu": round(avg_cpu, 1),
        "avgMemory": round(avg_mem, 1),
        "totalIncidents": total_incidents,
    })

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
from ..models.entities import Endpoint, Incident, DeviceCommand as DeviceCommandModel

bp = Blueprint("devices", __name__)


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

    # Upsert endpoint
    stmt = select(Endpoint).where(Endpoint.hostname == hostname)
    if g.tenant_id:
        stmt = stmt.where(Endpoint.tenant_id == g.tenant_id)
    ep = db.scalar(stmt)

    now = datetime.now(timezone.utc)

    if ep is None:
        ep = Endpoint(
            hostname=hostname,
            username=body.get("username", "unknown"),
            os=body.get("platform_name", "unknown"),
            os_version=body.get("os_version", ""),
            agent_version=body.get("agent_version", "1.0.0"),
            ip_address=body.get("ip_address", request.remote_addr or ""),
            mac_address=body.get("mac_address", ""),
            architecture=body.get("architecture", ""),
            cpu_usage=body.get("cpu_usage", 0.0),
            memory_usage=body.get("memory_usage", 0.0),
            disk_usage=body.get("disk_usage", 0.0),
            network_bytes_sent=body.get("network_bytes_sent", 0),
            network_bytes_received=body.get("network_bytes_received", 0),
            uptime_seconds=body.get("uptime_seconds", 0),
            policy_version=body.get("policy_version", ""),
            components=body.get("components", {}),
            tenant_id=g.tenant_id,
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
        ep.cpu_usage = body.get("cpu_usage", ep.cpu_usage)
        ep.memory_usage = body.get("memory_usage", ep.memory_usage)
        ep.disk_usage = body.get("disk_usage", ep.disk_usage)
        ep.network_bytes_sent = body.get("network_bytes_sent", ep.network_bytes_sent)
        ep.network_bytes_received = body.get("network_bytes_received", ep.network_bytes_received)
        ep.uptime_seconds = body.get("uptime_seconds", ep.uptime_seconds)
        ep.policy_version = body.get("policy_version", ep.policy_version)
        ep.components = body.get("components", ep.components)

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
        "policyUpdate": None,  # TODO: compare policy versions and push updates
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

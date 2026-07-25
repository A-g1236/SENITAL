from __future__ import annotations

from datetime import datetime, timezone

from flask import Blueprint, jsonify, request, g
from sqlalchemy import select, desc

from ..auth import require_agent_key, require_session
from ..models.db import get_session
from ..models.entities import Endpoint, Incident, DeviceCommand
from ..services import audit

bp = Blueprint("incidents", __name__)


@bp.get("/incidents")
@require_session
def list_incidents():
    db = get_session()
    limit = min(int(request.args.get("limit", 50)), 500)
    risk_min = int(request.args.get("risk_min", 0))
    blocked = request.args.get("blocked")
    q = select(Incident).order_by(desc(Incident.timestamp)).limit(limit)
    if risk_min:
        q = q.where(Incident.risk_score >= risk_min)
    if blocked is not None:
        q = q.where(Incident.blocked.is_(blocked.lower() == "true"))
    if g.tenant_id:
        q = q.where(Incident.tenant_id == g.tenant_id)
    rows = db.scalars(q).all()
    total = db.scalar(select(Incident).with_only_columns(Incident.id).order_by(None))
    return jsonify({"incidents": [i.to_dict() for i in rows], "total": len(rows)})


@bp.post("/incidents")
@require_agent_key
def create_incident():
    body = request.get_json(silent=True) or {}
    hostname = body.get("hostname", "")
    username = body.get("username", "")
    if not hostname or not username:
        return jsonify({"detail": "hostname and username are required"}), 400

    timestamp = None
    if body.get("timestamp"):
        try:
            timestamp = datetime.fromisoformat(body["timestamp"])
        except ValueError:
            timestamp = None
    if timestamp is None:
        timestamp = datetime.now(timezone.utc)

    details = body.get("details", {})
    findings = details if isinstance(details, list) else [details] if details else []

    incident = Incident(
        timestamp=timestamp,
        username=username,
        hostname=hostname,
        source=body.get("category", "agent"),
        destination=body.get("destination", ""),
        incident_type=body.get("title", "Agent-reported incident"),
        risk_score=int(body.get("riskScore", 0)),
        severity=body.get("severity", "medium"),
        findings=findings,
        content_snippet=body.get("description", "")[:512],
        blocked=bool(body.get("blocked", False)),
        tenant_id=g.tenant_id,
    )
    db = get_session()
    db.add(incident)

    stmt_ep = select(Endpoint).where(Endpoint.hostname == hostname)
    if g.tenant_id:
        stmt_ep = stmt_ep.where(Endpoint.tenant_id == g.tenant_id)
    ep = db.scalar(stmt_ep)
    if ep is None:
        ep = Endpoint(
            hostname=hostname,
            username=username,
            os=body.get("os", "unknown"),
            os_version=body.get("osVersion", ""),
            agent_version=body.get("agentVersion", "1.0.0"),
            ip_address=request.remote_addr or "",
            tenant_id=g.tenant_id,
        )
        db.add(ep)

    ep.last_seen = timestamp
    ep.incident_count = (ep.incident_count or 0) + 1
    
    # Dynamic Zero Trust Score & Auto-Quarantine
    if incident.risk_score > 0:
        reduction = max(1, min(incident.risk_score // 10, 20))
        ep.trust_score = max(0, ep.trust_score - reduction)
        
        if ep.trust_score < 50:
            stmt_cmd = select(DeviceCommand).where(
                DeviceCommand.device_id == ep.id,
                DeviceCommand.command_type == "isolate_network",
                DeviceCommand.status.in_(["pending", "sent"])
            )
            existing_iso = db.scalar(stmt_cmd)
            if not existing_iso:
                auto_cmd = DeviceCommand(
                    device_id=ep.id,
                    command_type="isolate_network",
                    issued_by="System (Auto-Quarantine)",
                    tenant_id=g.tenant_id
                )
                db.add(auto_cmd)
                audit.record(
                    "autonomous.quarantine", 
                    target_type="endpoint", 
                    target_id=ep.id, 
                    detail={"reason": f"Trust score fell to {ep.trust_score}"}
                )

    db.commit()
    audit.record(
        "incident.create",
        target_type="incident",
        target_id=incident.id,
        detail={
            "hostname": hostname,
            "username": username,
            "riskScore": incident.risk_score,
            "blocked": incident.blocked,
        },
    )

    return jsonify({"incident": incident.to_dict()}), 201


@bp.get("/incidents/<incident_id>")
@require_session
def get_incident(incident_id: str):
    db = get_session()
    stmt = select(Incident).where(Incident.id == incident_id)
    if g.tenant_id:
        stmt = stmt.where(Incident.tenant_id == g.tenant_id)
    incident = db.scalar(stmt)
    if not incident:
        return jsonify({"detail": "Not found"}), 404
    return jsonify({"incident": incident.to_dict()})


@bp.patch("/incidents/<incident_id>")
@require_session
def update_incident(incident_id: str):
    db = get_session()
    stmt = select(Incident).where(Incident.id == incident_id)
    if g.tenant_id:
        stmt = stmt.where(Incident.tenant_id == g.tenant_id)
    incident = db.scalar(stmt)
    if not incident:
        return jsonify({"detail": "Not found"}), 404
    body = request.get_json(silent=True) or {}
    if "resolved" in body:
        incident.resolved = bool(body["resolved"])
    if "notes" in body:
        incident.notes = str(body["notes"])[:2000]
    db.commit()
    audit.record(
        "incident.update",
        target_type="incident",
        target_id=incident.id,
        detail={k: body[k] for k in body if k in {"resolved", "notes"}},
    )
    return jsonify({"incident": incident.to_dict()})

from __future__ import annotations

from flask import Blueprint, jsonify, request, g
from sqlalchemy import select, desc

from ..auth import require_session
from ..models.db import get_session
from ..models.entities import Incident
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

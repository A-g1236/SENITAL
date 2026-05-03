from __future__ import annotations

from flask import Blueprint, jsonify, request
from sqlalchemy import desc, select

from ..auth import require_session
from ..models.db import get_session
from ..models.entities import AuditLog

bp = Blueprint("audit", __name__)


@bp.get("/audit")
@require_session
def list_audit():
    db = get_session()
    limit = min(int(request.args.get("limit", 100)), 500)
    action = request.args.get("action")
    actor = request.args.get("actor")
    q = select(AuditLog).order_by(desc(AuditLog.timestamp)).limit(limit)
    if action:
        q = q.where(AuditLog.action == action)
    if actor:
        q = q.where(AuditLog.actor_email == actor)
    rows = db.scalars(q).all()
    return jsonify({"events": [r.to_dict() for r in rows]})

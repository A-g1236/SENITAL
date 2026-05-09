from __future__ import annotations

from flask import Blueprint, jsonify, request, g
from sqlalchemy import select, desc

from ..auth import require_session_or_agent_key, require_session
from ..models.db import get_session
from ..models.entities import Policy
from ..services import audit

bp = Blueprint("policies", __name__)


@bp.get("/policies")
@require_session_or_agent_key
def list_policies():
    db = get_session()
    stmt = select(Policy).order_by(desc(Policy.updated_at))
    if g.tenant_id:
        stmt = stmt.where(Policy.tenant_id == g.tenant_id)
    rows = db.scalars(stmt).all()
    return jsonify({"policies": [p.to_dict() for p in rows]})


@bp.post("/policies")
@require_session
def create_policy():
    body = request.get_json(silent=True) or {}
    if not body.get("name"):
        return jsonify({"detail": "name is required"}), 400
    db = get_session()
    p = Policy(
        name=body["name"][:128],
        description=body.get("description", "")[:2000],
        enabled=bool(body.get("enabled", True)),
        block_threshold=int(body.get("blockThreshold", 60)),
        blocked_domains=list(body.get("blockedDomains", [])),
        enforcement_level=body.get("enforcementLevel", "warn"),
        scope=body.get("scope", "all"),
        scope_values=list(body.get("scopeValues", [])),
        expression_rule=body.get("expressionRule"),
        tenant_id=g.tenant_id,
    )
    db.add(p)
    db.commit()
    audit.record("policy.create", target_type="policy", target_id=p.id, detail={"name": p.name})
    return jsonify({"policy": p.to_dict()}), 201


@bp.patch("/policies/<policy_id>")
@require_session
def update_policy(policy_id: str):
    db = get_session()
    stmt = select(Policy).where(Policy.id == policy_id)
    if g.tenant_id:
        stmt = stmt.where(Policy.tenant_id == g.tenant_id)
    p = db.scalar(stmt)
    if not p:
        return jsonify({"detail": "Not found"}), 404
    body = request.get_json(silent=True) or {}
    for key, attr in (
        ("name", "name"),
        ("description", "description"),
        ("enabled", "enabled"),
        ("blockThreshold", "block_threshold"),
        ("blockedDomains", "blocked_domains"),
        ("enforcementLevel", "enforcement_level"),
        ("scope", "scope"),
        ("scopeValues", "scope_values"),
        ("expressionRule", "expression_rule"),
    ):
        if key in body:
            setattr(p, attr, body[key])
    db.commit()
    audit.record(
        "policy.update",
        target_type="policy",
        target_id=p.id,
        detail={k: body[k] for k in body if k in {"enabled", "blockThreshold", "enforcementLevel"}},
    )
    return jsonify({"policy": p.to_dict()})


@bp.delete("/policies/<policy_id>")
@require_session
def delete_policy(policy_id: str):
    db = get_session()
    stmt = select(Policy).where(Policy.id == policy_id)
    if g.tenant_id:
        stmt = stmt.where(Policy.tenant_id == g.tenant_id)
    p = db.scalar(stmt)
    if not p:
        return jsonify({"detail": "Not found"}), 404
    name = p.name
    db.delete(p)
    db.commit()
    audit.record("policy.delete", target_type="policy", target_id=policy_id, detail={"name": name})
    return jsonify({"ok": True})

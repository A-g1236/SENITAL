from __future__ import annotations

from flask import Blueprint, g, jsonify, request
from sqlalchemy import desc, select

from ..auth import require_session
from ..models.db import get_session
from ..models.entities import ApiKey
from ..services import api_keys as keys, audit

bp = Blueprint("api_keys", __name__)


@bp.get("/api-keys")
@require_session
def list_keys():
    db = get_session()
    rows = db.scalars(select(ApiKey).order_by(desc(ApiKey.created_at))).all()
    return jsonify({"keys": [k.to_dict() for k in rows]})


@bp.post("/api-keys")
@require_session
def create_key():
    body = request.get_json(silent=True) or {}
    label = (body.get("label") or "").strip()
    if not label:
        return jsonify({"detail": "label required"}), 400
    model, plaintext = keys.issue(label, created_by=getattr(g, "user_id", None))
    audit.record("apikey.create", target_type="api_key", target_id=model.id, detail={"label": label})
    payload = model.to_dict()
    payload["plaintextKey"] = plaintext  # shown ONCE
    return jsonify({"key": payload}), 201


@bp.patch("/api-keys/<key_id>")
@require_session
def revoke_key(key_id: str):
    db = get_session()
    ak = db.get(ApiKey, key_id)
    if not ak:
        return jsonify({"detail": "Not found"}), 404
    body = request.get_json(silent=True) or {}
    if body.get("action") == "revoke":
        ak.revoked = True
        db.commit()
        audit.record("apikey.revoke", target_type="api_key", target_id=key_id)
    return jsonify({"key": ak.to_dict()})


@bp.delete("/api-keys/<key_id>")
@require_session
def delete_key(key_id: str):
    db = get_session()
    ak = db.get(ApiKey, key_id)
    if not ak:
        return jsonify({"detail": "Not found"}), 404
    db.delete(ak)
    db.commit()
    audit.record("apikey.delete", target_type="api_key", target_id=key_id)
    return jsonify({"ok": True})

"""API routes for launching remote browser isolation sessions."""
from __future__ import annotations

from flask import Blueprint, jsonify, request, g
from sqlalchemy import select
from ..auth import require_session
from ..services.browser_isolation import BrowserIsolationManager, start_isolated_session
from ..models.db import get_session
from ..models.entities import BrowserSession

bp = Blueprint("browser_isolation", __name__)

@bp.post("/browser-isolation/session")
@require_session
def launch_session():
    body = request.get_json(silent=True) or {}
    url = body.get("url")
    if not url:
        return jsonify({"detail": "url is required"}), 400

    session = start_isolated_session(
        user_id=g.user_id,
        target_url=url,
        tenant_id=g.tenant_id
    )
    return jsonify({"session": session}), 201

@bp.get("/browser-isolation/sessions/<session_id>")
@require_session
def get_session_info(session_id: str):
    db = get_session()
    stmt = select(BrowserSession).where(BrowserSession.id == session_id)
    if g.tenant_id:
        stmt = stmt.where(BrowserSession.tenant_id == g.tenant_id)
    session = db.scalar(stmt)
    if not session:
        return jsonify({"detail": "Not found"}), 404
    return jsonify({"session": session.to_dict()})

@bp.delete("/browser-isolation/sessions/<session_id>")
@require_session
def terminate_session_api(session_id: str):
    manager = BrowserIsolationManager(g.tenant_id)
    if manager.terminate_session(session_id):
        return jsonify({"ok": True})
    return jsonify({"detail": "Not found or already terminated"}), 404

@bp.post("/browser-isolation/sessions/<session_id>/telemetry")
@require_session
def log_telemetry(session_id: str):
    body = request.get_json(silent=True) or {}
    event_type = body.get("event")
    if not event_type:
        return jsonify({"detail": "event type is required"}), 400

    manager = BrowserIsolationManager(g.tenant_id)
    if manager.log_event(session_id, event_type, body.get("details")):
        return jsonify({"ok": True}), 201
    return jsonify({"detail": "Session not found"}), 404

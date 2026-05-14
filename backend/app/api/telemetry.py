from __future__ import annotations

import datetime
from flask import Blueprint, current_app, g, jsonify, request
from sqlalchemy import select

from ..auth import require_agent_key
from ..models.db import get_session
from ..models.entities import ActivityLog, Endpoint, User

bp = Blueprint("telemetry", __name__)

@bp.post("/telemetry")
@require_agent_key
def ingest_telemetry():
    """Ingest batched telemetry from agents (e.g. active window tracking)."""
    body = request.get_json(silent=True) or {}
    batch = body.get("batch", [])
    hostname = body.get("hostname", "unknown")
    username = body.get("username", "unknown")
    
    if not isinstance(batch, list):
        return jsonify({"detail": "batch must be a list"}), 400

    db = get_session()
    
    # Update endpoint last_seen
    stmt_ep = select(Endpoint).where(Endpoint.hostname == hostname)
    if g.tenant_id:
        stmt_ep = stmt_ep.where(Endpoint.tenant_id == g.tenant_id)
    ep = db.scalar(stmt_ep)
    if ep:
        ep.last_seen = datetime.datetime.now(datetime.timezone.utc)
        
    logs = []
    for item in batch:
        # Validate item
        app_name = item.get("app_name", "")
        window_title = item.get("window_title", "")
        url = item.get("url", "")
        duration = int(item.get("duration_seconds", 0))
        
        # We allow an explicit timestamp if provided, else use current time
        ts = item.get("timestamp")
        if ts:
            try:
                # Basic ISO format parsing fallback
                ts_dt = datetime.datetime.fromisoformat(ts.replace("Z", "+00:00"))
            except Exception:
                ts_dt = datetime.datetime.now(datetime.timezone.utc)
        else:
            ts_dt = datetime.datetime.now(datetime.timezone.utc)
            
        log_entry = ActivityLog(
            timestamp=ts_dt,
            username=username,
            hostname=hostname,
            app_name=app_name,
            window_title=window_title,
            url=url,
            duration_seconds=duration,
            tenant_id=g.tenant_id
        )
        logs.append(log_entry)
        
    if logs:
        db.add_all(logs)
        try:
            db.commit()
            return jsonify({"status": "success", "ingested": len(logs)})
        except Exception as e:
            current_app.logger.error("Failed to save telemetry batch: %s", e)
            db.rollback()
            return jsonify({"detail": "Database error"}), 500
            
    return jsonify({"status": "success", "ingested": 0})

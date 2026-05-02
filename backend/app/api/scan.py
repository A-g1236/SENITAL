"""Scan + report endpoint used by endpoint agents.

Flow:
  1. Agent posts content → /api/sentinel/v1/scan
  2. Engine returns risk score + findings
  3. Agent decides to block locally if risk >= threshold
  4. Agent posts the decision back via /api/sentinel/v1/incidents (or this
     endpoint creates one inline if `report=true` is passed).
"""
from __future__ import annotations

from datetime import datetime, timezone

from flask import Blueprint, current_app, jsonify, request
from sqlalchemy import select

from ..auth import require_agent_key
from ..detection import DetectionEngine
from ..models.db import get_session
from ..models.entities import Endpoint, Incident, User
from ..services import notifications

bp = Blueprint("scan", __name__)
_engine = DetectionEngine()


@bp.post("/scan")
@require_agent_key
def scan():
    body = request.get_json(silent=True) or {}
    content = body.get("content") or ""
    destination = body.get("destination") or ""
    if not isinstance(content, str):
        return jsonify({"detail": "content must be a string"}), 400

    result = _engine.scan(content, destination)
    threshold = current_app.config["BLOCK_THRESHOLD"]
    blocked = result.should_block(threshold)

    response = result.to_dict()
    response["blocked"] = blocked
    response["threshold"] = threshold

    # Optionally persist as an incident in one round-trip
    if body.get("report") and result.risk_score > 0:
        username = body.get("username") or "unknown"
        hostname = body.get("hostname") or "unknown"
        snippet = content[:512]
        db = get_session()
        incident = Incident(
            username=username,
            hostname=hostname,
            source=body.get("source", "clipboard"),
            destination=destination,
            incident_type=body.get("incidentType", "Detected sensitive content"),
            risk_score=result.risk_score,
            findings=[f.to_dict() for f in result.findings],
            content_snippet=snippet,
            blocked=blocked,
        )
        db.add(incident)

        # Update or upsert endpoint
        ep = db.scalar(select(Endpoint).where(Endpoint.hostname == hostname))
        if ep is None:
            ep = Endpoint(
                hostname=hostname,
                username=username,
                os=body.get("os", "unknown"),
                os_version=body.get("osVersion", ""),
                agent_version=body.get("agentVersion", "0.1.0"),
                ip_address=request.headers.get("X-Forwarded-For", request.remote_addr or ""),
            )
            db.add(ep)
        ep.last_seen = datetime.now(timezone.utc)
        ep.incident_count = (ep.incident_count or 0) + 1

        # Upsert user risk
        user = db.scalar(select(User).where(User.username == username))
        if user is None:
            user = User(
                username=username,
                email=f"{username}@unknown.local",
                role="employee",
                department="Unknown",
            )
            db.add(user)
        user.incident_count = (user.incident_count or 0) + 1
        user.last_incident_at = datetime.now(timezone.utc)
        # Risk score: smoothed mean (70% old, 30% new)
        user.risk_score = int(0.7 * (user.risk_score or 0) + 0.3 * result.risk_score)

        db.commit()
        response["incidentId"] = incident.id

        # Fan-out to Slack/email channels (best-effort; never blocks scan).
        try:
            notifications.dispatch(incident.to_dict(), min_risk=threshold)
        except Exception as exc:  # pragma: no cover — defensive
            current_app.logger.warning("notifications dispatch failed: %s", exc)

    return jsonify(response)

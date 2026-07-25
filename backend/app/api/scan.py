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

from flask import Blueprint, current_app, g, jsonify, request
from sqlalchemy import select

from ..auth import require_agent_key
from ..detection import DetectionEngine
from ..detection.anomaly import AnomalyDetector
from ..models.db import get_session
from ..models.entities import Endpoint, Incident, Policy, User
from ..services import notifications
from ..services.automation import trigger_automations
from ..detection.evaluator import evaluate_policy
from ..services.browser_isolation import start_isolated_session
from ..services import ticketing

bp = Blueprint("scan", __name__)
_engine = DetectionEngine()
_anomaly_detector = AnomalyDetector()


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

    # Context for dynamic policy evaluation
    eval_context = {
        "risk_score": result.risk_score,
        "destination": destination,
        "findings": [f.type for f in result.findings],
    }

    db = get_session()

    # Pre-calculate anomalies to make them available for dynamic policies
    username = body.get("username") or "unknown"
    hostname = body.get("hostname") or "unknown"
    is_anomalous = False
    anomaly_desc = ""
    anomaly_confidence = 0.0

    if result.risk_score > 0:
        stmt_inc = select(Incident.risk_score).where(Incident.username == username)
        if g.tenant_id:
            stmt_inc = stmt_inc.where(Incident.tenant_id == g.tenant_id)
        historical_incidents = db.scalars(stmt_inc.order_by(Incident.timestamp.desc()).limit(20)).all()
        
        # Analyze risk score anomaly
        anomaly = _anomaly_detector.analyze(result.risk_score, historical_incidents)
        
        # Optionally analyze telemetry (CPU, Network) if provided in the body
        telemetry = {
            'cpu_usage': body.get('cpu_usage', 0.0),
            'network_bytes_sent': body.get('network_bytes_sent', 0),
        }
        # In a real app we'd fetch historical telemetry from Endpoint metrics history,
        # but for this demo we'll just use the risk score anomaly
        
        if anomaly.is_anomalous:
            is_anomalous = True
            anomaly_desc = anomaly.description
            anomaly_confidence = anomaly.confidence
            result.risk_score = min(100, result.risk_score + int(anomaly.confidence * 30))
            result.findings.append(type('Finding', (), {'type': 'behavioral_anomaly', 'to_dict': lambda: {
                "type": "behavioral_anomaly",
                "label": "Behavioral Anomaly",
                "snippet": anomaly.description,
                "risk_contribution": int(anomaly.confidence * 30),
            }})())

    eval_context["is_anomalous"] = is_anomalous
    eval_context["risk_score"] = result.risk_score

    isolate_session = None

    # If the default threshold didn't block, check dynamic policies
    if not blocked:
        stmt = select(Policy).where(Policy.enabled == True)
        if g.tenant_id:
            stmt = stmt.where(Policy.tenant_id == g.tenant_id)
        policies = db.scalars(stmt).all()
        for p in policies:
            if p.expression_rule:
                # Add basic user context if provided in request
                eval_context["user"] = {
                    "username": body.get("username", ""),
                    "department": "Unknown"  # Would fetch from DB in full version
                }
                try:
                    if evaluate_policy(p.expression_rule, eval_context):
                        if p.enforcement_level == "block":
                            blocked = True
                            break
                        elif p.enforcement_level == "isolate":
                            blocked = True  # Block local transmission
                            isolate_session = start_isolated_session(
                                user_id=body.get("username", "unknown"),
                                target_url=destination,
                                tenant_id=g.tenant_id
                            )
                            break
                except Exception as e:
                    current_app.logger.warning("Policy evaluation error for %s: %s", p.name, e)

    response = result.to_dict()
    response["blocked"] = blocked
    response["threshold"] = threshold
    if isolate_session:
        response["isolationSession"] = isolate_session

    # Optionally persist as an incident in one round-trip
    if body.get("report") and result.risk_score > 0:
        snippet = content[:512]
        
        findings = [f.to_dict() if hasattr(f, 'to_dict') else f for f in result.findings]

        incident = Incident(
            username=username,
            hostname=hostname,
            source=body.get("source", "clipboard"),
            destination=destination,
            incident_type=body.get("incidentType", "Detected sensitive content"),
            risk_score=result.risk_score,
            findings=findings,
            content_snippet=snippet,
            blocked=blocked,
            tenant_id=g.tenant_id,
        )
        db.add(incident)

        # Update or upsert endpoint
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
                agent_version=body.get("agentVersion", "0.1.0"),
                ip_address=request.headers.get("X-Forwarded-For", request.remote_addr or ""),
                tenant_id=g.tenant_id,
            )
            db.add(ep)
        ep.last_seen = datetime.now(timezone.utc)
        ep.incident_count = (ep.incident_count or 0) + 1

        # Upsert user risk
        stmt_user = select(User).where(User.username == username)
        if g.tenant_id:
            stmt_user = stmt_user.where(User.tenant_id == g.tenant_id)
        user = db.scalar(stmt_user)
        if user is None:
            user = User(
                username=username,
                email=f"{username}@unknown.local",
                role="employee",
                department="Unknown",
                tenant_id=g.tenant_id,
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
            ticketing.create_ticket(incident.to_dict())
        except Exception as exc:  # pragma: no cover — defensive
            current_app.logger.warning("notifications/ticketing dispatch failed: %s", exc)

        # Trigger auto-remediation playbooks
        try:
            trigger_automations(incident.to_dict())
        except Exception as exc:
            current_app.logger.warning("automation playbooks failed: %s", exc)

    return jsonify(response)

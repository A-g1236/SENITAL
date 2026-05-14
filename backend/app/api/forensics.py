"""Forensics endpoints — Phase 3 incident-investigation primitives.

- /api/sentinel/v1/forensics/users/<username>/timeline → events for one user
- /api/sentinel/v1/forensics/incidents/<id>/related    → similar incidents
  (same user/host/destination/finding-type within the past 30 days)
- /api/sentinel/v1/forensics/correlate                 → cluster of incidents
  by an arbitrary key (user|host|destination|incidentType)
"""
from __future__ import annotations

from collections import Counter
from datetime import datetime, timedelta, timezone

from flask import Blueprint, jsonify, request, g
from sqlalchemy import desc, select

from ..auth import require_session
from ..models.db import get_session
from ..models.entities import Incident, User, ActivityLog

bp = Blueprint("forensics", __name__)

WINDOW = timedelta(days=30)


@bp.get("/forensics/users/<username>/timeline")
@require_session
def user_timeline(username: str):
    db = get_session()
    stmt_user = select(User).where(User.username == username)
    if g.tenant_id:
        stmt_user = stmt_user.where(User.tenant_id == g.tenant_id)
    user = db.scalar(stmt_user)
    if not user:
        return jsonify({"detail": "User not found"}), 404
        
    stmt_inc = select(Incident).where(Incident.username == username).order_by(desc(Incident.timestamp))
    if g.tenant_id:
        stmt_inc = stmt_inc.where(Incident.tenant_id == g.tenant_id)
        
    rows = db.scalars(stmt_inc).all()

    finding_counter: Counter[str] = Counter()
    dest_counter: Counter[str] = Counter()
    for r in rows:
        for f in r.findings or []:
            finding_counter[f.get("type", "?")] += int(f.get("count", 0) or 0)
        if r.destination:
            dest_counter[r.destination] += 1

    # Auto-generate timeline summary
    narrative = f"{user.username} has triggered {len(rows)} incidents. "
    if len(rows) == 0:
        narrative += "No sensitive data exposure detected."
    else:
        top_dest = dest_counter.most_common(1)
        top_find = finding_counter.most_common(1)
        narrative += f"Primary exposure risk is {top_find[0][0] if top_find else 'general data'} "
        narrative += f"flowing primarily to {top_dest[0][0] if top_dest and top_dest[0][0] else 'unknown destinations'}. "
        blocked_count = sum(1 for r in rows if r.blocked)
        if blocked_count > 0:
            narrative += f"The gateway successfully blocked {blocked_count} of these attempts."
        else:
            narrative += "All incidents were logged but not blocked."

    return jsonify(
        {
            "user": user.to_dict(),
            "timeline": [r.to_dict() for r in rows],
            "summary": {
                "totalIncidents": len(rows),
                "blocked": sum(1 for r in rows if r.blocked),
                "topFindings": finding_counter.most_common(5),
                "topDestinations": dest_counter.most_common(5),
                "narrative": narrative,
            },
        }
    )


@bp.get("/forensics/users/<username>/activity")
@require_session
def user_activity(username: str):
    db = get_session()
    
    # Check if user exists and tenant context
    stmt_user = select(User).where(User.username == username)
    if g.tenant_id:
        stmt_user = stmt_user.where(User.tenant_id == g.tenant_id)
    user = db.scalar(stmt_user)
    if not user:
        return jsonify({"detail": "User not found"}), 404
        
    # Get last 500 activity logs
    stmt_act = select(ActivityLog).where(ActivityLog.username == username).order_by(desc(ActivityLog.timestamp)).limit(500)
    if g.tenant_id:
        stmt_act = stmt_act.where(ActivityLog.tenant_id == g.tenant_id)
        
    rows = db.scalars(stmt_act).all()
    
    return jsonify({
        "username": username,
        "activities": [r.to_dict() for r in rows]
    })


@bp.get("/forensics/incidents/<incident_id>/related")
@require_session
def related_incidents(incident_id: str):
    db = get_session()
    stmt_inc = select(Incident).where(Incident.id == incident_id)
    if g.tenant_id:
        stmt_inc = stmt_inc.where(Incident.tenant_id == g.tenant_id)
    inc = db.scalar(stmt_inc)
    if not inc:
        return jsonify({"detail": "Not found"}), 404

    cutoff = datetime.now(timezone.utc) - WINDOW
    inc_ts = inc.timestamp
    if inc_ts and inc_ts.tzinfo is None:
        inc_ts = inc_ts.replace(tzinfo=timezone.utc)

    stmt_cand = (
        select(Incident)
        .where(Incident.id != incident_id)
        .where(Incident.timestamp >= cutoff)
    )
    if g.tenant_id:
        stmt_cand = stmt_cand.where(Incident.tenant_id == g.tenant_id)
        
    candidates = db.scalars(
        stmt_cand.order_by(desc(Incident.timestamp)).limit(200)
    ).all()

    seed_finding_types = {f.get("type") for f in (inc.findings or [])}
    related: list[tuple[int, Incident]] = []
    for c in candidates:
        score = 0
        if c.username == inc.username:
            score += 3
        if c.hostname == inc.hostname:
            score += 2
        if c.destination and c.destination == inc.destination:
            score += 2
        c_finding_types = {f.get("type") for f in (c.findings or [])}
        score += len(seed_finding_types & c_finding_types)
        if score > 0:
            related.append((score, c))
    related.sort(key=lambda t: (-t[0], t[1].timestamp), reverse=False)

    return jsonify(
        {
            "seed": inc.to_dict(),
            "related": [
                {**c.to_dict(), "similarity": s}
                for s, c in related[:25]
            ],
        }
    )


@bp.get("/forensics/correlate")
@require_session
def correlate():
    """Group incidents by an arbitrary key (default: destination)."""
    key = request.args.get("by", "destination")
    if key not in {"destination", "username", "hostname", "incidentType", "fingerprint"}:
        return jsonify({"detail": "invalid 'by' parameter"}), 400

    field_map = {
        "destination": Incident.destination,
        "username": Incident.username,
        "hostname": Incident.hostname,
        "incidentType": Incident.incident_type,
    }

    db = get_session()
    cutoff = datetime.now(timezone.utc) - WINDOW
    stmt = select(Incident).where(Incident.timestamp >= cutoff)
    if g.tenant_id:
        stmt = stmt.where(Incident.tenant_id == g.tenant_id)
    rows = db.scalars(stmt).all()

    grouped: dict[str, list[Incident]] = {}
    for r in rows:
        if key == "fingerprint":
            v = f"{r.hostname}@{r.username}"
        else:
            v = getattr(r, field_map[key].key)
            
        grouped.setdefault(v or "—", []).append(r)

    clusters = sorted(
        (
            {
                "key": k,
                "count": len(v),
                "totalRisk": sum(i.risk_score for i in v),
                "avgRisk": sum(i.risk_score for i in v) / len(v),
                "blocked": sum(1 for i in v if i.blocked),
                "incidentIds": [i.id for i in v[:10]],
            }
            for k, v in grouped.items()
        ),
        key=lambda c: c["totalRisk"],
        reverse=True,
    )
    return jsonify({"by": key, "windowDays": WINDOW.days, "clusters": clusters[:50]})

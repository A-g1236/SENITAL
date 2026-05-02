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

from flask import Blueprint, jsonify, request
from sqlalchemy import desc, select

from ..auth import require_session
from ..models.db import get_session
from ..models.entities import Incident, User

bp = Blueprint("forensics", __name__)

WINDOW = timedelta(days=30)


@bp.get("/forensics/users/<username>/timeline")
@require_session
def user_timeline(username: str):
    db = get_session()
    user = db.scalar(select(User).where(User.username == username))
    if not user:
        return jsonify({"detail": "User not found"}), 404
    rows = db.scalars(
        select(Incident).where(Incident.username == username).order_by(desc(Incident.timestamp))
    ).all()

    finding_counter: Counter[str] = Counter()
    dest_counter: Counter[str] = Counter()
    for r in rows:
        for f in r.findings or []:
            finding_counter[f.get("type", "?")] += int(f.get("count", 0) or 0)
        if r.destination:
            dest_counter[r.destination] += 1

    return jsonify(
        {
            "user": user.to_dict(),
            "timeline": [r.to_dict() for r in rows],
            "summary": {
                "totalIncidents": len(rows),
                "blocked": sum(1 for r in rows if r.blocked),
                "topFindings": finding_counter.most_common(5),
                "topDestinations": dest_counter.most_common(5),
            },
        }
    )


@bp.get("/forensics/incidents/<incident_id>/related")
@require_session
def related_incidents(incident_id: str):
    db = get_session()
    inc = db.get(Incident, incident_id)
    if not inc:
        return jsonify({"detail": "Not found"}), 404

    cutoff = datetime.now(timezone.utc) - WINDOW
    inc_ts = inc.timestamp
    if inc_ts and inc_ts.tzinfo is None:
        inc_ts = inc_ts.replace(tzinfo=timezone.utc)

    candidates = db.scalars(
        select(Incident)
        .where(Incident.id != incident_id)
        .where(Incident.timestamp >= cutoff)
        .order_by(desc(Incident.timestamp))
        .limit(200)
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
    if key not in {"destination", "username", "hostname", "incidentType"}:
        return jsonify({"detail": "invalid 'by' parameter"}), 400

    field_map = {
        "destination": Incident.destination,
        "username": Incident.username,
        "hostname": Incident.hostname,
        "incidentType": Incident.incident_type,
    }

    db = get_session()
    cutoff = datetime.now(timezone.utc) - WINDOW
    rows = db.scalars(select(Incident).where(Incident.timestamp >= cutoff)).all()

    grouped: dict[str, list[Incident]] = {}
    for r in rows:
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

from __future__ import annotations

from collections import Counter
from datetime import datetime, timedelta, timezone

from flask import Blueprint, jsonify
from sqlalchemy import desc, func, select

from ..auth import require_session
from ..models.db import get_session
from ..models.entities import Endpoint, Incident, User

bp = Blueprint("stats", __name__)


@bp.get("/stats")
@require_session
def stats():
    db = get_session()
    now = datetime.now(timezone.utc)
    cutoff_24h = now - timedelta(hours=24)

    incidents_24h = db.scalar(
        select(func.count(Incident.id)).where(Incident.timestamp >= cutoff_24h)
    ) or 0
    blocked_total = db.scalar(
        select(func.count(Incident.id)).where(Incident.blocked.is_(True))
    ) or 0
    total_incidents = db.scalar(select(func.count(Incident.id))) or 0
    avg_risk = db.scalar(select(func.coalesce(func.avg(Incident.risk_score), 0))) or 0
    total_users = db.scalar(select(func.count(User.id))) or 0
    active_endpoints = 0

    # Compute endpoint statuses in Python (status is derived from last_seen).
    for ep in db.scalars(select(Endpoint)).all():
        if ep.status() == "online":
            active_endpoints += 1

    # 24-hour sparkline (1-hour buckets)
    buckets = [0] * 24
    rows = db.scalars(
        select(Incident).where(Incident.timestamp >= cutoff_24h)
    ).all()
    for inc in rows:
        ts = inc.timestamp
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=timezone.utc)
        delta_h = int((now - ts).total_seconds() // 3600)
        idx = 23 - delta_h
        if 0 <= idx < 24:
            buckets[idx] += 1
    sparkline = [{"v": v} for v in buckets]

    # Incidents by type (last 7 days)
    cutoff_7d = now - timedelta(days=7)
    type_rows = db.scalars(
        select(Incident).where(Incident.timestamp >= cutoff_7d)
    ).all()
    type_counter = Counter(i.incident_type for i in type_rows)
    by_type = [
        {"type": (t[:18] + "…") if len(t) > 18 else t, "count": c}
        for t, c in type_counter.most_common()
    ]

    top_users = db.scalars(
        select(User).order_by(desc(User.risk_score)).limit(5)
    ).all()

    return jsonify(
        {
            "incidents24h": int(incidents_24h),
            "blockedTotal": int(blocked_total),
            "avgRiskScore": float(round(avg_risk, 1)),
            "totalIncidents": int(total_incidents),
            "activeEndpoints": int(active_endpoints),
            "totalUsers": int(total_users),
            "sparkline": sparkline,
            "byType": by_type,
            "topUsers": [
                {
                    "username": u.username,
                    "risk": u.risk_score,
                    "incidents": u.incident_count,
                }
                for u in top_users
            ],
        }
    )

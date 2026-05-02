"""Notification dispatcher.

Routes high-risk incidents to operator channels:
  - Slack incoming webhook (HTTP POST, JSON)
  - Email via SMTP (currently log-only stub; real SMTP is a 5-line addition)

Channels are configured via env vars, fail open (a notification failure must
never break the scan path), and dispatch synchronously by default so failures
show up in the audit log. For production, swap `dispatch()` for Celery.
"""
from __future__ import annotations

import json
import logging
import os
import urllib.error
import urllib.request
from typing import Any, Iterable

log = logging.getLogger(__name__)


def _slack_payload(incident: dict[str, Any]) -> dict[str, Any]:
    user = incident.get("username", "?")
    host = incident.get("hostname", "?")
    dest = incident.get("destination", "?")
    risk = incident.get("riskScore", 0)
    findings = incident.get("findings", [])
    finding_lines = "\n".join(
        f"• *{f.get('label') or f.get('type')}* ×{f.get('count')}" for f in findings[:6]
    )
    color = "#dc2626" if risk >= 80 else "#f59e0b" if risk >= 60 else "#10b981"
    return {
        "text": f"Sentinel: {user} → {dest}  ·  risk {risk}",
        "attachments": [
            {
                "color": color,
                "title": incident.get("incidentType", "Detected sensitive content"),
                "fields": [
                    {"title": "User", "value": user, "short": True},
                    {"title": "Host", "value": host, "short": True},
                    {"title": "Destination", "value": dest, "short": False},
                    {"title": "Risk", "value": str(risk), "short": True},
                    {"title": "Action", "value": "blocked" if incident.get("blocked") else "logged", "short": True},
                ],
                "text": finding_lines,
                "footer": "Sentinel",
                "ts": 0,
            }
        ],
    }


def post_slack(webhook_url: str, incident: dict[str, Any], timeout: float = 5.0) -> bool:
    payload = json.dumps(_slack_payload(incident)).encode()
    req = urllib.request.Request(
        webhook_url,
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return 200 <= resp.status < 300
    except urllib.error.URLError as e:
        log.warning("slack notify failed: %s", e)
        return False


def queue_email(recipients: Iterable[str], subject: str, body: str) -> bool:
    """Real SMTP delivery is intentionally not wired here — drop a record so
    operators can see what would have been sent, then return success."""
    log.info(
        "email queued: to=%s subject=%r body=%dB",
        ",".join(recipients),
        subject,
        len(body),
    )
    return True


def dispatch(incident: dict[str, Any], min_risk: int = 60) -> dict[str, bool]:
    """Fan out a high-risk incident to all configured channels.

    Returns a per-channel success map for the audit log.
    """
    if incident.get("riskScore", 0) < min_risk:
        return {"skipped": True}

    results: dict[str, bool] = {}
    slack_url = os.environ.get("SENTINEL_SLACK_WEBHOOK", "").strip()
    if slack_url:
        results["slack"] = post_slack(slack_url, incident)

    recipients = [
        r.strip()
        for r in os.environ.get("SENTINEL_ALERT_EMAILS", "").split(",")
        if r.strip()
    ]
    if recipients:
        subject = f"[Sentinel] risk {incident.get('riskScore')} — {incident.get('username')}"
        body = json.dumps(incident, indent=2)
        results["email"] = queue_email(recipients, subject, body)

    return results

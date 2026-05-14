"""Ticketing system integration service.

Creates incident tickets in IT Service Management (ITSM) systems
like Jira and ServiceNow for high-risk security incidents.
"""
from __future__ import annotations

import json
import logging
import os
import urllib.error
import urllib.request
from typing import Any

log = logging.getLogger(__name__)

def create_jira_issue(incident: dict[str, Any], timeout: float = 5.0) -> bool:
    """Create a Jira issue for the incident."""
    jira_url = os.environ.get("SENTINEL_JIRA_URL", "").strip()
    if not jira_url:
        return False
        
    project_key = os.environ.get("SENTINEL_JIRA_PROJECT", "SEC")
    auth_header = os.environ.get("SENTINEL_JIRA_AUTH", "").strip()
    
    if not auth_header:
        log.warning("Jira URL configured but SENTINEL_JIRA_AUTH is missing")
        return False

    summary = f"[Sentinel] High Risk Incident - {incident.get('incidentType', 'Unknown')} on {incident.get('hostname')}"
    description = (
        f"*User:* {incident.get('username')}\n"
        f"*Host:* {incident.get('hostname')}\n"
        f"*Risk Score:* {incident.get('riskScore')}\n"
        f"*Destination:* {incident.get('destination')}\n\n"
        f"*Snippet:*\n{{code}}{incident.get('contentSnippet', '')}{{code}}\n"
    )

    payload = {
        "fields": {
            "project": {"key": project_key},
            "summary": summary,
            "description": description,
            "issuetype": {"name": "Task"}
        }
    }

    req = urllib.request.Request(
        jira_url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Basic {auth_header}"
        },
        method="POST",
    )
    
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return 200 <= resp.status < 300
    except urllib.error.URLError as e:
        log.warning("Jira ticket creation failed: %s", e)
        return False

def create_servicenow_incident(incident: dict[str, Any], timeout: float = 5.0) -> bool:
    """Create a ServiceNow incident."""
    sn_url = os.environ.get("SENTINEL_SERVICENOW_URL", "").strip()
    if not sn_url:
        return False
        
    auth_header = os.environ.get("SENTINEL_SERVICENOW_AUTH", "").strip()
    
    if not auth_header:
        log.warning("ServiceNow URL configured but SENTINEL_SERVICENOW_AUTH is missing")
        return False

    payload = {
        "short_description": f"Sentinel Security Alert: {incident.get('incidentType')} - Risk {incident.get('riskScore')}",
        "description": f"User {incident.get('username')} triggered a high risk alert on {incident.get('hostname')}.\nDestination: {incident.get('destination')}",
        "urgency": "1" if incident.get("riskScore", 0) >= 80 else "2",
        "impact": "2",
        "category": "security"
    }

    req = urllib.request.Request(
        sn_url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Basic {auth_header}",
            "Accept": "application/json"
        },
        method="POST",
    )
    
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return 200 <= resp.status < 300
    except urllib.error.URLError as e:
        log.warning("ServiceNow ticket creation failed: %s", e)
        return False

def create_ticket(incident: dict[str, Any]) -> dict[str, bool]:
    """
    Attempt to create tickets in configured ITSM systems.
    Only creates tickets for incidents with risk >= 60.
    """
    if incident.get("riskScore", 0) < 60:
        return {"skipped": True}
        
    results = {}
    
    if os.environ.get("SENTINEL_JIRA_URL"):
        results["jira"] = create_jira_issue(incident)
        
    if os.environ.get("SENTINEL_SERVICENOW_URL"):
        results["servicenow"] = create_servicenow_incident(incident)
        
    return results

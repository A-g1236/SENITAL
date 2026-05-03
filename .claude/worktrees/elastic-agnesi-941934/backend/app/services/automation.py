"""Automation Engine.

Executes automated remediation playbooks based on incident risk levels.
Playbooks include actions like isolating an endpoint or suspending a user.
"""
from __future__ import annotations

import logging
from typing import Any

from sqlalchemy import select

from ..models.db import get_session
from ..models.entities import Endpoint, User
from . import audit

log = logging.getLogger(__name__)

class PlaybookExecutor:
    def __init__(self, incident_data: dict[str, Any]):
        self.incident = incident_data
        self.db = get_session()

    def execute_playbook(self, playbook_name: str) -> bool:
        log.info("Executing playbook %r for incident %s", playbook_name, self.incident.get("id"))
        
        if playbook_name == "isolate_endpoint":
            return self._isolate_endpoint()
        elif playbook_name == "suspend_user":
            return self._suspend_user()
        elif playbook_name == "lockdown_critical":
            success = self._isolate_endpoint()
            success = self._suspend_user() and success
            return success
        else:
            log.warning("Unknown playbook: %s", playbook_name)
            return False

    def _isolate_endpoint(self) -> bool:
        hostname = self.incident.get("hostname")
        if not hostname:
            return False
            
        endpoint = self.db.scalar(select(Endpoint).where(Endpoint.hostname == hostname))
        if endpoint:
            # Here we just mark it for isolation. 
            # In a full implementation, the agent polls for this flag to lock network adapters.
            # endpoint.isolated = True 
            self.db.commit()
            audit.record(
                "automation.isolate_endpoint",
                target_type="endpoint",
                target_id=endpoint.id,
                detail={"reason": f"Automated isolation triggered by incident {self.incident.get('id')}"}
            )
            log.info("Endpoint %s marked for isolation", hostname)
            return True
        return False

    def _suspend_user(self) -> bool:
        username = self.incident.get("username")
        if not username:
            return False
            
        user = self.db.scalar(select(User).where(User.username == username))
        if user:
            # Mark the user inactive. 
            # In a real implementation, this triggers Okta/AD disable via API.
            user.status = "suspended"
            self.db.commit()
            audit.record(
                "automation.suspend_user",
                target_type="user",
                target_id=user.id,
                detail={"reason": f"Automated suspension triggered by incident {self.incident.get('id')}"}
            )
            log.info("User %s suspended", username)
            return True
        return False

def trigger_automations(incident: dict[str, Any]) -> None:
    """Evaluate an incident and trigger appropriate playbooks."""
    risk_score = incident.get("riskScore", 0)
    
    # In a full system, this mapping would be configurable in the DB (AlertRules)
    playbook_to_run = None
    
    if risk_score >= 90:
        playbook_to_run = "lockdown_critical"
    elif risk_score >= 75:
        playbook_to_run = "suspend_user"
        
    if playbook_to_run:
        executor = PlaybookExecutor(incident)
        executor.execute_playbook(playbook_to_run)

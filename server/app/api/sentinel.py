from fastapi import APIRouter, Depends, HTTPException, Query, Header, Response
from sqlalchemy.orm import Session
from typing import Optional, List
from datetime import datetime, timezone

from app.core.db import get_db
from app.core.security import get_current_user
from app.core.config import settings
from app.models.entities import Incident, Endpoint, Policy, User, AuditLog, ApiKey, Tenant
from app.models.schemas import IncidentCreate, IncidentUpdate, PolicyCreate, PolicyUpdate, ScanRequest, ApiKeyCreate
from app.detection.engine import scan_text, PATTERNS

router = APIRouter(prefix="/api/sentinel/v1", tags=["Sentinel Endpoint DLP"])

@router.get("/stats")
async def get_sentinel_stats(db: Session = Depends(get_db), current_user: dict = Depends(get_current_user)):
    total_incidents = db.query(Incident).count()
    critical_incidents = db.query(Incident).filter(Incident.severity == "critical").count()
    active_agents = db.query(Endpoint).count()
    blocked_actions = db.query(Incident).filter(Incident.blocked == True).count()
    
    return {
        "totalIncidents": total_incidents,
        "criticalIncidents": critical_incidents,
        "activeAgents": active_agents,
        "blockedActions": blocked_actions,
        "riskTrend": "+12%",
        "agentHealth": "98.5%"
    }

@router.get("/incidents")
async def list_incidents(
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
    limit: int = Query(100, ge=1, le=1000),
    severity: Optional[str] = None,
    username: Optional[str] = None
):
    query = db.query(Incident).order_by(Incident.timestamp.desc())
    if severity:
        query = query.filter(Incident.severity == severity)
    if username:
        query = query.filter(Incident.username == username)
    incidents = query.limit(limit).all()
    return [inc.to_dict() for inc in incidents]

@router.get("/incidents/{incident_id}")
async def get_incident(incident_id: str, db: Session = Depends(get_db), current_user: dict = Depends(get_current_user)):
    incident = db.query(Incident).filter(Incident.id == incident_id).first()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")
    return incident.to_dict()

@router.post("/incidents")
async def create_incident(inc_req: IncidentCreate, db: Session = Depends(get_db)):
    incident = Incident(
        username=inc_req.username,
        hostname=inc_req.hostname,
        source=inc_req.source or "clipboard",
        destination=inc_req.destination or "",
        incident_type=inc_req.incidentType or "Generic",
        risk_score=inc_req.riskScore or 0,
        severity=inc_req.severity or "medium",
        findings=inc_req.findings or [],
        content_snippet=inc_req.contentSnippet or "",
        blocked=inc_req.blocked or False
    )
    db.add(incident)
    db.commit()
    db.refresh(incident)
    return incident.to_dict()

@router.patch("/incidents/{incident_id}")
async def update_incident(
    incident_id: str,
    inc_update: IncidentUpdate,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user)
):
    incident = db.query(Incident).filter(Incident.id == incident_id).first()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")
        
    if inc_update.resolved is not None:
        incident.resolved = inc_update.resolved
    if inc_update.assignedTo is not None:
        incident.assigned_to = inc_update.assignedTo
    if inc_update.notes is not None:
        incident.notes = inc_update.notes
    if inc_update.severity is not None:
        incident.severity = inc_update.severity
        
    db.commit()
    return incident.to_dict()

@router.get("/endpoints")
@router.get("/devices")
async def list_endpoints(db: Session = Depends(get_db), current_user: dict = Depends(get_current_user)):
    endpoints = db.query(Endpoint).order_by(Endpoint.last_seen.desc()).all()
    return [ep.to_dict() for ep in endpoints]

@router.get("/policies")
async def list_policies(db: Session = Depends(get_db), current_user: dict = Depends(get_current_user)):
    policies = db.query(Policy).order_by(Policy.created_at.desc()).all()
    return [p.to_dict() for p in policies]

@router.post("/policies")
async def create_policy(
    pol_req: PolicyCreate,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user)
):
    policy = Policy(
        name=pol_req.name,
        description=pol_req.description or "",
        enabled=pol_req.enabled if pol_req.enabled is not None else True,
        block_threshold=pol_req.blockThreshold or 60,
        blocked_domains=pol_req.blockedDomains or [],
        enforcement_level=pol_req.enforcementLevel or "warn",
        scope=pol_req.scope or "all",
        scope_values=pol_req.scopeValues or [],
        expression_rule=pol_req.expressionRule,
        created_by=current_user.get("username", "admin")
    )
    db.add(policy)
    db.commit()
    db.refresh(policy)
    return policy.to_dict()

@router.patch("/policies/{policy_id}")
async def update_policy(
    policy_id: str,
    pol_update: PolicyUpdate,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user)
):
    policy = db.query(Policy).filter(Policy.id == policy_id).first()
    if not policy:
        raise HTTPException(status_code=404, detail="Policy not found")
        
    for field, val in pol_update.dict(exclude_unset=True).items():
        if field == "blockThreshold":
            setattr(policy, "block_threshold", val)
        elif field == "blockedDomains":
            setattr(policy, "blocked_domains", val)
        elif field == "enforcementLevel":
            setattr(policy, "enforcement_level", val)
        elif field == "scopeValues":
            setattr(policy, "scope_values", val)
        elif field == "expressionRule":
            setattr(policy, "expression_rule", val)
        else:
            setattr(policy, field, val)
            
    db.commit()
    return policy.to_dict()

@router.delete("/policies/{policy_id}")
async def delete_policy(policy_id: str, db: Session = Depends(get_db), current_user: dict = Depends(get_current_user)):
    policy = db.query(Policy).filter(Policy.id == policy_id).first()
    if not policy:
        raise HTTPException(status_code=404, detail="Policy not found")
    db.delete(policy)
    db.commit()
    return {"message": "Policy deleted successfully"}

@router.get("/users")
async def list_users(db: Session = Depends(get_db), current_user: dict = Depends(get_current_user)):
    users = db.query(User).order_by(User.risk_score.desc()).all()
    return [u.to_dict() for u in users]

@router.post("/scan")
async def scan_content(
    scan_req: ScanRequest,
    x_sentinel_agent_key: Optional[str] = Header(None)
):
    destination = scan_req.context.get("destination", "") if scan_req.context else ""
    result = scan_text(scan_req.content, destination=destination)
    return result

@router.get("/patterns")
async def get_patterns():
    return PATTERNS

@router.get("/audit")
async def list_audit_logs(db: Session = Depends(get_db), current_user: dict = Depends(get_current_user)):
    logs = db.query(AuditLog).order_by(AuditLog.timestamp.desc()).limit(100).all()
    return [l.to_dict() for l in logs]

from __future__ import annotations

import http.client
import ipaddress
import re
import secrets
import socket
import ssl
from collections import Counter
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from urllib.parse import ParseResult, urlparse

import bcrypt
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import get_db
from app.core.security import decrypt_secret, encrypt_secret, get_current_user, hash_password, require_role
from app.detection.engine import PATTERNS, redact_text, scan_text
from app.models.entities import (
    AuditLog,
    CustomDlpPolicy,
    Incident,
    ManagedModel,
    PrivateLLM,
    SupportTicket,
    Tenant,
    TenantSetting,
    TokenUsage,
    User,
    UserInvitation,
    VaultKey,
)
from app.models.schemas import ChatCompletionRequest, CleanRequest, IncidentUpdate

router = APIRouter(prefix="/api/v1", tags=["AI-DLP Gateway"])

_EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


# ─────────────────────────────────────────────────────────────────────────────
# OVERVIEW & STATS
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/stats")
async def get_overview_stats(
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin", "manager", "analyst"])),
):
    """Aggregate live stats for AI-DLP dashboard overview."""
    total_users = db.query(User).count()
    total_models = db.query(ManagedModel).count()
    incidents = db.query(Incident).all()
    tokens = db.query(TokenUsage).all()

    spend_val = sum(t.cost_usd for t in tokens)
    violations = len(incidents)
    blocked_count = sum(1 for i in incidents if i.blocked)
    scanned_count = len(tokens) + violations

    now = datetime.now(timezone.utc)
    day_counts: Dict[str, int] = {(now - timedelta(days=i)).strftime("%Y-%m-%d"): 0 for i in range(6, -1, -1)}
    for inc in incidents:
        ts = inc.timestamp
        if ts:
            k = ts.strftime("%Y-%m-%d")
            if k in day_counts:
                day_counts[k] += 1

    est_savings = round(blocked_count * 250.0, 2)
    return {
        "scanned": scanned_count,
        "violations": violations,
        "blocked": blocked_count,
        "spend": round(spend_val, 4),
        "avgLatency": 0.0,
        "bertLatency": 0.0,
        "sparkline": [{"v": v} for v in day_counts.values()],
        "estimatedSavings": est_savings,
        "formattedSavings": f"${est_savings:,.0f}",
        "totalUsers": total_users,
        "totalModels": total_models,
    }


@router.get("/incidents")
async def get_gateway_incidents(
    limit: int = Query(100, ge=1, le=1000),
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin", "manager", "analyst"])),
):
    rows = db.query(Incident).order_by(Incident.timestamp.desc()).limit(limit).all()
    items = [r.to_dict() for r in rows]
    return {"incidents": items, "total": len(items)}


@router.patch("/incidents/{incident_id}")
async def update_gateway_incident(
    incident_id: str,
    inc_update: IncidentUpdate,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin", "manager", "analyst"])),
):
    inc = db.query(Incident).filter(Incident.id == incident_id).first()
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found")
    if inc_update.resolved is not None:
        inc.resolved = inc_update.resolved
    if inc_update.assignedTo is not None:
        inc.assigned_to = inc_update.assignedTo
    if inc_update.notes is not None:
        inc.notes = inc_update.notes
    if inc_update.severity is not None:
        inc.severity = inc_update.severity
    db.commit()
    return {"incident": inc.to_dict()}


# ─────────────────────────────────────────────────────────────────────────────
# MODEL REGISTRY
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/models")
async def get_models(
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin", "manager", "analyst"])),
):
    models = db.query(ManagedModel).all()
    if not models:
        # Seed defaults if not yet present
        default_models = [
            ManagedModel(name="GPT-4o (Sanitized Proxy)", provider="openai", model_type="cloud", endpoint="https://api.openai.com/v1", status="active", latency=180, cost_per_1k=0.005, color="#10b981"),
            ManagedModel(name="Claude 3.5 Sonnet (Sanitized)", provider="anthropic", model_type="cloud", endpoint="https://api.anthropic.com/v1", status="active", latency=210, cost_per_1k=0.006, color="#6366f1"),
            ManagedModel(name="Gemini 1.5 Pro (Direct)", provider="google", model_type="cloud", endpoint="https://generativelanguage.googleapis.com", status="active", latency=195, cost_per_1k=0.0035, color="#3b82f6"),
            ManagedModel(name="DeepSeek V3 (Local/Gov)", provider="deepseek", model_type="cloud", endpoint="https://api.deepseek.com/v1", status="active", latency=160, cost_per_1k=0.002, color="#8b5cf6"),
            ManagedModel(name="Llama 3.2 3B (Private Air-Gapped)", provider="ollama", model_type="local", endpoint="http://localhost:11434", status="active", latency=85, cost_per_1k=0.0, color="#06b6d4"),
        ]
        db.add_all(default_models)
        db.commit()
        models = db.query(ManagedModel).all()

    model_dicts = [m.to_dict() for m in models]
    return {
        "models": model_dicts,
        "data": model_dicts,
        "object": "list",
        "total": len(model_dicts),
    }


@router.post("/models")
async def create_model(
    req: Request,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin"])),
):
    body = await req.json()
    name = body.get("name")
    if not name:
        raise HTTPException(status_code=400, detail="name required")

    model = ManagedModel(
        name=name,
        provider=body.get("provider", "custom"),
        model_type=body.get("type", "cloud"),
        endpoint=body.get("endpoint", ""),
        cost_per_1k=float(body.get("costPer1k", 0.005)),
        color=body.get("color", "#10b981"),
        status="active",
        latency=int(body.get("latency", 180)),
    )
    db.add(model)
    db.commit()
    db.refresh(model)
    return {"model": model.to_dict(), "message": "Model created"}


@router.patch("/models")
async def update_model(
    req: Request,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin"])),
):
    body = await req.json()
    model_id = body.get("id")
    action = body.get("action")
    status = body.get("status")

    model = db.query(ManagedModel).filter(ManagedModel.id == model_id).first()
    if not model:
        raise HTTPException(status_code=404, detail="Model not found")

    if action == "kill":
        model.status = "killed"
    elif action == "restore":
        model.status = "active"
    elif status:
        model.status = status

    if "endpoint" in body:
        model.endpoint = body["endpoint"]
    if "color" in body:
        model.color = body["color"]

    db.commit()
    return {"model": model.to_dict(), "message": "Model updated"}


@router.delete("/models")
async def delete_model(
    id: str = Query(...),
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin"])),
):
    model = db.query(ManagedModel).filter(ManagedModel.id == id).first()
    if not model:
        raise HTTPException(status_code=404, detail="Model not found")
    db.delete(model)
    db.commit()
    return {"message": "Model deleted", "ok": True}


# ─────────────────────────────────────────────────────────────────────────────
# VAULT KEYS
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/keys")
async def get_keys(
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin"])),
):
    keys = db.query(VaultKey).order_by(VaultKey.created_at.desc()).all()
    key_dicts = [k.to_dict() for k in keys]
    return {
        "keys": key_dicts,
        "total": len(key_dicts),
    }


@router.post("/keys", status_code=201)
async def create_key(
    req: Request,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin"])),
):
    body = await req.json()
    provider = body.get("provider", "openai")
    raw_key = body.get("key") or body.get("apiKey", "")
    label = body.get("label") or f"{provider.capitalize()} API Key"

    if not raw_key:
        raise HTTPException(status_code=400, detail="key required")

    masked = raw_key[:7] + "..." + raw_key[-4:] if len(raw_key) > 11 else "***"
    enc = encrypt_secret(raw_key)

    vk = VaultKey(
        provider=provider,
        label=label,
        masked_key=masked,
        encrypted_key=enc,
        status="active",
    )
    db.add(vk)
    db.commit()
    db.refresh(vk)
    return {"key": vk.to_dict()}


@router.patch("/keys")
async def update_key(
    req: Request,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin"])),
):
    body = await req.json()
    key_id = body.get("id")
    action = body.get("action")

    vk = db.query(VaultKey).filter(VaultKey.id == key_id).first()
    if not vk:
        raise HTTPException(status_code=404, detail="Key not found")

    if action == "revoke":
        vk.status = "revoked"
    elif action == "activate":
        vk.status = "active"

    db.commit()
    return {"key": vk.to_dict()}


@router.delete("/keys")
async def delete_key(
    id: str = Query(...),
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin"])),
):
    vk = db.query(VaultKey).filter(VaultKey.id == id).first()
    if not vk:
        raise HTTPException(status_code=404, detail="Key not found")
    db.delete(vk)
    db.commit()
    return {"message": "Key deleted", "ok": True}


# ─────────────────────────────────────────────────────────────────────────────
# PRIVATE LLMS
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/private-llms")
async def get_private_llms(
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin", "manager", "analyst"])),
):
    llms = db.query(PrivateLLM).all()
    if not llms:
        default_llm = PrivateLLM(
            name="BERT Redactor (Local)",
            engine="onnx",
            endpoint="http://127.0.0.1:8000/internal/ner",
            model="bert-base-ner",
            purpose="redaction",
            status="connected",
            max_tokens=2048,
            context_window=4096,
            gpu_layers=0,
            latency_ms=45,
        )
        db.add(default_llm)
        db.commit()
        llms = db.query(PrivateLLM).all()

    llm_dicts = [l.to_dict() for l in llms]
    return {
        "llms": llm_dicts,
        "total": len(llm_dicts),
    }


@router.post("/private-llms")
async def create_private_llm(
    req: Request,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin"])),
):
    body = await req.json()
    pllm = PrivateLLM(
        name=body.get("name", "Local Model"),
        engine=body.get("engine", "vllm"),
        endpoint=body.get("endpoint", "http://localhost:8000"),
        model=body.get("model", "llama-3-8b"),
        purpose=body.get("purpose", "general"),
        status="connected",
        max_tokens=int(body.get("maxTokens", 4096)),
        context_window=int(body.get("contextWindow", 8192)),
        gpu_layers=int(body.get("gpuLayers", 0)),
        latency_ms=65,
    )
    db.add(pllm)
    db.commit()
    db.refresh(pllm)
    return {"llm": pllm.to_dict(), "message": "Connected to private LLM"}


@router.patch("/private-llms")
async def update_private_llm(
    req: Request,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin"])),
):
    body = await req.json()
    llm_id = body.get("id")
    pllm = db.query(PrivateLLM).filter(PrivateLLM.id == llm_id).first()
    if not pllm:
        raise HTTPException(status_code=404, detail="Private LLM not found")

    field_map = {
        "name": "name",
        "engine": "engine",
        "endpoint": "endpoint",
        "model": "model",
        "purpose": "purpose",
        "status": "status",
        "maxTokens": "max_tokens",
        "max_tokens": "max_tokens",
        "contextWindow": "context_window",
        "context_window": "context_window",
        "gpuLayers": "gpu_layers",
        "gpu_layers": "gpu_layers",
    }
    for k, attr in field_map.items():
        if k in body:
            val = body[k]
            if attr in {"max_tokens", "context_window", "gpu_layers"}:
                val = int(val)
            setattr(pllm, attr, val)

    db.commit()
    return {"llm": pllm.to_dict(), "message": "Private LLM updated"}


@router.delete("/private-llms")
async def delete_private_llm(
    id: str = Query(...),
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin"])),
):
    pllm = db.query(PrivateLLM).filter(PrivateLLM.id == id).first()
    if not pllm:
        raise HTTPException(status_code=404, detail="Private LLM not found")
    db.delete(pllm)
    db.commit()
    return {"message": "Private LLM disconnected", "ok": True}


# ─────────────────────────────────────────────────────────────────────────────
# USERS (ORGANIZATION IDAM)
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/users")
async def get_org_users(
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin", "manager", "analyst"])),
):
    users = db.query(User).order_by(User.created_at.desc()).all()
    user_dicts = [u.to_dict() for u in users]
    return {
        "users": user_dicts,
        "total": len(user_dicts),
    }


@router.post("/users")
async def create_org_user(
    req: Request,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin"])),
):
    body = await req.json()
    email = str(body.get("email") or "").strip().lower()
    if not email or not _EMAIL_RE.match(email):
        raise HTTPException(status_code=400, detail="Valid email required")

    existing = db.query(User).filter(User.email == email).first()
    if existing:
        raise HTTPException(status_code=409, detail="User already exists")

    pwd = str(body.get("password") or "")
    if len(pwd) < 8:
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters")

    user = User(
        username=body.get("username", email.split("@")[0]),
        email=email,
        display_name=body.get("displayName", email.split("@")[0]),
        password_hash=hash_password(pwd),
        role=body.get("role", "employee"),
        department=body.get("department", "General"),
        permissions=body.get("permissions", {"canAccessChat": True}),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return {"user": user.to_dict(), "message": "User created successfully"}


@router.patch("/users")
async def update_org_user(
    req: Request,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin"])),
):
    body = await req.json()
    uid = body.get("id")
    user = db.query(User).filter(User.id == uid).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    if "role" in body:
        user.role = body["role"]
    if "status" in body:
        user.status = body["status"]
    if "department" in body:
        user.department = body["department"]
    if "displayName" in body:
        user.display_name = body["displayName"]
    if "permissions" in body:
        user.permissions = body["permissions"]

    db.commit()
    return {"user": user.to_dict(), "message": "User updated"}


@router.delete("/users")
async def delete_org_user(
    id: str = Query(...),
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin"])),
):
    user = db.query(User).filter(User.id == id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    db.delete(user)
    db.commit()
    return {"message": "User deleted", "ok": True}


# ─────────────────────────────────────────────────────────────────────────────
# ANALYTICS (COMPLIANCE & COST)
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/analytics/compliance")
async def get_compliance_analytics(
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin", "manager", "analyst"])),
):
    incidents = db.query(Incident).all()
    tokens_count = db.query(TokenUsage).count()
    entity_counts: Counter[tuple[str, str, str]] = Counter()
    total_pii = 0
    blocked_count = 0
    high_risk = 0

    for inc in incidents:
        if inc.blocked:
            blocked_count += 1
        if (inc.risk_score or 0) >= 80:
            high_risk += 1
        for f in (inc.findings or []):
            cnt = int(f.get("count", 1) or 1)
            total_pii += cnt
            label = str(f.get("label") or f.get("patternName") or f.get("type") or "Sensitive Data")
            cat = str(f.get("category") or "PII")
            r = int(f.get("risk") or f.get("riskContribution") or 50)
            risk_lvl = "critical" if r >= 80 else ("high" if r >= 60 else ("medium" if r >= 40 else "low"))
            entity_counts[(label, cat, risk_lvl)] += cnt

    total_savings = round(blocked_count * 250.0, 2)
    gdpr_sav = round(total_savings * 0.5, 2)
    hipaa_sav = round(total_savings * 0.3, 2)
    pci_sav = round(total_savings * 0.2, 2)

    total_scans = len(incidents) + tokens_count
    unblocked_high = sum(1 for i in incidents if not i.blocked and (i.risk_score or 0) >= 60)
    score = max(45, min(100, 98 - unblocked_high * 5 - max(0, len(incidents) - blocked_count) * 2))
    grade = "A+" if score >= 95 else ("A" if score >= 88 else ("B" if score >= 75 else ("C" if score >= 60 else "D")))
    grade_label = (
        "Strong DLP & Shadow AI Posture" if score >= 88
        else ("Moderate Governance Coverage" if score >= 70 else "Remediation Recommended")
    )

    return {
        "summary": {
            "totalScans": total_scans,
            "totalPiiIntercepted": total_pii,
            "uniqueEntityTypes": len({k[0] for k in entity_counts}),
            "jailbreakAttemptsBlocked": blocked_count,
            "highRiskViolations": high_risk,
            "estimatedTotalSavings": total_savings,
            "formattedSavings": f"${total_savings:,.0f}",
        },
        "riskScore": {
            "score": score,
            "grade": grade,
            "label": grade_label,
        },
        "savingsByRegulation": {
            "gdpr": {"label": "GDPR (Article 83)", "estimatedSavings": gdpr_sav, "formatted": f"${gdpr_sav:,.0f}"},
            "hipaa": {"label": "HIPAA Privacy Rule", "estimatedSavings": hipaa_sav, "formatted": f"${hipaa_sav:,.0f}"},
            "pci_dss": {"label": "PCI-DSS v4.0", "estimatedSavings": pci_sav, "formatted": f"${pci_sav:,.0f}"},
        },
        "entityBreakdown": [
            {
                "entityType": k[0],
                "interceptCount": v,
                "estimatedSavings": {
                    "gdpr": round(v * 125.0, 2),
                    "hipaa": round(v * 75.0, 2),
                    "pci_dss": round(v * 50.0, 2),
                },
                "type": k[0],
                "count": v,
                "category": k[1],
                "risk": k[2],
            }
            for k, v in entity_counts.most_common(12)
        ],
    }


@router.get("/analytics/cost")
async def get_cost_analytics(
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin", "manager", "analyst"])),
):
    tokens = db.query(TokenUsage).all()
    spend = sum(t.cost_usd for t in tokens)

    by_model: Dict[str, Dict[str, Any]] = {}
    by_dept: Dict[str, Dict[str, Any]] = {}
    by_user: Dict[str, Dict[str, Any]] = {}

    for t in tokens:
        tot_tok = (t.input_tokens or 0) + (t.output_tokens or 0)
        for bucket, key in ((by_model, t.model), (by_dept, t.department), (by_user, t.user_id)):
            entry = bucket.setdefault(key, {"tokens": 0, "cost": 0.0, "requests": 0})
            entry["tokens"] += tot_tok
            entry["cost"] = round(entry["cost"] + float(t.cost_usd or 0.0), 6)
            entry["requests"] += 1

    return {
        "totalSpend": round(spend, 4),
        "byModel": by_model,
        "byDepartment": by_dept,
        "byUser": by_user,
        "recentRecords": [t.to_dict() for t in tokens[-20:]],
    }


# ─────────────────────────────────────────────────────────────────────────────
# CUSTOM DLP POLICIES (AI-DLP)
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/dlp/policies")
async def get_dlp_policies(
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin", "manager", "analyst"])),
):
    policies = db.query(CustomDlpPolicy).order_by(CustomDlpPolicy.created_at.desc()).all()
    pol_dicts = [p.to_dict() for p in policies]
    return {
        "policies": pol_dicts,
        "total": len(pol_dicts),
    }


@router.post("/dlp/policies")
async def create_dlp_policy(
    req: Request,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin"])),
):
    body = await req.json()
    pattern = body.get("pattern", "").strip()
    label = body.get("label", "INTERNAL_CODENAME").strip()

    if not pattern:
        raise HTTPException(status_code=400, detail="pattern required")

    existing = db.query(CustomDlpPolicy).filter(CustomDlpPolicy.pattern == pattern).first()
    if existing:
        raise HTTPException(status_code=409, detail="Pattern already registered")

    policy = CustomDlpPolicy(
        pattern=pattern,
        label=label,
        enabled=True,
    )
    db.add(policy)
    db.commit()
    db.refresh(policy)
    return {"policy": policy.to_dict()}


@router.patch("/dlp/policies")
async def update_dlp_policy(
    req: Request,
    id: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin"])),
):
    body = await req.json()
    pid = id or body.get("id")
    policy = db.query(CustomDlpPolicy).filter(CustomDlpPolicy.id == pid).first()
    if not policy:
        raise HTTPException(status_code=404, detail="Policy not found")

    if "enabled" in body:
        policy.enabled = body["enabled"]
    if "label" in body:
        policy.label = body["label"]
    if "pattern" in body:
        policy.pattern = body["pattern"]

    db.commit()
    return {"policy": policy.to_dict()}


@router.delete("/dlp/policies")
async def delete_dlp_policy(
    id: str = Query(...),
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin"])),
):
    policy = db.query(CustomDlpPolicy).filter(CustomDlpPolicy.id == id).first()
    if not policy:
        raise HTTPException(status_code=404, detail="Policy not found")
    db.delete(policy)
    db.commit()
    return {"message": "Policy deleted", "ok": True}


# ─────────────────────────────────────────────────────────────────────────────
# INVITATIONS & ONBOARDING
# ─────────────────────────────────────────────────────────────────────────────

@router.post("/invitations")
async def create_invitation(
    req: Request,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin"])),
):
    body = await req.json()
    email = body.get("email")
    role = body.get("role", "employee")
    dept = body.get("department", "General")

    if not email:
        raise HTTPException(status_code=400, detail="email required")

    token = secrets.token_urlsafe(24)
    inv = UserInvitation(
        token=token,
        email=email.lower(),
        role=role,
        department=dept,
        accepted=False,
    )
    db.add(inv)
    db.commit()

    return {
        "token": token,
        "invite_url": f"/invite/{token}",
        "email": email,
    }


@router.get("/invitations/{token}")
async def get_invitation(
    token: str,
    db: Session = Depends(get_db),
):
    inv = db.query(UserInvitation).filter(UserInvitation.token == token).first()
    if not inv:
        raise HTTPException(status_code=404, detail="Invitation not found")
    return {
        "token": inv.token,
        "email": inv.email,
        "role": inv.role,
        "department": inv.department,
        "accepted": inv.accepted,
    }


@router.post("/users/register")
async def register_user(
    req: Request,
    db: Session = Depends(get_db),
):
    body = await req.json()
    token = body.get("token")
    password = body.get("password")
    display_name = body.get("displayName")

    inv = db.query(UserInvitation).filter(UserInvitation.token == token, UserInvitation.accepted == False).first()
    if not inv:
        raise HTTPException(status_code=400, detail="Invalid or expired invitation token")

    existing = db.query(User).filter(User.email == inv.email).first()
    if existing:
        raise HTTPException(status_code=409, detail="User already registered")

    user = User(
        username=inv.email.split("@")[0],
        email=inv.email,
        display_name=display_name or inv.email.split("@")[0],
        password_hash=hash_password(password),
        role=inv.role,
        department=inv.department,
        tenant_id=inv.tenant_id,
        permissions={"canAccessChat": True},
    )
    inv.accepted = True
    db.add(user)
    db.commit()

    return {"message": "Account created successfully", "email": user.email}


@router.post("/orgs/signup")
async def signup_organization(
    req: Request,
    db: Session = Depends(get_db),
):
    body = await req.json()
    org_name = str(body.get("org_name") or "").strip()
    admin_email = str(body.get("admin_email") or "").strip().lower()
    admin_password = str(body.get("admin_password") or "")

    if not org_name or not admin_email or not admin_password:
        raise HTTPException(status_code=400, detail="All fields are required")
    if not _EMAIL_RE.match(admin_email):
        raise HTTPException(status_code=400, detail="Invalid admin email address")
    if len(admin_password) < 8:
        raise HTTPException(status_code=400, detail="Admin password must be at least 8 characters")

    if db.query(Tenant).filter(Tenant.name == org_name).first():
        raise HTTPException(status_code=409, detail="Organization name already registered")
    if db.query(User).filter(User.email == admin_email).first():
        raise HTTPException(status_code=409, detail="Admin email already registered")

    tenant = Tenant(name=org_name, active=True)
    db.add(tenant)
    db.commit()
    db.refresh(tenant)

    admin = User(
        username=admin_email.split("@")[0],
        email=admin_email,
        display_name="Organization Admin",
        password_hash=hash_password(admin_password),
        role="org_owner",
        department="Executive",
        tenant_id=tenant.id,
        permissions={"canAccessChat": True, "canManageUsers": True, "canManageKeys": True},
    )
    db.add(admin)
    db.commit()

    return {
        "org_id": tenant.id,
        "org_name": tenant.name,
        "admin_email": admin.email,
        "message": "Organization created successfully",
    }


# ─────────────────────────────────────────────────────────────────────────────
# REDACTION & CHAT GATEWAY
# ─────────────────────────────────────────────────────────────────────────────

@router.post("/clean")
async def clean_text(
    req: CleanRequest,
    current_user: dict = Depends(get_current_user),
):
    scan_res = scan_text(req.text)
    redacted = redact_text(req.text, scan_res["findings"])

    return {
        "original_text": req.text,
        "clean_text": redacted,
        "findings": scan_res["findings"],
        "risk_score": scan_res["riskScore"],
    }


@router.post("/chat/completions")
async def chat_completions(
    req: ChatCompletionRequest,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    if not req.messages:
        raise HTTPException(status_code=400, detail="Messages array cannot be empty")

    last_msg = req.messages[-1].content
    custom_policies = [p.to_dict() for p in db.query(CustomDlpPolicy).filter(CustomDlpPolicy.enabled == True).all()]
    scan_res = scan_text(last_msg, destination="openai.com", custom_policies=custom_policies)

    # Block if risk >= 90
    if scan_res["riskScore"] >= 90:
        return {
            "id": "chatcmpl-blocked",
            "object": "chat.completion",
            "created": int(datetime.now(timezone.utc).timestamp()),
            "model": req.model,
            "choices": [{
                "index": 0,
                "message": {
                    "role": "assistant",
                    "content": f"🚨 **Shield AI DLP Alert**: Request blocked due to high-risk data leakage detection (Risk Score: {scan_res['riskScore']}/100).\nFindings: {', '.join(f['patternName'] for f in scan_res['findings'])}",
                },
                "finish_reason": "content_filter",
            }],
            "usage": {"prompt_tokens": 0, "completion_tokens": 0, "total_tokens": 0},
        }

    clean_content = redact_text(last_msg, scan_res["findings"])

    # Record token usage for analytics
    in_tok = len(last_msg.split())
    out_tok = 25
    tok_usage = TokenUsage(
        user_id=current_user.get("uid", "u_admin"),
        department=current_user.get("department", "Engineering"),
        model=req.model or "gpt-4o",
        input_tokens=in_tok,
        output_tokens=out_tok,
        cost_usd=round((in_tok * 0.000005) + (out_tok * 0.000015), 6),
    )
    db.add(tok_usage)
    db.commit()

    redacted_map: Dict[str, int] = {}
    for f in scan_res["findings"]:
        fname = str(f.get("patternName") or f.get("type") or "PII")
        redacted_map[fname] = redacted_map.get(fname, 0) + int(f.get("count", 1) or 1)

    return {
        "id": f"chatcmpl_{secrets.token_hex(8)}",
        "object": "chat.completion",
        "created": int(datetime.now(timezone.utc).timestamp()),
        "model": req.model,
        "choices": [{
            "index": 0,
            "message": {
                "role": "assistant",
                "content": f"[SENITAL Secure Proxy Response]\nProcessed input securely. Redacted {scan_res['matchCount']} sensitive findings.\n\nSanitized prompt preview: {clean_content[:240]}",
                "redacted": redacted_map if redacted_map else False,
            },
            "finish_reason": "stop",
        }],
        "usage": {
            "prompt_tokens": in_tok,
            "completion_tokens": out_tok,
            "total_tokens": in_tok + out_tok,
        },
    }


# ─────────────────────────────────────────────────────────────────────────────
# CONSOLE SETTINGS, INTEGRATIONS & SUPPORT TICKETS
# ─────────────────────────────────────────────────────────────────────────────

DEFAULT_SETTINGS: Dict[str, Any] = {
    "maintenanceMode": False,
    "autoUpdateAgents": True,
    "maxTokenLimit": 8192,
    "auditRetentionDays": 180,
    "tenantId": "ten_default",
    "region": "us-east-1",
    "compliancePosture": "SOC2 Type II · ISO 27001",
    "ssoProvider": "Local JWT + SAML 2.0 Ready",
    "mfaRequired": True,
    "sessionTtlHours": 8,
    "criticalAlertChannel": "Slack #sec-critical",
    "dailyDigestEmail": "security@shield.ai",
    "quietHours": "22:00 – 06:00",
    "reportSchedule": "weekly_monday_0600",
}

DEFAULT_INTEGRATIONS: List[Dict[str, Any]] = [
    {"id": "splunk", "name": "Splunk Enterprise", "category": "siem", "description": "Forward events via HEC for long-term retention and correlation.", "enabled": True, "config": {"endpoint": "https://splunk.internal:8088/services/collector", "channel": "senital-secops", "configured": True}},
    {"id": "elk", "name": "Elastic / OpenSearch", "category": "siem", "description": "Bulk-index incidents to your existing security data lake.", "enabled": False, "config": {"endpoint": "", "channel": "senital-incidents", "configured": False}},
    {"id": "datadog", "name": "Datadog Logs", "category": "siem", "description": "Stream Sentinel telemetry to Datadog for dashboards & SLOs.", "enabled": False, "config": {"endpoint": "", "channel": "prod-dlp", "configured": False}},
    {"id": "okta", "name": "Okta", "category": "identity", "description": "SCIM directory sync + SSO for the administrative console.", "enabled": True, "config": {"endpoint": "https://corp.okta.com", "channel": "scim-v2", "configured": True}},
    {"id": "azure-ad", "name": "Microsoft Entra ID", "category": "identity", "description": "User/group provisioning and SAML SSO.", "enabled": False, "config": {"endpoint": "", "channel": "saml2", "configured": False}},
    {"id": "jira", "name": "Jira Service Management", "category": "ticketing", "description": "Open tickets from incidents with full evidence attachments.", "enabled": False, "config": {"endpoint": "", "channel": "SECOPS", "configured": False}},
    {"id": "servicenow", "name": "ServiceNow ITSM", "category": "ticketing", "description": "Bi-directional incident sync with the SOC queue.", "enabled": False, "config": {"endpoint": "", "channel": "security_incident", "configured": False}},
    {"id": "slack", "name": "Slack", "category": "notification", "description": "Channel + DM alerts for criticals and escalations.", "enabled": True, "config": {"endpoint": "https://hooks.slack.com/services/configured", "channel": "#sec-critical", "configured": True}},
    {"id": "pagerduty", "name": "PagerDuty", "category": "notification", "description": "Page on-call analysts when incidents exceed severity thresholds.", "enabled": False, "config": {"endpoint": "", "channel": "soc-oncall", "configured": False}},
]


def _tenant_setting_key(current_user: dict, base_key: str) -> tuple[Optional[str], str]:
    tid = current_user.get("tenant_id")
    return tid, f"{tid or 'default'}:{base_key}"


def _sanitize_integration(item: Dict[str, Any]) -> Dict[str, Any]:
    out = dict(item)
    cfg = dict(out.get("config") or {})
    has_secret = bool(cfg.pop("encryptedSecret", None))
    if has_secret:
        cfg["configured"] = True
    out["config"] = cfg
    return out


def _validate_integration_url(endpoint: str, *, require_dns: bool = False) -> tuple[ParseResult, Optional[str]]:
    parsed = urlparse(endpoint)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise HTTPException(status_code=400, detail="Integration endpoint must be a valid http(s) URL")
    host = parsed.hostname
    port = parsed.port or (443 if parsed.scheme == "https" else 80)
    is_prod = settings.ENVIRONMENT.lower() == "production"
    pinned_ip: Optional[str] = None
    try:
        infos = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
        for info in infos:
            ip_str = info[4][0]
            ip = ipaddress.ip_address(ip_str)
            if ip.is_link_local or ip.is_multicast or ip.is_unspecified:
                raise HTTPException(status_code=400, detail="Integration endpoint resolves to a forbidden address")
            if is_prod and (ip.is_private or ip.is_loopback or ip.is_reserved):
                raise HTTPException(status_code=400, detail="Integration endpoint cannot target private/loopback networks in production")
            if pinned_ip is None:
                pinned_ip = ip_str
    except HTTPException:
        raise
    except OSError as exc:
        if require_dns:
            raise HTTPException(status_code=502, detail=f"Integration hostname resolution failed: {exc}")
    if require_dns and not pinned_ip:
        raise HTTPException(status_code=502, detail="Integration hostname did not resolve to any address")
    return parsed, pinned_ip


def _probe_pinned_endpoint(parsed: ParseResult, pinned_ip: str, headers: Dict[str, str]) -> int:
    """Connect directly to the validated pinned IP without following HTTP redirects."""
    port = parsed.port or (443 if parsed.scheme == "https" else 80)
    target_path = parsed.path or "/"
    if parsed.query:
        target_path = f"{target_path}?{parsed.query}"

    conn: http.client.HTTPConnection
    if parsed.scheme == "https":
        class _PinnedHTTPSConnection(http.client.HTTPSConnection):
            def connect(self):
                raw_sock = socket.create_connection((pinned_ip, self.port), self.timeout, self.source_address)
                self.sock = self._context.wrap_socket(raw_sock, server_hostname=parsed.hostname)

        conn = _PinnedHTTPSConnection(parsed.hostname or pinned_ip, port=port, timeout=4, context=ssl.create_default_context())
    else:
        class _PinnedHTTPConnection(http.client.HTTPConnection):
            def connect(self):
                self.sock = socket.create_connection((pinned_ip, self.port), self.timeout, self.source_address)

        conn = _PinnedHTTPConnection(parsed.hostname or pinned_ip, port=port, timeout=4)

    try:
        req_headers = {**headers, "Host": parsed.netloc}
        conn.request("HEAD", target_path, headers=req_headers)
        resp = conn.getresponse()
        resp.read()
        return resp.status
    finally:
        conn.close()


@router.get("/settings")
async def get_tenant_settings(
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin", "manager", "analyst"])),
):
    tid, scoped_key = _tenant_setting_key(current_user, "console_settings")
    row = db.query(TenantSetting).filter_by(key=scoped_key).first()
    merged = {**DEFAULT_SETTINGS, "tenantId": tid or "ten_default", **(row.value if row and isinstance(row.value, dict) else {})}
    return merged


@router.patch("/settings")
async def update_tenant_settings(
    req: Request,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin"])),
):
    body = await req.json()
    tid, scoped_key = _tenant_setting_key(current_user, "console_settings")
    row = db.query(TenantSetting).filter_by(key=scoped_key).first()
    current = {**DEFAULT_SETTINGS, "tenantId": tid or "ten_default", **(row.value if row and isinstance(row.value, dict) else {})}
    for k in DEFAULT_SETTINGS:
        if k in body and k != "tenantId":
            current[k] = body[k]
    if not row:
        row = TenantSetting(key=scoped_key, value=current, tenant_id=tid)
        db.add(row)
    else:
        row.value = current
    db.add(AuditLog(
        actor_id=current_user.get("uid"),
        actor_email=current_user.get("sub"),
        action="settings.updated",
        target_type="tenant_setting",
        target_id=scoped_key,
        tenant_id=tid,
        detail={"keys": [k for k in body if k in DEFAULT_SETTINGS]},
    ))
    db.commit()
    return {"settings": current, "message": "Settings saved"}


@router.get("/integrations")
async def list_integrations(
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin", "manager", "analyst"])),
):
    _, scoped_key = _tenant_setting_key(current_user, "integrations")
    row = db.query(TenantSetting).filter_by(key=scoped_key).first()
    raw_items = row.value if row and isinstance(row.value, list) else DEFAULT_INTEGRATIONS
    return {"integrations": [_sanitize_integration(item) for item in raw_items]}


@router.patch("/integrations")
async def update_integration(
    req: Request,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin"])),
):
    body = await req.json()
    target_id = str(body.get("id") or "").strip()
    if not target_id:
        raise HTTPException(status_code=400, detail="Integration id required")
    tid, scoped_key = _tenant_setting_key(current_user, "integrations")
    row = db.query(TenantSetting).filter_by(key=scoped_key).first()
    items = list(row.value) if row and isinstance(row.value, list) else [dict(x) for x in DEFAULT_INTEGRATIONS]

    updated_item = None
    for idx, item in enumerate(items):
        if item.get("id") == target_id:
            nxt = dict(item)
            if "enabled" in body:
                nxt["enabled"] = bool(body["enabled"])
            if "config" in body and isinstance(body["config"], dict):
                cfg_in = body["config"]
                prev_cfg = dict(nxt.get("config") or {})
                endpoint_val = cfg_in.get("endpoint") if "endpoint" in cfg_in else cfg_in.get("endpointUrl")
                if endpoint_val is not None:
                    ep_str = str(endpoint_val).strip()
                    if ep_str:
                        _validate_integration_url(ep_str)
                    prev_cfg["endpoint"] = ep_str
                if "channel" in cfg_in:
                    prev_cfg["channel"] = str(cfg_in["channel"]).strip()
                raw_secret = str(cfg_in.get("secret") or cfg_in.get("apiToken") or "").strip()
                if raw_secret:
                    prev_cfg["encryptedSecret"] = encrypt_secret(raw_secret)
                    prev_cfg["configured"] = True
                elif prev_cfg.get("endpoint"):
                    prev_cfg["configured"] = True
                nxt["config"] = prev_cfg
            items[idx] = nxt
            updated_item = nxt
            break

    if not updated_item:
        raise HTTPException(status_code=404, detail="Integration not found")

    if not row:
        row = TenantSetting(key=scoped_key, value=items, tenant_id=tid)
        db.add(row)
    else:
        row.value = items
    db.commit()
    return {"integration": _sanitize_integration(updated_item), "message": f"{updated_item['name']} updated"}


@router.post("/integrations/{integration_id}/test")
async def test_integration(
    integration_id: str,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_role(["org_owner", "admin"])),
):
    tid, scoped_key = _tenant_setting_key(current_user, "integrations")
    row = db.query(TenantSetting).filter_by(key=scoped_key).first()
    items = list(row.value) if row and isinstance(row.value, list) else DEFAULT_INTEGRATIONS
    item = next((x for x in items if x.get("id") == integration_id), None)
    if not item:
        raise HTTPException(status_code=404, detail="Integration not found")
    cfg = item.get("config") or {}
    endpoint = str(cfg.get("endpoint") or "").strip()
    if not endpoint:
        raise HTTPException(status_code=400, detail=f"Configure {item['name']} endpoint URL before testing")

    parsed, pinned_ip = _validate_integration_url(endpoint, require_dns=True)
    headers = {"User-Agent": "SENITAL-Connector-Check/2.1"}
    enc_secret = cfg.get("encryptedSecret")
    if isinstance(enc_secret, str) and enc_secret:
        dec = decrypt_secret(enc_secret)
        if dec:
            headers["Authorization"] = f"Bearer {dec}"

    try:
        probe_status = _probe_pinned_endpoint(parsed, pinned_ip or "", headers)
    except (OSError, http.client.HTTPException, ssl.SSLError) as exc:
        raise HTTPException(status_code=502, detail=f"{item['name']} endpoint unreachable: {exc}")

    if 300 <= probe_status < 400:
        raise HTTPException(status_code=502, detail=f"{item['name']} returned redirect HTTP {probe_status}; redirects are blocked")
    if probe_status >= 500 or probe_status not in (200, 201, 202, 204, 401, 403, 405):
        raise HTTPException(status_code=502, detail=f"{item['name']} endpoint returned HTTP {probe_status}")

    db.add(AuditLog(
        actor_id=current_user.get("uid"),
        actor_email=current_user.get("sub"),
        action="integration.tested",
        target_type="integration",
        target_id=integration_id,
        tenant_id=tid,
        detail={"httpStatus": probe_status},
    ))
    db.commit()
    return {
        "ok": True,
        "httpStatus": probe_status,
        "message": f"{item['name']} reachable (HTTP {probe_status}, channel {cfg.get('channel') or 'default'}).",
        "testedAt": datetime.now(timezone.utc).isoformat(),
    }


@router.get("/support/tickets")
async def list_support_tickets(
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    tid = current_user.get("tenant_id")
    role = str(current_user.get("role") or "employee").lower()
    query = db.query(SupportTicket)
    if tid is not None:
        query = query.filter(SupportTicket.tenant_id == tid)
    else:
        query = query.filter(SupportTicket.tenant_id.is_(None))
    if role not in ("org_owner", "admin", "manager", "analyst"):
        query = query.filter(SupportTicket.created_by == current_user.get("sub"))
    rows = query.order_by(SupportTicket.created_at.desc()).limit(50).all()
    return {"tickets": [r.to_dict() for r in rows]}


@router.post("/support/tickets", status_code=201)
async def create_support_ticket(
    req: Request,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    body = await req.json()
    subject = str(body.get("subject") or "").strip()
    if not subject:
        raise HTTPException(status_code=400, detail="Ticket subject required")
    ticket = SupportTicket(
        subject=subject[:200],
        channel=str(body.get("channel") or "Priority SOC support")[:64],
        priority=str(body.get("priority") or "P2")[:16],
        description=str(body.get("description") or "").strip(),
        created_by=current_user.get("sub") or "admin@shield.ai",
        tenant_id=current_user.get("tenant_id"),
    )
    db.add(ticket)
    db.commit()
    db.refresh(ticket)
    return {"ticket": ticket.to_dict(), "message": "Support case created"}

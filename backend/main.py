import logging
import time
from fastapi import FastAPI, Depends, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from backend.models.schemas import ChatCompletionRequest, ChatCompletionResponse, CleanRequest, CleanResponse, LoginRequest, TokenResponse
from backend.services.proxy import proxy_service
from backend.services.redaction import hybrid_redactor
from backend.services.semantic_shield import semantic_shield
from backend.services.cost_engine import cost_engine
from backend.services.compliance_reporter import compliance_reporter
from backend.core.security import role_required, Role
from pydantic import BaseModel

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="Secure AI Gateway",
    description="Secure LLM Proxy with BERT Redaction, Jailbreak Defense, Cost Tracking & RBAC",
    version="2.0.0"
)

# CORS Configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # In production, specify the frontend domain
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Serve dashboard static files (Ensure path matches the restructured folder)
app.mount("/static", StaticFiles(directory="backend/static"), name="static")

@app.get("/", include_in_schema=False)
async def read_root():
    return FileResponse("backend/static/login.html")

@app.get("/dashboard", include_in_schema=False)
async def admin_dashboard():
    return FileResponse("backend/static/index.html")

@app.get("/employee", include_in_schema=False)
async def employee_dashboard():
    return FileResponse("backend/static/employee.html")

@app.get("/style.css", include_in_schema=False)
async def style_css():
    return FileResponse("backend/static/style.css")

@app.get("/dashboard.js", include_in_schema=False)
async def dashboard_js():
    return FileResponse("backend/static/dashboard.js")

@app.post("/api/login", response_model=TokenResponse)
async def login(request: LoginRequest):
    username = request.username.lower()
    if request.password != "password":
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    if username == "admin":
        return TokenResponse(access_token="owner-token", role="org_owner")
    elif username == "manager":
        return TokenResponse(access_token="mgr-token", role="manager")
    elif username == "employee":
        return TokenResponse(access_token="emp-token", role="employee")
    else:
        raise HTTPException(status_code=401, detail="Unknown user")

@app.get("/health")
async def health_check():
    return {"status": "operational", "version": "2.0.0", "features": ["PQC-Ready", "ML-Hybrid-Redaction", "SemanticShield", "Cost-Tracking", "Compliance-ROI"]}

@app.post(
    "/v1/chat/completions",
    response_model=ChatCompletionResponse,
    dependencies=[Depends(role_required([Role.EMPLOYEE, Role.MANAGER, Role.ORG_OWNER]))]
)
async def chat_completions(request: ChatCompletionRequest):
    """
    Unified Proxy with SemanticShield + Hybrid ML + Pattern Redaction Interceptor.
    """
    try:
        return await proxy_service.chat_completion(request)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post(
    "/v1/clean",
    response_model=CleanResponse,
    dependencies=[Depends(role_required([Role.EMPLOYEE, Role.MANAGER, Role.ORG_OWNER]))]
)
async def clean_endpoint(request: CleanRequest):
    """
    High-performance standalone /clean endpoint for prompt scrubbing.
    """
    start_time = time.time()
    try:
        cleaned_prompt, metadata = await hybrid_redactor.clean_prompt(
            request.user_prompt, 
            sensitivity=request.sensitivity_level
        )
        latency = (time.time() - start_time) * 1000
        
        return CleanResponse(
            cleaned_prompt=cleaned_prompt,
            metadata=metadata,
            latency_ms=latency
        )
    except Exception as e:
        logger.error(f"Clean endpoint error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

# ═══════ V2 ENDPOINTS ═══════

class ScanRequest(BaseModel):
    text: str

@app.post(
    "/v1/scan",
    dependencies=[Depends(role_required([Role.EMPLOYEE, Role.MANAGER, Role.ORG_OWNER]))]
)
async def scan_prompt(request: ScanRequest):
    """
    SemanticShield: Multi-layer prompt injection scanner.
    Layers: Regex Heuristics → Semantic Similarity → Intent Classification
    Returns full diagnostic without forwarding to any LLM.
    """
    result = semantic_shield.scan(request.text)
    if result.blocked:
        compliance_reporter.record_jailbreak_block()
    return {
        "blocked": result.blocked,
        "reason": result.reason,
        "confidence": result.confidence,
        "riskLevel": result.risk_level,
        "intentClass": result.intent_class,
        "semanticScore": result.semantic_score,
        "matchedPatterns": result.matched_patterns,
        "layersTriggered": result.layers_triggered,
        "vectorDbInfo": semantic_shield.get_attack_db_info(),
    }

@app.get(
    "/v1/cost",
    dependencies=[Depends(role_required([Role.MANAGER, Role.ORG_OWNER]))]
)
async def get_cost_analytics():
    """
    Token attribution & cost analytics.
    """
    return {
        "totalSpend": cost_engine.get_total_spend(),
        "totalTokens": cost_engine.get_total_tokens(),
        "byModel": cost_engine.get_spend_by_model(),
        "byDepartment": cost_engine.get_spend_by_department(),
        "byUser": cost_engine.get_spend_by_user(),
        "modelCosts": cost_engine.get_model_costs_table(),
        "recentRecords": cost_engine.get_recent_records(),
    }

class SetModelCostRequest(BaseModel):
    model: str
    costPer1k: float

@app.post(
    "/v1/cost/config",
    dependencies=[Depends(role_required([Role.ORG_OWNER]))]
)
async def set_model_cost(request: SetModelCostRequest):
    """Admin-only: Set cost-per-1k-tokens for a model."""
    cost_engine.set_model_cost(request.model, request.costPer1k)
    return {"message": f"Cost for {request.model} set to ${request.costPer1k}/1k tokens"}

@app.get(
    "/v1/compliance",
    dependencies=[Depends(role_required([Role.MANAGER, Role.ORG_OWNER]))]
)
async def get_compliance_report():
    """
    Full compliance report with ROI estimations.
    """
    return compliance_reporter.generate_compliance_report()

@app.get(
    "/v1/compliance/summary",
    dependencies=[Depends(role_required([Role.MANAGER, Role.ORG_OWNER]))]
)
async def get_compliance_summary():
    """Lightweight compliance summary for dashboard cards."""
    return compliance_reporter.get_summary_stats()

@app.get(
    "/v1/admin/audit-logs",
    dependencies=[Depends(role_required([Role.MANAGER, Role.ORG_OWNER]))]
)
async def get_audit_logs():
    """
    Returns the real-time audit log cache for the admin dashboard.
    """
    return {"logs": proxy_service.get_audit_logs()}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)


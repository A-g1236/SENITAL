import logging
import time
from fastapi import FastAPI, Depends, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from backend.models.schemas import ChatCompletionRequest, ChatCompletionResponse, CleanRequest, CleanResponse, LoginRequest, TokenResponse
from backend.services.proxy import proxy_service
from backend.services.redaction import hybrid_redactor
from backend.core.security import role_required, Role

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="Secure AI Gateway",
    description="Secure LLM Proxy with BERT Redaction and RBAC",
    version="1.0.0"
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
    return {"status": "operational", "features": ["PQC-Ready", "ML-Hybrid-Redaction"]}

@app.post(
    "/v1/chat/completions",
    response_model=ChatCompletionResponse,
    dependencies=[Depends(role_required([Role.EMPLOYEE, Role.MANAGER, Role.ORG_OWNER]))]
)
async def chat_completions(request: ChatCompletionRequest):
    """
    Unified Proxy with Hybrid ML + Pattern Redaction Interceptor.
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
        cleaned_prompt, metadata = hybrid_redactor.clean_prompt(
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

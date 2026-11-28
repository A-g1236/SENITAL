from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

from app.api import ai_dlp, auth, sentinel
from app.core.config import settings
from app.core.db import init_db
from app.core.logger import logger

app = FastAPI(
    title="SENITAL Unified Platform API",
    description="Unified API Service for AI-DLP Security Gateway, Shadow AI Blocker, and Sentinel Endpoint DLP",
    version="2.1.0",
    docs_url="/docs" if settings.ENVIRONMENT != "production" else None,
    redoc_url="/redoc" if settings.ENVIRONMENT != "production" else None,
)

limiter = Limiter(key_func=get_remote_address)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# ---------------------------------------------------------------------------
# CORS Configuration — strict in production, permissive in dev
# ---------------------------------------------------------------------------
_is_prod = settings.ENVIRONMENT.lower() == "production"

if _is_prod and settings.ALLOWED_ORIGINS.strip() == "*":
    raise RuntimeError(
        "CORS wildcard ('*') is forbidden in production. "
        "Set ALLOWED_ORIGINS to an explicit comma-separated origin list."
    )

origins = [
    o.strip()
    for o in settings.ALLOWED_ORIGINS.split(",")
    if o.strip() and o.strip() != "*"
]
if not origins:
    origins = ["http://localhost:3000", "http://127.0.0.1:3000"]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Sentinel-Agent-Key", "X-Request-ID"],
    expose_headers=["X-Request-ID"],
    max_age=600 if _is_prod else 86400,
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    response.headers["X-XSS-Protection"] = "1; mode=block"
    if _is_prod:
        response.headers["Strict-Transport-Security"] = "max-age=63072000; includeSubDomains; preload"
        response.headers["Content-Security-Policy"] = "default-src 'self'; frame-ancestors 'none'"
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate"
        response.headers["Pragma"] = "no-cache"
    return response


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.exception(f"Unhandled server exception on {request.url.path}")
    # Never leak internal error details
    return JSONResponse(
        status_code=500,
        content={"detail": "An internal server error occurred."},
    )


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    return JSONResponse(
        status_code=exc.status_code,
        content={"detail": exc.detail},
    )


@app.on_event("startup")
async def startup_event():
    logger.info("Initializing SENITAL Unified Database and Seeding Defaults...")
    init_db()
    if settings.TLS_CERT_FILE and settings.TLS_KEY_FILE:
        logger.info("TLS/mTLS configuration detected — agent connections will require valid certificates")
    logger.info(f"SENITAL Server running in {settings.ENVIRONMENT} mode on port {settings.PORT}")


@app.get("/health")
@app.get("/api/sentinel/health")
@app.get("/healthz")
async def health_check():
    return {
        "status": "ok",
        "service": "sentinel-aidlp-server",
        "environment": settings.ENVIRONMENT,
        "version": "2.1.0",
    }


app.include_router(auth.router)
app.include_router(sentinel.router)
app.include_router(ai_dlp.router)

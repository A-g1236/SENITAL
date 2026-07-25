import logging
import os
from fastapi import FastAPI, Request, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded

from app.core.config import settings
from app.core.db import init_db
from app.core.logger import logger
from app.api import auth, sentinel, ai_dlp

app = FastAPI(
    title="SENITAL Unified Platform API",
    description="Unified API Service for AI-DLP Security Gateway and Sentinel Endpoint DLP",
    version="2.0.0"
)

# Rate Limiter
limiter = Limiter(key_func=get_remote_address)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# CORS Configuration
origins = [o.strip() for o in settings.ALLOWED_ORIGINS.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins if origins else ["*"],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)

# Global JSON Exception Handler
@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.exception(f"Unhandled server exception: {exc}")
    return JSONResponse(
        status_code=500,
        content={
            "detail": "An internal server error occurred.",
            "error_type": type(exc).__name__,
            "message": str(exc)[:200]
        }
    )

@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "detail": exc.detail,
            "error_type": type(exc).__name__
        }
    )

# Startup & Shutdown Events
@app.on_event("startup")
async def startup_event():
    logger.info("Initializing SENITAL Unified Database and Seeding Defaults...")
    init_db()
    logger.info(f"SENITAL Server running in {settings.ENVIRONMENT} mode on port {settings.PORT}")

# Health Check Endpoints
@app.get("/health")
@app.get("/api/sentinel/health")
async def health_check():
    return {
        "status": "ok",
        "service": "sentinel-aidlp-server",
        "environment": settings.ENVIRONMENT,
        "version": "2.0.0"
    }

# Register API Routers
app.include_router(auth.router)
app.include_router(sentinel.router)
app.include_router(ai_dlp.router)

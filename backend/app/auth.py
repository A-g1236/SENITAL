"""JWT-based session helpers + agent API-key auth."""
from __future__ import annotations

import time
from functools import wraps
from typing import Callable

import bcrypt
import jwt
from flask import current_app, g, jsonify, request


COOKIE_NAME = "sentinel_session"


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(password: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode(), hashed.encode())
    except (ValueError, TypeError):
        return False


def issue_token(user_id: str, role: str, tenant_id: str | None = None) -> str:
    secret = current_app.config["SECRET_KEY"]
    ttl = current_app.config["JWT_TTL_SECONDS"]
    payload = {
        "sub": user_id,
        "role": role,
        "tenant_id": tenant_id,
        "iat": int(time.time()),
        "exp": int(time.time()) + ttl,
    }
    return jwt.encode(payload, secret, algorithm="HS256")


import os

PUBLIC_KEY_PATH = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "ai-dlp-backend", "public_key.pem"))

def decode_token(token: str) -> dict | None:
    try:
        return jwt.decode(token, current_app.config["SECRET_KEY"], algorithms=["HS256"])
    except jwt.PyJWTError:
        return None


def decode_gateway_token(token: str) -> dict | None:
    if not os.path.exists(PUBLIC_KEY_PATH):
        return None
    try:
        with open(PUBLIC_KEY_PATH, "r") as f:
            pub_key = f.read()
        return jwt.decode(
            token,
            pub_key,
            algorithms=["RS256"],
            audience="shield-gateway",
            issuer="shield-ai",
        )
    except Exception:
        return None


def require_session(fn: Callable) -> Callable:
    """Require a valid session cookie or Authorization: Bearer token."""

    @wraps(fn)
    def wrapper(*args, **kwargs):
        token = request.cookies.get(COOKIE_NAME)
        if not token:
            auth = request.headers.get("Authorization", "")
            if auth.startswith("Bearer "):
                token = auth.split(" ", 1)[1]
        
        if token:
            claims = decode_token(token)
            if claims:
                g.user_id = claims["sub"]
                g.user_role = claims.get("role", "employee")
                g.tenant_id = claims.get("tenant_id")
                return fn(*args, **kwargs)

        gateway_token = request.cookies.get("access_token")
        if gateway_token:
            claims = decode_gateway_token(gateway_token)
            if claims:
                g.user_id = claims.get("uid") or claims["sub"]
                g.user_role = claims.get("role", "employee")
                g.tenant_id = claims.get("orgId")
                return fn(*args, **kwargs)

        return jsonify({"detail": "Authentication required"}), 401

    return wrapper


def _resolve_agent_key(provided: str) -> tuple[bool, str | None]:
    if not provided:
        return False, None

    expected = current_app.config["AGENT_API_KEY"]
    if expected and provided == expected:
        return True, None

    from .services.api_keys import verify

    ak = verify(provided)
    if ak:
        return True, ak.tenant_id

    return False, None


def require_agent_key(fn: Callable) -> Callable:
    """Require the X-Sentinel-Agent-Key header.

    Two acceptance paths:
      1. Matches the env-configured shared key (back-compat / bootstrapping).
      2. Matches a non-revoked entry in the `api_keys` table.
    """

    @wraps(fn)
    def wrapper(*args, **kwargs):
        provided = request.headers.get("X-Sentinel-Agent-Key", "")
        valid, tenant_id = _resolve_agent_key(provided)
        if not valid:
            return jsonify({"detail": "Agent key required"}), 401

        g.tenant_id = tenant_id
        return fn(*args, **kwargs)

    return wrapper


def require_session_or_agent_key(fn: Callable) -> Callable:
    """Require either a valid user session or a valid agent API key."""

    @wraps(fn)
    def wrapper(*args, **kwargs):
        token = request.cookies.get(COOKIE_NAME)
        if not token:
            auth = request.headers.get("Authorization", "")
            if auth.startswith("Bearer "):
                token = auth.split(" ", 1)[1]

        if token:
            claims = decode_token(token)
            if claims:
                g.user_id = claims["sub"]
                g.user_role = claims.get("role", "employee")
                g.tenant_id = claims.get("tenant_id")
                return fn(*args, **kwargs)

        gateway_token = request.cookies.get("access_token")
        if gateway_token:
            claims = decode_gateway_token(gateway_token)
            if claims:
                g.user_id = claims.get("uid") or claims["sub"]
                g.user_role = claims.get("role", "employee")
                g.tenant_id = claims.get("orgId")
                return fn(*args, **kwargs)

        provided = request.headers.get("X-Sentinel-Agent-Key", "")
        valid, tenant_id = _resolve_agent_key(provided)
        if valid:
            g.tenant_id = tenant_id
            return fn(*args, **kwargs)

        return jsonify({"detail": "Authentication required"}), 401

    return wrapper

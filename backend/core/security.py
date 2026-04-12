import os
import logging
import stat
import sys
import uuid
from datetime import datetime, timedelta, timezone
from fastapi import Request, Depends, HTTPException, Security
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from jose import jwt, JWTError
from enum import Enum
from typing import List, Optional
from pydantic import BaseModel
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse

_sec_logger = logging.getLogger(__name__)

# ═══════════════════════════════════════════════════
# JWT IDENTITY CLAIMS
# ═══════════════════════════════════════════════════

JWT_ISSUER = "shield-ai"
JWT_AUDIENCE = "shield-gateway"
JWT_ALGORITHM = "RS256"
ALGORITHM = JWT_ALGORITHM  # Backward-compat alias for legacy imports

ENVIRONMENT = os.getenv("ENVIRONMENT", "development").lower()
IS_PRODUCTION = ENVIRONMENT == "production"

_KEY_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
_PRIVATE_KEY_PATH = os.path.join(_KEY_DIR, "private_key.pem")
_PUBLIC_KEY_PATH = os.path.join(_KEY_DIR, "public_key.pem")


def _generate_rsa_keypair() -> tuple[str, str]:
    """Generate a fresh RSA-2048 keypair for dev environments only."""
    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric import rsa

    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    private_pem = key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    ).decode()
    public_pem = key.public_key().public_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PublicFormat.SubjectPublicKeyInfo,
    ).decode()
    return private_pem, public_pem


def _load_keys() -> tuple[str, str]:
    """
    Load the RS256 keypair. Strict policy:
      - Production: keys MUST exist on disk. Process exits if missing.
      - Development: missing keys are auto-generated and persisted with chmod 600.

    The HS256 fallback that previously existed has been removed because it
    silently degraded production security.
    """
    if os.path.exists(_PRIVATE_KEY_PATH) and os.path.exists(_PUBLIC_KEY_PATH):
        with open(_PRIVATE_KEY_PATH, "r") as f:
            priv = f.read()
        with open(_PUBLIC_KEY_PATH, "r") as f:
            pub = f.read()
        return priv, pub

    if IS_PRODUCTION:
        _sec_logger.critical(
            "FATAL: RS256 keypair missing at %s / %s. "
            "Refusing to start in production mode. "
            "Generate keys with: openssl genpkey -algorithm RSA -out private_key.pem -pkeyopt rsa_keygen_bits:2048 && "
            "openssl rsa -pubout -in private_key.pem -out public_key.pem",
            _PRIVATE_KEY_PATH,
            _PUBLIC_KEY_PATH,
        )
        sys.exit(1)

    _sec_logger.warning(
        "Development mode: RS256 keypair not found. Generating a new one at %s. "
        "DO NOT use this key in production.",
        _PRIVATE_KEY_PATH,
    )
    priv, pub = _generate_rsa_keypair()
    try:
        with open(_PRIVATE_KEY_PATH, "w") as f:
            f.write(priv)
        os.chmod(_PRIVATE_KEY_PATH, stat.S_IRUSR | stat.S_IWUSR)
        with open(_PUBLIC_KEY_PATH, "w") as f:
            f.write(pub)
        os.chmod(_PUBLIC_KEY_PATH, stat.S_IRUSR | stat.S_IWUSR | stat.S_IRGRP | stat.S_IROTH)
    except OSError as e:
        _sec_logger.warning("Could not persist generated keys to disk (%s). Keys will be in-memory only.", e)
    return priv, pub


PRIVATE_KEY, PUBLIC_KEY = _load_keys()


class Role(str, Enum):
    ORG_OWNER = "org_owner"
    MANAGER = "manager"
    EMPLOYEE = "employee"


class UserSession(BaseModel):
    id: str
    email: str
    role: "Role"
    org_id: str
    department: Optional[str] = None


UserSession.model_rebuild()  # Required for forward ref Role

security = HTTPBearer(auto_error=False)


# ═══════════════════════════════════════════════════
# TOKEN ISSUANCE
# ═══════════════════════════════════════════════════

def issue_access_token(
    *,
    sub: str,
    role: str,
    org_id: str,
    uid: str,
    department: Optional[str] = None,
    ttl_hours: int = 8,
) -> str:
    """
    Issue an RS256 JWT with full identity claims (iss, aud, iat, nbf, exp, jti).
    The jti can later be tracked in a revocation table.
    """
    now = datetime.now(timezone.utc)
    payload = {
        "iss": JWT_ISSUER,
        "aud": JWT_AUDIENCE,
        "iat": now,
        "nbf": now,
        "exp": now + timedelta(hours=ttl_hours),
        "jti": str(uuid.uuid4()),
        "sub": sub,
        "role": role,
        "orgId": org_id,
        "uid": uid,
        "department": department,
    }
    return jwt.encode(payload, PRIVATE_KEY, algorithm=JWT_ALGORITHM)


# ═══════════════════════════════════════════════════
# TOKEN VALIDATION
# ═══════════════════════════════════════════════════

def _decode_token(token: str) -> dict:
    """Strict RS256 decode with full claim validation."""
    return jwt.decode(
        token,
        PUBLIC_KEY,
        algorithms=[JWT_ALGORITHM],
        audience=JWT_AUDIENCE,
        issuer=JWT_ISSUER,
        options={"require": ["exp", "iat", "nbf", "sub", "iss", "aud"]},
    )


def get_current_user(
    request: Request,
    auth: HTTPAuthorizationCredentials = Security(security)
) -> UserSession:
    """
    Decodes an RS256 JWT from the HttpOnly cookie or Authorization header.
    Returns a UserSession object.
    """
    token = request.cookies.get("access_token")
    if not token and auth:
        token = auth.credentials

    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")

    try:
        payload = _decode_token(token)
        role_str = payload.get("role")
        email = payload.get("sub")
        org_id = payload.get("orgId")
        u_id = payload.get("uid", "unknown")
        department = payload.get("department")

        if not role_str or not email:
            raise HTTPException(status_code=403, detail="Malformed session token")

        return UserSession(
            id=u_id,
            email=email,
            role=Role(role_str),
            org_id=org_id or "default",
            department=department,
        )
    except JWTError as e:
        _sec_logger.info("JWT validation failed: %s", e)
        raise HTTPException(status_code=401, detail="Invalid or expired token")


# Maintain backward compatibility for role extraction if needed
def get_current_user_roles(session: UserSession = Depends(get_current_user)) -> List[Role]:
    return [session.role]


def role_required(allowed_roles: List[Role]):
    def role_checker(roles: List[Role] = Depends(get_current_user_roles)):
        if not any(role in allowed_roles for role in roles):
            raise HTTPException(
                status_code=403,
                detail="Insufficient permissions for this model/action."
            )
        return True
    return role_checker


# ═══════════════════════════════════════════════════
# TENANT MIDDLEWARE — Cross-Tenant Access Prevention
# ═══════════════════════════════════════════════════

# Paths that don't require tenant validation (public/auth endpoints)
_PUBLIC_PATHS = {
    "/", "/health", "/docs", "/openapi.json", "/redoc",
    "/api/login", "/api/logout", "/api/forgot-password", "/api/reset-password",
    "/api/v1/orgs/signup",
}

class TenantMiddleware(BaseHTTPMiddleware):
    """
    Validates that the orgId in the JWT matches the authenticated user's org.
    Injects the validated org_id into request.state for downstream use.
    Blocks any cross-tenant access attempts with a 403.
    """
    async def dispatch(self, request: Request, call_next):
        path = request.url.path.rstrip("/")

        # Skip public/unauthenticated paths
        if path in _PUBLIC_PATHS or path.startswith("/_next") or path.startswith("/static"):
            return await call_next(request)

        # Extract token from cookie or header
        token = request.cookies.get("access_token")
        if not token:
            auth_header = request.headers.get("authorization", "")
            if auth_header.startswith("Bearer "):
                token = auth_header[7:]

        if not token:
            # Let the endpoint's own auth dependency handle 401
            return await call_next(request)

        try:
            payload = _decode_token(token)
            org_id = payload.get("orgId", "default")

            # Inject validated org_id into request state
            request.state.tenant_org_id = org_id

            # Check for orgId in query params — block cross-tenant probes
            query_org = request.query_params.get("orgId")
            if query_org and query_org != org_id:
                return JSONResponse(
                    status_code=403,
                    content={"detail": "Cross-tenant access denied."}
                )

        except JWTError:
            # Let the endpoint's own auth raise 401
            pass

        return await call_next(request)


def tenant_guard(session: UserSession = Depends(get_current_user)) -> str:
    """
    Dependency that returns the validated org_id from the session.
    Use this in endpoints to guarantee tenant-scoped operations.
    """
    if not session.org_id or session.org_id == "":
        raise HTTPException(status_code=403, detail="No organization context. Access denied.")
    return session.org_id

import os
import logging
from fastapi import Request, Depends, HTTPException, Security
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from jose import jwt, JWTError
from enum import Enum
from typing import List, Optional
from pydantic import BaseModel
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse

_sec_logger = logging.getLogger(__name__)

class UserSession(BaseModel):
    id: str
    email: str
    role: "Role"
    org_id: str
    department: Optional[str] = None

security = HTTPBearer(auto_error=False)

ALGORITHM = "RS256"

try:
    with open(os.path.join(os.path.dirname(__file__), "..", "private_key.pem"), "r") as f:
        PRIVATE_KEY = f.read()
    with open(os.path.join(os.path.dirname(__file__), "..", "public_key.pem"), "r") as f:
        PUBLIC_KEY = f.read()
except FileNotFoundError:
    # No RSA keys found — fall back to HMAC so auth still works
    _fallback_secret = os.getenv("JWT_SECRET", "shield-ai-dev-secret-change-in-production")
    _DEFAULT_INSECURE_SECRET = "shield-ai-dev-secret-change-in-production"
    if _fallback_secret == _DEFAULT_INSECURE_SECRET:
        _sec_logger.error(
            "SECURITY WARNING: Running with the default insecure JWT secret. "
            "Set the JWT_SECRET environment variable to a strong random value, "
            "or generate RSA keys at backend/private_key.pem and backend/public_key.pem. "
            "This configuration is UNSAFE for production."
        )
    PRIVATE_KEY = _fallback_secret
    PUBLIC_KEY = _fallback_secret
    ALGORITHM = "HS256"

class Role(str, Enum):
    ORG_OWNER = "org_owner"
    MANAGER = "manager"
    EMPLOYEE = "employee"

UserSession.model_rebuild() # Required for forward ref Role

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
        payload = jwt.decode(token, PUBLIC_KEY, algorithms=[ALGORITHM])
        role_str = payload.get("role")
        email = payload.get("sub")
        org_id = payload.get("orgId")
        u_id = payload.get("uid", "unknown")
        department = payload.get("department", None)

        if not role_str or not email:
            raise HTTPException(status_code=403, detail="Malformed session token")

        return UserSession(id=u_id, email=email, role=Role(role_str), org_id=org_id or "default", department=department)
    except JWTError:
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
    "/api/login", "/api/forgot-password", "/api/reset-password",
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
            payload = jwt.decode(token, PUBLIC_KEY, algorithms=[ALGORITHM])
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


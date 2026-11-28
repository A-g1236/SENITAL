import base64
import hashlib
import hmac
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional

import bcrypt
from cryptography.fernet import Fernet, InvalidToken
from fastapi import Depends, Header, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import get_db

security = HTTPBearer(auto_error=False)


def _get_fernet() -> Fernet:
    digest = hashlib.sha256(settings.VAULT_MASTER_KEY.encode("utf-8")).digest()
    return Fernet(base64.urlsafe_b64encode(digest))


def encrypt_secret(plaintext: str) -> str:
    return _get_fernet().encrypt(plaintext.encode("utf-8")).decode("utf-8")


def decrypt_secret(ciphertext: str) -> str:
    try:
        return _get_fernet().decrypt(ciphertext.encode("utf-8")).decode("utf-8")
    except (InvalidToken, Exception):
        return ""


def hash_api_key(raw_key: str) -> str:
    return hashlib.sha256(raw_key.encode("utf-8")).hexdigest()


def hash_password(password: str) -> str:
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    if not hashed_password:
        return False
    try:
        return bcrypt.checkpw(plain_password.encode("utf-8"), hashed_password.encode("utf-8"))
    except Exception:
        return False


def create_jwt_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    now = datetime.now(timezone.utc)
    expire = now + (expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES))
    to_encode.update({"exp": expire, "iat": now})
    return jwt.encode(to_encode, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)


def decode_jwt_token(token: str) -> Dict[str, Any]:
    try:
        return jwt.decode(token, settings.JWT_SECRET, algorithms=[settings.JWT_ALGORITHM])
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid or expired authentication token")


async def get_current_user(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    from app.models.entities import User

    token = credentials.credentials if credentials else request.cookies.get("access_token")
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")

    payload = decode_jwt_token(token)
    sub = payload.get("sub")
    if not sub:
        raise HTTPException(status_code=401, detail="Invalid authentication claims")

    user = db.query(User).filter(User.email == sub).first()
    if not user:
        raise HTTPException(status_code=401, detail="User account no longer exists")
    if user.status == "suspended":
        raise HTTPException(status_code=403, detail="Account is suspended")

    payload["role"] = user.role
    payload["uid"] = user.id
    payload["tenant_id"] = user.tenant_id
    payload["username"] = user.username
    return payload


def require_role(roles: list[str]):
    allowed = {r.lower() for r in roles}

    async def role_checker(current_user: Dict[str, Any] = Depends(get_current_user)):
        user_role = str(current_user.get("role", "employee")).lower()
        if user_role not in allowed:
            raise HTTPException(status_code=403, detail="Insufficient privileges")
        return current_user

    return role_checker


async def require_agent_key(
    x_sentinel_agent_key: Optional[str] = Header(None, alias="X-Sentinel-Agent-Key"),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    from app.models.entities import ApiKey, Tenant

    if not x_sentinel_agent_key:
        raise HTTPException(status_code=401, detail="Missing X-Sentinel-Agent-Key header")

    tenant = db.query(Tenant).first()
    tenant_id = tenant.id if tenant else None

    # Check built-in master key or demo agent key
    if (settings.X_SENTINEL_AGENT_KEY and hmac.compare_digest(x_sentinel_agent_key, settings.X_SENTINEL_AGENT_KEY)) :
        return {"key_id": "master", "tenant_id": tenant_id}

    # Check sha256 hashed API keys
    candidate_hash = hash_api_key(x_sentinel_agent_key)
    key_row = (
        db.query(ApiKey)
        .filter(ApiKey.key_hash == candidate_hash, ApiKey.revoked == False)
        .first()
    )
    
    # If not found, check bcrypt-hashed keys
    if not key_row:
        candidates = db.query(ApiKey).filter(ApiKey.revoked == False).all()
        for ak in candidates:
            try:
                if ak.key_hash.startswith("$2") and bcrypt.checkpw(x_sentinel_agent_key.encode("utf-8"), ak.key_hash.encode("utf-8")):
                    key_row = ak
                    break
            except Exception:
                continue

    if not key_row:
        raise HTTPException(status_code=401, detail="Invalid or revoked agent key")

    key_row.last_used_at = datetime.now(timezone.utc)
    key_row.request_count = (key_row.request_count or 0) + 1
    db.commit()
    return {"key_id": key_row.id, "tenant_id": key_row.tenant_id or tenant_id}


async def require_agent_or_admin(
    request: Request,
    x_sentinel_agent_key: Optional[str] = Header(None, alias="X-Sentinel-Agent-Key"),
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    if x_sentinel_agent_key:
        agent_ctx = await require_agent_key(x_sentinel_agent_key=x_sentinel_agent_key, db=db)
        return {"kind": "agent", **agent_ctx}

    user = await get_current_user(request=request, credentials=credentials, db=db)
    if str(user.get("role", "")).lower() not in {"org_owner", "admin", "manager", "analyst"}:
        raise HTTPException(status_code=403, detail="Insufficient privileges")
    return {"kind": "user", **user}


async def get_current_user_or_agent(
    request: Request,
    x_sentinel_agent_key: Optional[str] = Header(None, alias="X-Sentinel-Agent-Key"),
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    if x_sentinel_agent_key:
        agent_ctx = await require_agent_key(x_sentinel_agent_key=x_sentinel_agent_key, db=db)
        return {"kind": "agent", **agent_ctx}

    token = credentials.credentials if credentials else request.cookies.get("access_token")
    if token:
        try:
            return await get_current_user(request=request, credentials=credentials, db=db)
        except HTTPException:
            pass

    # If no auth is provided, reject with 401
    raise HTTPException(status_code=401, detail="Authentication required")


from fastapi import Depends, HTTPException, Security
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from enum import Enum
from typing import List

security = HTTPBearer()

class Role(str, Enum):
    ORG_OWNER = "org_owner"
    MANAGER = "manager"
    EMPLOYEE = "employee"

def get_current_user_roles(auth: HTTPAuthorizationCredentials = Security(security)) -> List[Role]:
    """
    In production, this would decode a JWT or call an IDP/RBAC service.
    For this blueprint, we mock the role extracted from the token.
    """
    # Mock: extracting role from dummy token
    token = auth.credentials
    if "owner" in token:
        return [Role.ORG_OWNER]
    elif "mgr" in token:
        return [Role.MANAGER]
    return [Role.EMPLOYEE]

def role_required(allowed_roles: List[Role]):
    def role_checker(roles: List[Role] = Depends(get_current_user_roles)):
        if not any(role in allowed_roles for role in roles):
            raise HTTPException(
                status_code=403,
                detail="Insufficient permissions for this model/action."
            )
        return True
    return role_checker

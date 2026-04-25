import secrets
import logging
from datetime import datetime, timedelta
from fastapi import HTTPException
from backend.core.db import get_db
from backend.models.schemas import InviteUserRequest, InvitationDetails, CompleteSignupRequest
import os

logger = logging.getLogger(__name__)

async def create_invitation(org_id: str, invite_req: InviteUserRequest):
    db = await get_db()
    
    # Check if user already exists
    existing = await db.user.find_first(where={"email": invite_req.email.lower()})
    if existing:
        raise HTTPException(status_code=409, detail="User with this email already exists")

    # Generate token
    token = secrets.token_urlsafe(32)
    expires_at = datetime.utcnow() + timedelta(days=7)

    invitation = await db.invitation.create(data={
        "email": invite_req.email.lower(),
        "role": invite_req.role,
        "token": token,
        "orgId": org_id,
        "expiresAt": expires_at
    })

    # Generate invite URL - in production this would be the actual public URL
    # For now we uselocalhost or env var
    base_url = os.getenv("FRONTEND_URL", "http://localhost:3000")
    invite_url = f"{base_url}/signup?token={token}"

    return {
        "token": token,
        "invite_url": invite_url,
        "email": invite_req.email
    }

async def get_invitation_details(token: str) -> InvitationDetails:
    db = await get_db()
    invitation = await db.invitation.find_first(
        where={
            "token": token,
            "expiresAt": {"gt": datetime.utcnow()}
        },
        include={"org": True}
    )

    if not invitation:
        raise HTTPException(status_code=404, detail="Invitation not found or expired")

    org_name = invitation.org.name if invitation.org else "Unknown Organization"
    
    return InvitationDetails(
        email=invitation.email,
        orgName=org_name,
        role=invitation.role
    )

async def consume_invitation(token: str, password_hash: str, display_name: str):
    db = await get_db()
    invitation = await db.invitation.find_first(
        where={
            "token": token,
            "expiresAt": {"gt": datetime.utcnow()}
        }
    )

    if not invitation:
        raise HTTPException(status_code=404, detail="Invitation not found or expired")

    # Create the user
    user = await db.user.create(data={
        "email": invitation.email,
        "password_hash": password_hash,
        "displayName": display_name,
        "role": invitation.role,
        "orgId": invitation.orgId,
        "status": "active"
    })

    # Delete the invitation
    await db.invitation.delete(where={"id": invitation.id})

    return user

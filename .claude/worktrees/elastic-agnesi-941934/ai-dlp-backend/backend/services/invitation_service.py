import secrets
import logging
from datetime import datetime, timedelta
from fastapi import HTTPException
from backend.core.db import get_db
from backend.models.schemas import InviteUserRequest, InvitationDetails, CompleteSignupRequest
import os

logger = logging.getLogger(__name__)

async def create_invitation(org_id: str, invite_req: InviteUserRequest):
    try:
        db = await get_db()
        
        # Check if user already exists
        try:
            existing = await db.user.find_first(where={"email": invite_req.email.lower()})
        except Exception as e:
            logger.error(f"Database error checking existing user: {e}")
            raise HTTPException(status_code=500, detail="Failed to check user existence")
        if existing:
            raise HTTPException(status_code=409, detail="User with this email already exists")

        # Generate token
        token = secrets.token_urlsafe(32)
        expires_at = datetime.utcnow() + timedelta(days=7)

        try:
            invitation = await db.invitation.create(data={
                "email": invite_req.email.lower(),
                "role": invite_req.role,
                "token": token,
                "orgId": org_id,
                "expiresAt": expires_at
            })
        except Exception as e:
            logger.error(f"Database error creating invitation: {e}")
            raise HTTPException(status_code=500, detail="Failed to create invitation")

        # Generate invite URL - in production this would be the actual public URL
        base_url = os.getenv("FRONTEND_URL", "http://localhost:3000")
        invite_url = f"{base_url}/signup?token={token}"

        return {
            "token": token,
            "invite_url": invite_url,
            "email": invite_req.email
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.exception("Unexpected error in create_invitation")
        raise HTTPException(status_code=500, detail="Internal server error")

async def get_invitation_details(token: str) -> InvitationDetails:
    try:
        db = await get_db()
        try:
            invitation = await db.invitation.find_first(
                where={
                    "token": token,
                    "expiresAt": {"gt": datetime.utcnow()}
                },
                include={"org": True}
            )
        except Exception as e:
            logger.error(f"Database error fetching invitation: {e}")
            raise HTTPException(status_code=500, detail="Failed to retrieve invitation")
        
        if not invitation:
            raise HTTPException(status_code=404, detail="Invitation not found or expired")
        
        org_name = invitation.org.name if invitation.org else "Unknown Organization"
        
        return InvitationDetails(
            email=invitation.email,
            orgName=org_name,
            role=invitation.role
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.exception("Unexpected error in get_invitation_details")
        raise HTTPException(status_code=500, detail="Internal server error")

async def consume_invitation(token: str, password_hash: str, display_name: str):
    try:
        db = await get_db()
        try:
            invitation = await db.invitation.find_first(
                where={
                    "token": token,
                    "expiresAt": {"gt": datetime.utcnow()}
                }
            )
        except Exception as e:
            logger.error(f"Database error fetching invitation: {e}")
            raise HTTPException(status_code=500, detail="Failed to retrieve invitation")
        
        if not invitation:
            raise HTTPException(status_code=404, detail="Invitation not found or expired")
        
        # Create the user
        try:
            user = await db.user.create(data={
                "email": invitation.email,
                "password_hash": password_hash,
                "displayName": display_name,
                "role": invitation.role,
                "orgId": invitation.orgId,
                "status": "active"
            })
        except Exception as e:
            logger.error(f"Database error creating user: {e}")
            raise HTTPException(status_code=500, detail="Failed to create user account")
        
        # Delete the invitation
        try:
            await db.invitation.delete(where={"id": invitation.id})
        except Exception as e:
            logger.warning(f"Failed to delete consumed invitation: {e}")
        
        return user
    except HTTPException:
        raise
    except Exception as e:
        logger.exception("Unexpected error in consume_invitation")
        raise HTTPException(status_code=500, detail="Internal server error")

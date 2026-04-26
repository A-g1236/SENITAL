"""
Organization Provisioning Service
=================================
Single source of truth for creating new tenants. Used by both the
admin-gated /api/v1/orgs/provision endpoint and the public
/api/v1/orgs/signup endpoint.

Each new organization gets:
  - A UUID assigned by Prisma's @default(cuid()).
  - An empty (already-encrypted-by-format) api_key_vault.
  - An initial org_owner user with bcrypt-hashed password.
"""
from __future__ import annotations

import json
import logging
from typing import Optional

import bcrypt
from fastapi import HTTPException

from backend.core.db import get_db

logger = logging.getLogger(__name__)


def _hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def _validate_inputs(org_name: str, admin_email: str, admin_password: str) -> None:
    if not org_name or len(org_name.strip()) < 2:
        raise HTTPException(status_code=422, detail="Organization name must be at least 2 characters.")
    if "@" not in admin_email or len(admin_email) < 5:
        raise HTTPException(status_code=422, detail="Invalid admin email.")
    if len(admin_password) < 8:
        raise HTTPException(status_code=422, detail="Admin password must be at least 8 characters.")


async def provision_org(
    org_name: str,
    admin_email: str,
    admin_password: str,
    *,
    tier: str = "starter",
    display_name: Optional[str] = None,
):
    """
    Create a new isolated organization + initial org_owner.
    Raises HTTPException(409) on duplicate org name or admin email.
    Returns the new organization record.
    """
    _validate_inputs(org_name, admin_email, admin_password)

    org_name = org_name.strip()
    admin_email_lower = admin_email.lower().strip()

    try:
        db = await get_db()

        try:
            existing_org = await db.organization.find_first(where={"name": org_name})
        except Exception as e:
            logger.error(f"DB error checking existing org: {e}")
            raise HTTPException(status_code=500, detail="Database error while checking organization name")
        if existing_org:
            raise HTTPException(status_code=409, detail="Organization name already exists")

        try:
            existing_user = await db.user.find_first(where={"email": admin_email_lower})
        except Exception as e:
            logger.error(f"DB error checking existing user: {e}")
            raise HTTPException(status_code=500, detail="Database error while checking user email")
        if existing_user:
            raise HTTPException(status_code=409, detail="Admin email already registered")

        try:
            new_org = await db.organization.create(data={
                "name": org_name,
                "api_key_vault": json.dumps({}),
                "subscription_tier": tier,
            })
        except Exception as e:
            logger.error(f"DB error creating organization: {e}")
            raise HTTPException(status_code=500, detail="Failed to create organization")

        try:
            await db.user.create(data={
                "email": admin_email_lower,
                "password_hash": _hash_password(admin_password),
                "displayName": display_name or f"{org_name} Admin",
                "role": "org_owner",
                "orgId": new_org.id,
                "status": "active",
                "permissions": json.dumps({
                    "canAccessChat": True,
                    "canManageUsers": True,
                    "canViewAuditLogs": True,
                }),
            })
        except Exception as e:
            logger.error(f"DB error creating admin user: {e}")
            raise HTTPException(status_code=500, detail="Failed to create admin user")

        logger.info(f"ORG_PROVISIONED: id={new_org.id} name={org_name} admin={admin_email_lower}")
        return new_org
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Unexpected error during org provisioning: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Internal server error")

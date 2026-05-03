"""Audit log helper.

Call `record(action, target_type, target_id, detail)` from any view to drop
an immutable audit record. The current request's actor (if any) is captured
from `flask.g`.
"""
from __future__ import annotations

from typing import Any, Optional

from flask import g, has_request_context, request

from ..models.db import get_session
from ..models.entities import AuditLog, User


def record(
    action: str,
    target_type: Optional[str] = None,
    target_id: Optional[str] = None,
    detail: Optional[Any] = None,
) -> AuditLog:
    db = get_session()

    actor_id: Optional[str] = None
    actor_email: Optional[str] = None
    actor_ip: Optional[str] = None
    if has_request_context():
        actor_id = getattr(g, "user_id", None)
        actor_ip = request.headers.get("X-Forwarded-For", request.remote_addr) or None
        if actor_id:
            user = db.get(User, actor_id)
            if user:
                actor_email = user.email

    entry = AuditLog(
        actor_id=actor_id,
        actor_email=actor_email,
        actor_ip=actor_ip,
        action=action,
        target_type=target_type,
        target_id=target_id,
        detail=detail,
    )
    db.add(entry)
    db.commit()
    return entry

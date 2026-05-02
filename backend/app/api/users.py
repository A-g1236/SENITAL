from __future__ import annotations

from flask import Blueprint, jsonify
from sqlalchemy import select, desc

from ..auth import require_session
from ..models.db import get_session
from ..models.entities import User

bp = Blueprint("users", __name__)


@bp.get("/users")
@require_session
def list_users():
    db = get_session()
    rows = db.scalars(select(User).order_by(desc(User.risk_score))).all()
    return jsonify({"users": [u.to_dict() for u in rows]})

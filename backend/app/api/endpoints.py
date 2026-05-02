from __future__ import annotations

from flask import Blueprint, jsonify, g
from sqlalchemy import select, desc

from ..auth import require_session
from ..models.db import get_session
from ..models.entities import Endpoint

bp = Blueprint("endpoints", __name__)


@bp.get("/endpoints")
@require_session
def list_endpoints():
    db = get_session()
    stmt = select(Endpoint).order_by(desc(Endpoint.last_seen))
    if g.tenant_id:
        stmt = stmt.where(Endpoint.tenant_id == g.tenant_id)
    rows = db.scalars(stmt).all()
    return jsonify({"endpoints": [e.to_dict() for e in rows]})

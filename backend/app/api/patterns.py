"""Expose the active pattern catalog so endpoint agents can hot-reload.

The agent fetches this on startup and once per hour, caches locally, and
falls back to its bundled patterns on connection failure.
"""
from __future__ import annotations

import hashlib
import json

from flask import Blueprint, jsonify

from ..auth import require_agent_key
from ..detection import PATTERNS

bp = Blueprint("patterns", __name__)


def _serialize() -> list[dict]:
    return [
        {
            "type": p.type,
            "label": p.label,
            "regex": p.regex.pattern,
            "flags": p.regex.flags,
            "baseRisk": p.base_risk,
            "validator": p.validator,
        }
        for p in PATTERNS
    ]


@bp.get("/patterns")
@require_agent_key
def list_patterns():
    payload = _serialize()
    # Stable etag — if unchanged, agents can skip the parse/replace.
    body = json.dumps(payload, sort_keys=True).encode()
    etag = hashlib.sha256(body).hexdigest()[:16]
    return jsonify({"version": etag, "patterns": payload})

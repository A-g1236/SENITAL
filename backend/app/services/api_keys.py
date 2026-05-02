"""API key issuance + verification for endpoint agents.

Keys are 32-byte url-safe random tokens. Only the prefix (first 10 chars) is
stored in clear; the full key is bcrypt-hashed. The plaintext key is shown
to the operator exactly once at creation time.
"""
from __future__ import annotations

import secrets
from datetime import datetime, timezone
from typing import Optional

import bcrypt
from sqlalchemy import select

from ..models.db import get_session
from ..models.entities import ApiKey


KEY_PREFIX = "sk_sentinel_"


def issue(label: str, created_by: Optional[str] = None) -> tuple[ApiKey, str]:
    """Create an API key. Returns (model, plaintext_key)."""
    raw = secrets.token_urlsafe(32)
    plaintext = f"{KEY_PREFIX}{raw}"
    prefix = plaintext[: len(KEY_PREFIX) + 6]  # e.g. sk_sentinel_AbC123
    key_hash = bcrypt.hashpw(plaintext.encode(), bcrypt.gensalt()).decode()
    model = ApiKey(
        label=label[:128],
        key_prefix=prefix,
        key_hash=key_hash,
        created_by=created_by,
    )
    db = get_session()
    db.add(model)
    db.commit()
    return model, plaintext


def verify(plaintext: str) -> Optional[ApiKey]:
    """Look up an API key by checking each non-revoked entry's hash.

    Bcrypt comparison is constant-time per candidate. Linear scan is fine
    until the key list grows beyond a few hundred — at which point a
    keyed-prefix index would be added.
    """
    if not plaintext:
        return None
    db = get_session()
    candidates = db.scalars(select(ApiKey).where(ApiKey.revoked.is_(False))).all()
    for ak in candidates:
        try:
            if bcrypt.checkpw(plaintext.encode(), ak.key_hash.encode()):
                ak.last_used_at = datetime.now(timezone.utc)
                ak.request_count = (ak.request_count or 0) + 1
                db.commit()
                return ak
        except (ValueError, TypeError):
            continue
    return None

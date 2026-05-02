"""
Per-Tenant Encrypted Vault
==========================
Encrypts API keys (and any other secrets) at rest using a master key derived
per-organization via HKDF-SHA256.

Key hierarchy:
    SHIELD_VAULT_KEY (env or persisted file)
      └── HKDF(salt=org_id, info=b"shield-vault") → per-org Fernet key
              └── Fernet.encrypt(secret) → ciphertext

Threat model:
  - Database leak alone: useless without master key.
  - Master key leak alone: useless without DB ciphertext.
  - Cross-org compromise: each org has its own derived key, so leaking one
    org's plaintext does NOT reveal another's.

Storage:
  - Production: SHIELD_VAULT_KEY env var (32 bytes b64-url-safe).
  - Development: auto-generated and persisted to .shield_vault.key beside the
    process working directory, chmod 600. Not committed.
"""
from __future__ import annotations

import base64
import logging
import os
import stat
from pathlib import Path
from typing import Optional

from cryptography.fernet import Fernet, InvalidToken
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

logger = logging.getLogger(__name__)

# Marker prefix so we can detect already-encrypted strings during migration.
ENC_PREFIX = "enc:v1:"

_VAULT_KEY_FILE = Path(
    os.getenv("SHIELD_VAULT_KEY_FILE", str(Path.cwd() / ".shield_vault.key"))
)


def _load_master_key() -> bytes:
    """
    Load the 32-byte master key from env or persisted file.
    Auto-generates one in dev if neither is present.
    """
    env_key = os.getenv("SHIELD_VAULT_KEY")
    if env_key:
        try:
            decoded = base64.urlsafe_b64decode(env_key.encode())
            if len(decoded) == 32:
                return decoded
            logger.warning("SHIELD_VAULT_KEY is not 32 bytes after decode; falling through.")
        except Exception:
            logger.warning("SHIELD_VAULT_KEY is not valid url-safe base64; falling through.")

    if _VAULT_KEY_FILE.exists():
        raw = _VAULT_KEY_FILE.read_bytes().strip()
        try:
            decoded = base64.urlsafe_b64decode(raw)
            if len(decoded) == 32:
                return decoded
        except Exception:
            logger.error("Persisted vault key at %s is corrupt.", _VAULT_KEY_FILE)
            raise

    is_production = os.getenv("ENVIRONMENT", "development").lower() == "production"
    if is_production:
        raise RuntimeError(
            "FATAL: SHIELD_VAULT_KEY env var must be set in production. "
            "Generate one with: python -c 'import os,base64; print(base64.urlsafe_b64encode(os.urandom(32)).decode())'"
        )

    logger.warning(
        "Vault: no master key found. Auto-generating one at %s for development.",
        _VAULT_KEY_FILE,
    )
    new_key = os.urandom(32)
    _VAULT_KEY_FILE.parent.mkdir(parents=True, exist_ok=True)
    _VAULT_KEY_FILE.write_bytes(base64.urlsafe_b64encode(new_key))
    try:
        os.chmod(_VAULT_KEY_FILE, stat.S_IRUSR | stat.S_IWUSR)
    except OSError:
        pass
    return new_key


_MASTER_KEY: Optional[bytes] = None


def _master_key() -> bytes:
    global _MASTER_KEY
    if _MASTER_KEY is None:
        _MASTER_KEY = _load_master_key()
    return _MASTER_KEY


def _derive_org_key(org_id: str) -> bytes:
    """HKDF-SHA256 derives a Fernet-compatible key from the master key + org_id."""
    hkdf = HKDF(
        algorithm=hashes.SHA256(),
        length=32,
        salt=org_id.encode("utf-8"),
        info=b"shield-vault",
    )
    derived = hkdf.derive(_master_key())
    # Fernet expects a 32-byte url-safe b64-encoded key
    return base64.urlsafe_b64encode(derived)


def encrypt(org_id: str, plaintext: str) -> str:
    """Encrypt a string for a given organization. Returns enc:v1:<token>."""
    if plaintext is None:
        return ""
    if plaintext.startswith(ENC_PREFIX):
        # Already encrypted — idempotent guard for migration paths
        return plaintext
    f = Fernet(_derive_org_key(org_id))
    token = f.encrypt(plaintext.encode("utf-8")).decode("utf-8")
    return f"{ENC_PREFIX}{token}"


def decrypt(org_id: str, ciphertext: str) -> str:
    """Decrypt a previously-encrypted string. Plaintext input is returned as-is."""
    if not ciphertext:
        return ""
    if not ciphertext.startswith(ENC_PREFIX):
        # Plaintext (legacy / unmigrated) — return as-is so callers can re-encrypt
        return ciphertext
    body = ciphertext[len(ENC_PREFIX):]
    f = Fernet(_derive_org_key(org_id))
    try:
        return f.decrypt(body.encode("utf-8")).decode("utf-8")
    except InvalidToken:
        logger.error("Vault: failed to decrypt token for org %s", org_id)
        raise


def is_encrypted(value: str) -> bool:
    return bool(value) and value.startswith(ENC_PREFIX)


def mask(plaintext: str, head: int = 6, tail: int = 0) -> str:
    """Return a UI-safe masked rendering of a secret."""
    if not plaintext:
        return "****"
    if len(plaintext) <= head + tail:
        return "*" * len(plaintext)
    return plaintext[:head] + "..." + (plaintext[-tail:] if tail else "")

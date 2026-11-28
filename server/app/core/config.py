import os
import secrets
from pathlib import Path
from typing import Optional
from pydantic_settings import BaseSettings

_SECRETS_FILE = Path(__file__).resolve().parents[2] / ".dev_secrets.json"


def _load_or_create_dev_secret(name: str, nbytes: int = 32) -> str:
    """Persist random dev secrets locally so dev runs avoid hardcoded keys."""
    import json

    data: dict[str, str] = {}
    if _SECRETS_FILE.exists():
        try:
            data = json.loads(_SECRETS_FILE.read_text(encoding="utf-8"))
        except Exception:
            data = {}
    if name not in data or not data[name]:
        data[name] = secrets.token_hex(nbytes)
        try:
            _SECRETS_FILE.write_text(json.dumps(data, indent=2), encoding="utf-8")
        except Exception:
            pass
    return data[name]


def _resolve_secret(env_name: str, fallback: str = "") -> str:
    """Resolve a secret from environment, file reference, or fallback.

    Supports secret store patterns:
      - `file:///path/to/secret` — reads the first line of a local file
        (compatible with Docker/Kubernetes secret mounts).
      - `env:<VAR_NAME>` — reads from another environment variable
        (useful for PaaS platforms that inject secrets under different names).
      - Plain value — used as-is.

    This lets production deployments point JWT_SECRET, VAULT_MASTER_KEY, etc.
    at a mounted secret file or external reference without hardcoding values
    in environment variables or docker-compose.
    """
    raw = os.getenv(env_name, fallback)
    if not raw:
        return raw

    # file:// reference — Docker / K8s secret mount
    if raw.startswith("file://"):
        secret_path = Path(raw[7:])
        if not secret_path.is_file():
            raise RuntimeError(
                f"{env_name} points to file://{secret_path} which does not exist"
            )
        return secret_path.read_text(encoding="utf-8").strip().split("\n")[0]

    # env: indirection
    if raw.startswith("env:"):
        target_var = raw[4:]
        value = os.getenv(target_var, "")
        if not value:
            raise RuntimeError(
                f"{env_name} references env:{target_var} which is empty or unset"
            )
        return value

    return raw


class Settings(BaseSettings):
    ENVIRONMENT: str = os.getenv("ENVIRONMENT", "development")
    PORT: int = int(os.getenv("PORT", os.getenv("SENTINEL_PORT", "8000")))
    HOST: str = os.getenv("HOST", "0.0.0.0")

    ALLOWED_ORIGINS: str = os.getenv(
        "ALLOWED_ORIGINS",
        "http://localhost:3000,http://127.0.0.1:3000,http://localhost:3001,http://127.0.0.1:3001",
    )

    DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite:///./sentinel_aidlp.db")

    JWT_SECRET: str = _resolve_secret("JWT_SECRET", "")
    JWT_ALGORITHM: str = os.getenv("JWT_ALGORITHM", "HS256")
    ACCESS_TOKEN_EXPIRE_MINUTES: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "480"))

    X_SENTINEL_AGENT_KEY: str = _resolve_secret("X_SENTINEL_AGENT_KEY", "")
    VAULT_MASTER_KEY: str = _resolve_secret("VAULT_MASTER_KEY", "")
    BLOCK_THRESHOLD: int = int(os.getenv("BLOCK_THRESHOLD", "60"))

    # ── TLS / mTLS Settings ──
    # Set these to enable HTTPS and optionally require client certificates
    # from endpoint agents (mutual TLS).
    TLS_CERT_FILE: Optional[str] = os.getenv("TLS_CERT_FILE", "")
    TLS_KEY_FILE: Optional[str] = os.getenv("TLS_KEY_FILE", "")
    TLS_CA_FILE: Optional[str] = os.getenv("TLS_CA_FILE", "")  # CA bundle for client cert verification (mTLS)
    TLS_REQUIRE_CLIENT_CERT: bool = os.getenv("TLS_REQUIRE_CLIENT_CERT", "false").lower() in ("true", "1", "yes")

    # ── SMTP / Password Reset Settings ──
    SMTP_HOST: str = os.getenv("SMTP_HOST", "")
    SMTP_PORT: int = int(os.getenv("SMTP_PORT", "587"))
    SMTP_USER: str = os.getenv("SMTP_USER", "")
    SMTP_PASSWORD: str = os.getenv("SMTP_PASSWORD", "")
    FROM_EMAIL: str = os.getenv("FROM_EMAIL", "")
    APP_URL: str = os.getenv("APP_URL", "http://localhost:3000")

    @property
    def smtp_configured(self) -> bool:
        placeholders = {
            "",
            "your-email@gmail.com",
            "your-16-char-app-password",
            "noreply@yourcompany.com",
        }
        return (
            self.SMTP_HOST.strip() != ""
            and self.SMTP_USER.strip() not in placeholders
            and self.SMTP_PASSWORD.strip() not in placeholders
            and self.FROM_EMAIL.strip() not in placeholders
        )

    class Config:
        env_file = ".env"
        extra = "ignore"

    def model_post_init(self, __context) -> None:
        is_prod = self.ENVIRONMENT.lower() == "production"
        insecure_markers = {
            "",
            "super-secret-jwt-key-change-this-in-production-2026!",
            "sentinel-agent-secret-key-2026",
            "00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff",
            "change-me",
            "your-256-bit-secret-here",
        }
        if is_prod:
            if self.JWT_SECRET in insecure_markers or len(self.JWT_SECRET) < 32:
                raise RuntimeError("Production requires a strong JWT_SECRET (>= 32 chars).")
            if self.X_SENTINEL_AGENT_KEY in insecure_markers or len(self.X_SENTINEL_AGENT_KEY) < 24:
                raise RuntimeError("Production requires a strong X_SENTINEL_AGENT_KEY (>= 24 chars).")
            if self.VAULT_MASTER_KEY in insecure_markers or len(self.VAULT_MASTER_KEY) < 32:
                raise RuntimeError("Production requires a strong VAULT_MASTER_KEY (>= 32 chars).")
            # In production, TLS should be configured (warn but don't block — could be behind a reverse proxy)
            if not self.TLS_CERT_FILE:
                import logging
                logging.getLogger("sentinel.config").warning(
                    "Production deployment without TLS_CERT_FILE. "
                    "Ensure a TLS-terminating reverse proxy is in front of this server."
                )
        else:
            if self.JWT_SECRET in insecure_markers:
                self.JWT_SECRET = _load_or_create_dev_secret("JWT_SECRET", 32)
            if self.X_SENTINEL_AGENT_KEY in insecure_markers:
                self.X_SENTINEL_AGENT_KEY = f"sk_sentinel_{_load_or_create_dev_secret('X_SENTINEL_AGENT_KEY', 20)}"
            if self.VAULT_MASTER_KEY in insecure_markers:
                self.VAULT_MASTER_KEY = _load_or_create_dev_secret("VAULT_MASTER_KEY", 32)


settings = Settings()

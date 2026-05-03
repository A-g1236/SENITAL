import os
from dataclasses import dataclass, field


def _origins() -> list[str]:
    raw = os.environ.get("SENTINEL_CORS_ORIGINS", "http://localhost:3000")
    return [o.strip() for o in raw.split(",") if o.strip()]


@dataclass
class Config:
    SECRET_KEY: str = os.environ.get("SENTINEL_SECRET_KEY", "dev-secret-change-me")
    DATABASE_URL: str = os.environ.get(
        "SENTINEL_DATABASE_URL", "sqlite:///sentinel.db"
    )
    JWT_TTL_SECONDS: int = int(os.environ.get("SENTINEL_JWT_TTL", "28800"))  # 8h
    AGENT_API_KEY: str = os.environ.get("SENTINEL_AGENT_API_KEY", "sk_sentinel_demo")
    BLOCK_THRESHOLD: int = int(os.environ.get("SENTINEL_BLOCK_THRESHOLD", "60"))
    CORS_ORIGINS: list[str] = field(default_factory=_origins)

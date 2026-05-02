"""Agent configuration loader.

Order of precedence: explicit args > env vars > config file > defaults.
Config file lives at ~/.sentinel/config.json.
"""
from __future__ import annotations

import json
import os
import socket
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any


CONFIG_DIR = Path.home() / ".sentinel"
CONFIG_FILE = CONFIG_DIR / "config.json"


@dataclass
class AgentConfig:
    server_url: str = "http://127.0.0.1:8000"
    api_key: str = "sk_sentinel_demo"
    poll_interval_ms: int = 500
    hostname: str = field(default_factory=socket.gethostname)
    username: str = field(default_factory=lambda: os.environ.get("USER") or os.environ.get("USERNAME") or "unknown")
    block_threshold: int = 60
    log_level: str = "INFO"
    enable_clipboard: bool = True
    enable_network: bool = False  # network monitor stubbed for MVP

    def to_json(self) -> str:
        return json.dumps(asdict(self), indent=2)


def load_config(path: Path = CONFIG_FILE) -> AgentConfig:
    cfg = AgentConfig()
    if path.exists():
        try:
            data = json.loads(path.read_text())
            for k, v in data.items():
                if hasattr(cfg, k):
                    setattr(cfg, k, v)
        except (json.JSONDecodeError, OSError) as e:
            print(f"[sentinel] failed to read {path}: {e}; using defaults")

    # Env overrides
    for env_key, attr in [
        ("SENTINEL_SERVER_URL", "server_url"),
        ("SENTINEL_API_KEY", "api_key"),
        ("SENTINEL_LOG_LEVEL", "log_level"),
    ]:
        if env_key in os.environ:
            setattr(cfg, attr, os.environ[env_key])
    return cfg


def save_config(cfg: AgentConfig, path: Path = CONFIG_FILE) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(cfg.to_json())

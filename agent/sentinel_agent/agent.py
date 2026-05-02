"""Main agent loop.

Polls the clipboard at config.poll_interval_ms. On change, scans the content
locally for an early-exit decision, then reports to the server.

The local detector is identical to the backend detector — same regex catalog
— so the agent can short-circuit safe content without a server round-trip.
"""
from __future__ import annotations

import hashlib
import logging
import platform
import signal
import sys
import threading
import time
from pathlib import Path

# We share the backend's detection engine if it's importable; fall back to a
# bundled mini-engine otherwise.
try:
    BACKEND_ROOT = Path(__file__).resolve().parents[2] / "backend"
    sys.path.insert(0, str(BACKEND_ROOT))
    from app.detection import DetectionEngine  # type: ignore
    _USE_BACKEND_ENGINE = True
except ImportError:
    from .local_detector import DetectionEngine  # type: ignore
    _USE_BACKEND_ENGINE = False

from .clipboard import ClipboardUnavailable, get_reader
from .client import SentinelClient
from .config import AgentConfig, load_config

log = logging.getLogger("sentinel.agent")


def _setup_logging(level: str) -> None:
    logging.basicConfig(
        level=getattr(logging, level.upper(), logging.INFO),
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )


class SentinelAgent:
    def __init__(self, config: AgentConfig | None = None):
        self.config = config or load_config()
        _setup_logging(self.config.log_level)
        self._stop = threading.Event()
        self._engine = DetectionEngine()
        self._client = SentinelClient(self.config.server_url, self.config.api_key)
        self._last_hash: str | None = None
        try:
            self._read_clipboard = get_reader()
            self._clipboard_ok = True
        except ClipboardUnavailable as e:
            log.warning("clipboard disabled: %s", e)
            self._clipboard_ok = False

    def stop(self, *_args) -> None:
        log.info("stop requested")
        self._stop.set()

    @staticmethod
    def _hash(s: str) -> str:
        return hashlib.sha256(s.encode("utf-8", errors="replace")).hexdigest()

    @staticmethod
    def _classify(findings) -> str:
        """Pick a human-readable incident type from the highest-risk finding."""
        if not findings:
            return "Unspecified"
        top = max(findings, key=lambda f: f.risk_contribution)
        if top.type in {"ssn", "credit_card", "passport", "iban"}:
            return "PII to public AI"
        if top.type in {"aws_access_key", "aws_secret_key", "github_token", "github_oauth", "private_key"}:
            return "Credential exposure"
        if top.type == "medical_record":
            return "Healthcare PHI"
        if top.type == "db_connection":
            return "Database connection string"
        if top.type == "internal_url":
            return "Internal document"
        return "Detected sensitive content"

    def _process_clipboard_change(self, content: str) -> None:
        # Local pre-scan: free, no server hop.
        result = self._engine.scan(content)
        if result.risk_score == 0:
            return

        # Cap content snippet, never send more than 4 KB to the server.
        snippet = content[:4096]
        log.info(
            "incident detected: risk=%s findings=%s",
            result.risk_score,
            ",".join(f.type for f in result.findings),
        )

        # The destination is unknown from clipboard alone — the server-side
        # network/browser monitor would supply it. For clipboard incidents we
        # tag it as "(clipboard)".
        self._client.scan_and_report(
            content=snippet,
            destination="(clipboard)",
            source="clipboard",
            hostname=self.config.hostname,
            username=self.config.username,
        )

    def run(self) -> int:
        signal.signal(signal.SIGINT, self.stop)
        signal.signal(signal.SIGTERM, self.stop)

        log.info(
            "starting (host=%s user=%s engine=%s server=%s)",
            self.config.hostname,
            self.config.username,
            "shared" if _USE_BACKEND_ENGINE else "bundled",
            self.config.server_url,
        )

        if not self._clipboard_ok or not self.config.enable_clipboard:
            log.warning("clipboard monitor disabled — agent will idle")

        sleep_s = self.config.poll_interval_ms / 1000.0
        while not self._stop.is_set():
            if self._clipboard_ok and self.config.enable_clipboard:
                try:
                    content = self._read_clipboard()
                except Exception as e:  # noqa: BLE001 — never crash the loop
                    log.exception("clipboard read failed: %s", e)
                    content = ""
                if content:
                    h = self._hash(content)
                    if h != self._last_hash:
                        self._last_hash = h
                        try:
                            self._process_clipboard_change(content)
                        except Exception as e:  # noqa: BLE001
                            log.exception("processing failed: %s", e)
            self._stop.wait(sleep_s)

        log.info("stopped (queued incidents: %d)", self._client.queue_size)
        return 0


def main() -> int:
    return SentinelAgent().run()


if __name__ == "__main__":
    sys.exit(main())

"""HTTP client for talking to the Sentinel backend.

Uses urllib (stdlib) to avoid an extra dependency. Implements:
- exponential backoff retry on 5xx / network errors
- offline queue (in-memory) for incidents that fail to deliver
- optional TLS client certificate (mTLS) for authenticated transport
"""
from __future__ import annotations

import json
import logging
import os
import ssl
import time
import urllib.error
import urllib.request
import sqlite3
from pathlib import Path
from typing import Any

log = logging.getLogger("sentinel.client")


def _build_ssl_context() -> ssl.SSLContext | None:
    """Build an SSL context for agent-to-server mTLS when certs are configured.

    Environment variables:
      SENTINEL_TLS_CERT   — path to the agent's client certificate (PEM)
      SENTINEL_TLS_KEY    — path to the agent's private key (PEM)
      SENTINEL_TLS_CA     — path to the CA bundle to verify the server
      SENTINEL_TLS_VERIFY — set to 'false' to skip server cert verification (dev only)
    """
    cert = os.getenv("SENTINEL_TLS_CERT", "")
    key = os.getenv("SENTINEL_TLS_KEY", "")
    ca = os.getenv("SENTINEL_TLS_CA", "")
    verify = os.getenv("SENTINEL_TLS_VERIFY", "true").lower() not in ("false", "0", "no")

    # No TLS config — plain HTTP (dev mode)
    if not cert and not ca:
        return None

    ctx = ssl.create_default_context()

    if ca and os.path.isfile(ca):
        ctx.load_verify_locations(ca)
    elif not verify:
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE
        log.warning("TLS server verification disabled — development only")

    if cert and os.path.isfile(cert):
        key_file = key if key and os.path.isfile(key) else None
        ctx.load_cert_chain(certfile=cert, keyfile=key_file)
        log.info("mTLS client certificate loaded: %s", cert)

    return ctx


class SentinelClient:
    def __init__(self, server_url: str, api_key: str, max_queue: int = 1000):
        self.server_url = server_url.rstrip("/")
        self.api_key = api_key
        self._ssl_context = _build_ssl_context()

        db_path = Path.home() / ".sentinel_agent_queue.db"
        self.db = sqlite3.connect(str(db_path), check_same_thread=False)
        self.db.execute("CREATE TABLE IF NOT EXISTS queue (id INTEGER PRIMARY KEY, payload TEXT)")
        self.db.commit()

    def _post(self, path: str, payload: dict[str, Any], retries: int = 3) -> dict[str, Any] | None:
        url = f"{self.server_url}{path}"
        body = json.dumps(payload).encode()
        for attempt in range(retries):
            req = urllib.request.Request(
                url,
                data=body,
                headers={
                    "Content-Type": "application/json",
                    "X-Sentinel-Agent-Key": self.api_key,
                },
                method="POST",
            )
            try:
                with urllib.request.urlopen(
                    req, timeout=10, context=self._ssl_context
                ) as resp:
                    raw = resp.read()
                    if not raw:
                        return {}
                    return json.loads(raw)
            except urllib.error.HTTPError as e:
                if 400 <= e.code < 500:
                    log.warning("client error %s on %s", e.code, path)
                    return None
                log.warning("server error %s on %s (attempt %d)", e.code, path, attempt + 1)
            except (urllib.error.URLError, OSError) as e:
                log.warning("network error on %s: %s (attempt %d)", path, e, attempt + 1)
            time.sleep(min(2 ** attempt, 10))
        return None

    def scan_and_report(
        self, content: str, *, destination: str, source: str, hostname: str, username: str,
    ) -> dict[str, Any] | None:
        payload = {
            "content": content,
            "destination": destination,
            "source": source,
            "hostname": hostname,
            "username": username,
            "report": True,
        }
        result = self._post("/api/sentinel/v1/scan", payload)
        if result is None:
            self.db.execute("INSERT INTO queue (payload) VALUES (?)", (json.dumps(payload),))
            self.db.commit()
            log.info("queued incident, queue size=%d", self.queue_size)
        else:
            self._drain_queue()
        return result

    def _drain_queue(self) -> None:
        cursor = self.db.cursor()
        cursor.execute("SELECT id, payload FROM queue ORDER BY id ASC")
        rows = cursor.fetchall()
        for row in rows:
            payload = json.loads(row[1])
            r = self._post("/api/sentinel/v1/scan", payload, retries=1)
            if r is None:
                return  # still failing — try later
            self.db.execute("DELETE FROM queue WHERE id = ?", (row[0],))
            self.db.commit()

    def send_telemetry(self, batch: list[dict[str, Any]], hostname: str, username: str) -> None:
        """Upload activity telemetry batch. Fails silently on network errors
        and queues if needed (though dropping telemetry is better than filling disk if backend is fully down).
        """
        if not batch:
            return

        payload = {
            "hostname": hostname,
            "username": username,
            "batch": batch
        }

        result = self._post("/api/sentinel/v1/telemetry", payload, retries=1)
        if result is None:
            # We don't queue telemetry to SQLite to prevent massive DB bloat if offline for days.
            # Only incidents go to the durable queue.
            log.warning("Dropped %d telemetry events due to connectivity issues", len(batch))
        else:
            log.debug("Uploaded %d telemetry events", len(batch))

    @property
    def queue_size(self) -> int:
        cursor = self.db.cursor()
        cursor.execute("SELECT COUNT(*) FROM queue")
        return cursor.fetchone()[0]

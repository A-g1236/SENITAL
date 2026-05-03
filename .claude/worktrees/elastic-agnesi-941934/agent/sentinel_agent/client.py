"""HTTP client for talking to the Sentinel backend.

Uses urllib (stdlib) to avoid an extra dependency. Implements:
- exponential backoff retry on 5xx / network errors
- offline queue (in-memory) for incidents that fail to deliver
"""
from __future__ import annotations

import json
import logging
import time
import urllib.error
import urllib.request
from collections import deque
from typing import Any

log = logging.getLogger("sentinel.client")


class SentinelClient:
    def __init__(self, server_url: str, api_key: str, max_queue: int = 1000):
        self.server_url = server_url.rstrip("/")
        self.api_key = api_key
        self._queue: deque[dict[str, Any]] = deque(maxlen=max_queue)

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
                with urllib.request.urlopen(req, timeout=10) as resp:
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
        result = self._post("/api/v1/scan", payload)
        if result is None:
            self._queue.append(payload)
            log.info("queued incident, queue size=%d", len(self._queue))
        else:
            self._drain_queue()
        return result

    def _drain_queue(self) -> None:
        while self._queue:
            payload = self._queue[0]
            r = self._post("/api/v1/scan", payload, retries=1)
            if r is None:
                return  # still failing — try later
            self._queue.popleft()

    @property
    def queue_size(self) -> int:
        return len(self._queue)

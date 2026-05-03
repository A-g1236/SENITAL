"""SIEM/Webhook integration service.

Forwards incidents and security events to configured SIEM providers
(e.g., Splunk HEC, Sumo Logic, or generic webhook) in JSON format.
"""
from __future__ import annotations

import json
import logging
import os
import urllib.error
import urllib.request
from typing import Any

log = logging.getLogger(__name__)

def forward_to_siem(event_type: str, data: dict[str, Any], timeout: float = 5.0) -> bool:
    """
    Forward an event to a configured SIEM or Webhook endpoint.
    Expects SENTINEL_SIEM_WEBHOOK_URL to be set.
    """
    webhook_url = os.environ.get("SENTINEL_SIEM_WEBHOOK_URL", "").strip()
    if not webhook_url:
        return True # Silently succeed if not configured

    payload = {
        "event_type": event_type,
        "source": "sentinel",
        "data": data,
    }
    
    # Optional authorization header if configured
    auth_header = os.environ.get("SENTINEL_SIEM_AUTH_HEADER", "").strip()
    headers = {"Content-Type": "application/json"}
    if auth_header:
        headers["Authorization"] = auth_header

    req = urllib.request.Request(
        webhook_url,
        data=json.dumps(payload).encode("utf-8"),
        headers=headers,
        method="POST",
    )
    
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return 200 <= resp.status < 300
    except urllib.error.URLError as e:
        log.warning("SIEM forward failed: %s", e)
        return False

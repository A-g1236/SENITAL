"""Heartbeat & policy sync module.

Sends periodic heartbeat payloads to the Sentinel backend including system
metrics, component health, and agent version info.  Receives policy updates
and remote commands in the heartbeat response.
"""
from __future__ import annotations

import json
import logging
import os
import platform
import time
import threading
import uuid
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from typing import Any, Callable, Dict, List, Optional

try:
    import psutil
except ImportError:
    psutil = None

from .client import SentinelClient
from .config import AgentConfig

log = logging.getLogger("sentinel.heartbeat")


@dataclass
class ComponentHealth:
    name: str
    status: str = "healthy"  # healthy | degraded | critical
    message: str = ""


@dataclass
class HeartbeatPayload:
    device_id: str
    hostname: str
    username: str
    ip_address: str
    mac_address: str = ""
    platform_name: str = ""
    architecture: str = ""
    os_version: str = ""
    agent_version: str = "1.0.0"
    policy_version: str = ""
    status: str = "online"
    uptime_seconds: int = 0
    cpu_usage: float = 0.0
    memory_usage: float = 0.0
    disk_usage: float = 0.0
    network_bytes_sent: int = 0
    network_bytes_received: int = 0
    incident_count: int = 0
    blocked_requests: int = 0
    active_window: str = ""
    components: Dict[str, Any] = field(default_factory=dict)
    timestamp: str = ""

    def to_dict(self) -> dict:
        d = asdict(self)
        d["timestamp"] = datetime.now(timezone.utc).isoformat()
        return d


def _get_device_id(config_dir: str = "") -> str:
    """Persist a unique device UUID across restarts."""
    cfg = config_dir or os.path.join(os.path.expanduser("~"), ".sentinel")
    os.makedirs(cfg, exist_ok=True)
    id_file = os.path.join(cfg, "device_id")
    if os.path.exists(id_file):
        return open(id_file).read().strip()
    did = str(uuid.uuid4())
    with open(id_file, "w") as f:
        f.write(did)
    return did


def _collect_metrics() -> dict:
    """Collect CPU / mem / disk / network metrics via psutil."""
    if not psutil:
        return {"cpu": 0.0, "mem": 0.0, "disk": 0.0, "net_sent": 0, "net_recv": 0}
    try:
        cpu = psutil.cpu_percent(interval=0.5)
        mem = psutil.virtual_memory().percent
        disk = psutil.disk_usage("/").percent
        net = psutil.net_io_counters()
        return {
            "cpu": cpu,
            "mem": mem,
            "disk": disk,
            "net_sent": net.bytes_sent,
            "net_recv": net.bytes_recv,
        }
    except Exception:
        return {"cpu": 0.0, "mem": 0.0, "disk": 0.0, "net_sent": 0, "net_recv": 0}


def _get_mac_address() -> str:
    try:
        mac = uuid.getnode()
        return ":".join(f"{(mac >> i) & 0xFF:02x}" for i in range(40, -1, -8))
    except Exception:
        return ""


def _get_ip_address() -> str:
    import socket
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


class HeartbeatManager:
    """Background heartbeat sender with policy sync."""

    def __init__(
        self,
        config: AgentConfig,
        client: SentinelClient,
        *,
        on_policy_update: Optional[Callable[[dict], None]] = None,
        on_command: Optional[Callable[[dict], None]] = None,
    ):
        self.config = config
        self.client = client
        self._stop = threading.Event()
        self._thread: Optional[threading.Thread] = None
        self._on_policy_update = on_policy_update
        self._on_command = on_command
        self._start_time = time.time()
        self._device_id = _get_device_id()
        self._incident_count = 0
        self._blocked_count = 0
        self._policy_version = ""
        self._components: Dict[str, ComponentHealth] = {}
        self.active_window = ""

    # ── public helpers ──────────────────────────────────────────────
    def increment_incidents(self) -> None:
        self._incident_count += 1

    def increment_blocked(self) -> None:
        self._blocked_count += 1

    def set_component_health(self, name: str, status: str, message: str = "") -> None:
        self._components[name] = ComponentHealth(name=name, status=status, message=message)

    # ── lifecycle ───────────────────────────────────────────────────
    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._loop, daemon=True, name="SentinelHeartbeat")
        self._thread.start()
        log.info("Heartbeat manager started (interval=%ds)", self.config.heartbeat_interval_s)

    def stop(self) -> None:
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=3)
            self._thread = None
        log.info("Heartbeat manager stopped")

    # ── internal ────────────────────────────────────────────────────
    def _build_payload(self) -> HeartbeatPayload:
        m = _collect_metrics()
        return HeartbeatPayload(
            device_id=self._device_id,
            hostname=self.config.hostname,
            username=self.config.username,
            ip_address=_get_ip_address(),
            mac_address=_get_mac_address(),
            platform_name=platform.system().lower(),
            architecture=platform.machine(),
            os_version=platform.version(),
            agent_version="1.0.0",
            policy_version=self._policy_version,
            status="online",
            uptime_seconds=int(time.time() - self._start_time),
            cpu_usage=m["cpu"],
            memory_usage=m["mem"],
            disk_usage=m["disk"],
            network_bytes_sent=m["net_sent"],
            network_bytes_received=m["net_recv"],
            incident_count=self._incident_count,
            blocked_requests=self._blocked_count,
            active_window=self.active_window,
            components={k: asdict(v) for k, v in self._components.items()},
        )

    def _send(self) -> None:
        payload = self._build_payload()
        result = self.client._post("/api/sentinel/v1/heartbeat", payload.to_dict())
        if result is None:
            log.warning("Heartbeat delivery failed")
            return

        # Handle policy updates
        if result.get("policyUpdate"):
            self._policy_version = result["policyUpdate"].get("version", "")
            if self._on_policy_update:
                try:
                    self._on_policy_update(result["policyUpdate"])
                except Exception as e:
                    log.exception("Policy update handler error: %s", e)

        # Handle remote commands
        for cmd in result.get("commands", []):
            if self._on_command:
                try:
                    self._on_command(cmd)
                except Exception as e:
                    log.exception("Command handler error: %s", e)

    def _loop(self) -> None:
        interval = getattr(self.config, "heartbeat_interval_s", 60)
        while not self._stop.is_set():
            try:
                self._send()
            except Exception as e:
                log.exception("Heartbeat loop error: %s", e)
            self._stop.wait(interval)

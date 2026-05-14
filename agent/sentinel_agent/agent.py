"""Main Sentinel endpoint agent.

Coordinates all monitoring subsystems:
  - Clipboard monitoring with content scanning
  - Network connection monitoring
  - File system integrity monitoring
  - Process monitoring with policy enforcement
  - USB device monitoring
  - Heartbeat with server-side policy sync
  - Remote command execution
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

# Share the backend's detection engine if importable; fall back to bundled.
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
from .heartbeat import HeartbeatManager
from .network import NetworkMonitor
from .fs_monitor import FileSystemMonitor
from .process_monitor import ProcessMonitor
from .usb_monitor import USBMonitor
from .activity_monitor import ActivityMonitor

log = logging.getLogger("sentinel.agent")


def _setup_logging(level: str) -> None:
    logging.basicConfig(
        level=getattr(logging, level.upper(), logging.INFO),
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )


class SentinelAgent:
    """Enterprise endpoint security agent."""

    def __init__(self, config: AgentConfig | None = None):
        self.config = config or load_config()
        _setup_logging(self.config.log_level)
        self._stop = threading.Event()
        self._engine = DetectionEngine()
        self._client = SentinelClient(self.config.server_url, self.config.api_key)
        self._last_hash: str | None = None

        # ── Clipboard ─────────────────────────────────────
        try:
            self._read_clipboard = get_reader()
            self._clipboard_ok = True
        except ClipboardUnavailable as e:
            log.warning("clipboard disabled: %s", e)
            self._clipboard_ok = False

        # ── Heartbeat ─────────────────────────────────────
        self._heartbeat = HeartbeatManager(
            config=self.config,
            client=self._client,
            on_policy_update=self._handle_policy_update,
            on_command=self._handle_remote_command,
        )

        # ── Monitoring subsystems ─────────────────────────
        self._network_monitor = NetworkMonitor(callback=self._on_network_violation)
        self._fs_monitor = FileSystemMonitor(callback=self._on_fs_violation)
        self._process_monitor = ProcessMonitor(
            blocked_processes=self.config.blocked_processes,
            callback=self._on_process_event,
        )
        self._usb_monitor = USBMonitor(
            callback=self._on_usb_event,
        )
        self._activity_monitor = ActivityMonitor(
            callback=self._on_telemetry_batch,
            interval=30.0
        )

    # ═══════════════════════════════════════════════════════════
    # EVENT CALLBACKS
    # ═══════════════════════════════════════════════════════════

    def _on_network_violation(self, domain: str, proc_name: str) -> None:
        log.warning("network violation: process %r -> %s", proc_name, domain)
        self._heartbeat.increment_incidents()
        self._client.scan_and_report(
            content=f"Outbound connection to {domain} by {proc_name}",
            destination=domain,
            source="network",
            hostname=self.config.hostname,
            username=self.config.username,
        )

    def _on_fs_violation(self, event_type: str, filepath: str) -> None:
        log.warning("fs violation: %s on %s", event_type, filepath)
        self._heartbeat.increment_incidents()
        self._client.scan_and_report(
            content=f"Sensitive file modified: {filepath}",
            destination="local_fs",
            source="filesystem",
            hostname=self.config.hostname,
            username=self.config.username,
        )

    def _on_process_event(self, event_type: str, proc) -> None:
        log.warning("process event: %s — %s (pid=%d)", event_type, proc.name, proc.pid)
        if event_type == "blocked_process":
            self._heartbeat.increment_blocked()
            self._heartbeat.increment_incidents()
            self._client.scan_and_report(
                content=f"Blocked process execution: {proc.name} (pid={proc.pid}, path={proc.path})",
                destination="process_control",
                source="process_monitor",
                hostname=self.config.hostname,
                username=self.config.username,
            )

    def _on_usb_event(self, event_type: str, device) -> None:
        log.info("USB event: %s — %s (%s:%s)", event_type, device.name, device.vendor_id, device.product_id)
        if event_type in ("usb_blocked", "usb_unauthorized"):
            self._heartbeat.increment_blocked()
            self._heartbeat.increment_incidents()
            self._client.scan_and_report(
                content=f"USB device policy violation: {device.name} ({device.vendor_id}:{device.product_id})",
                destination="usb_control",
                source="usb_monitor",
                hostname=self.config.hostname,
                username=self.config.username,
            )

    def _on_telemetry_batch(self, batch) -> None:
        if batch:
            self._client.send_telemetry(batch, hostname=self.config.hostname, username=self.config.username)

    # ═══════════════════════════════════════════════════════════
    # POLICY & COMMAND HANDLERS
    # ═══════════════════════════════════════════════════════════

    def _handle_policy_update(self, policy: dict) -> None:
        log.info("Received policy update: version=%s", policy.get("version", "?"))
        # Update blocked process list
        blocked = policy.get("blockedProcesses", [])
        if blocked:
            self._process_monitor.update_blocked_list(blocked)
        # Update block threshold
        if "blockThreshold" in policy:
            self.config.block_threshold = policy["blockThreshold"]

    def _handle_remote_command(self, cmd: dict) -> None:
        cmd_type = cmd.get("commandType", "")
        log.info("Received remote command: %s (id=%s)", cmd_type, cmd.get("id", "?"))

        if cmd_type == "collect_logs":
            log.info("Collecting logs for remote retrieval...")
        elif cmd_type == "restart_service":
            log.info("Service restart requested — scheduling...")
        elif cmd_type == "update_now":
            log.info("Update check requested...")
        elif cmd_type == "run_scan":
            log.info("Full system scan requested...")
        else:
            log.warning("Unknown command type: %s", cmd_type)

    # ═══════════════════════════════════════════════════════════
    # CLIPBOARD PROCESSING
    # ═══════════════════════════════════════════════════════════

    @staticmethod
    def _hash(s: str) -> str:
        return hashlib.sha256(s.encode("utf-8", errors="replace")).hexdigest()

    def _process_clipboard_change(self, content: str) -> None:
        result = self._engine.scan(content)
        if result.risk_score == 0:
            return

        snippet = content[:4096]
        log.info(
            "incident detected: risk=%s findings=%s",
            result.risk_score,
            ",".join(f.type for f in result.findings),
        )
        self._heartbeat.increment_incidents()
        if result.risk_score >= self.config.block_threshold:
            self._heartbeat.increment_blocked()

        self._client.scan_and_report(
            content=snippet,
            destination="(clipboard)",
            source="clipboard",
            hostname=self.config.hostname,
            username=self.config.username,
        )

    # ═══════════════════════════════════════════════════════════
    # LIFECYCLE
    # ═══════════════════════════════════════════════════════════

    def stop(self, *_args) -> None:
        log.info("stop requested")
        self._stop.set()
        self._heartbeat.stop()
        self._network_monitor.stop()
        self._fs_monitor.stop()
        self._process_monitor.stop()
        self._usb_monitor.stop()
        self._activity_monitor.stop()

    def run(self) -> int:
        signal.signal(signal.SIGINT, self.stop)
        signal.signal(signal.SIGTERM, self.stop)

        log.info(
            "╔══════════════════════════════════════════════════╗"
        )
        log.info(
            "║       SENTINEL ENDPOINT SECURITY AGENT          ║"
        )
        log.info(
            "╠══════════════════════════════════════════════════╣"
        )
        log.info(
            "║  Host: %-41s ║", self.config.hostname
        )
        log.info(
            "║  User: %-41s ║", self.config.username
        )
        log.info(
            "║  Engine: %-39s ║", "shared" if _USE_BACKEND_ENGINE else "bundled"
        )
        log.info(
            "║  Server: %-39s ║", self.config.server_url
        )
        log.info(
            "║  Platform: %-37s ║", platform.system()
        )
        log.info(
            "╚══════════════════════════════════════════════════╝"
        )

        # Start all subsystems
        self._heartbeat.start()
        self._heartbeat.set_component_health("heartbeat", "healthy", "Running")

        if self.config.enable_network:
            self._network_monitor.start()
            self._heartbeat.set_component_health("network_monitor", "healthy")

        if self.config.enable_filesystem:
            self._fs_monitor.start()
            self._heartbeat.set_component_health("filesystem_monitor", "healthy")

        if self.config.enable_process_monitor:
            self._process_monitor.start()
            self._heartbeat.set_component_health("process_monitor", "healthy")

        if self.config.enable_usb_monitor:
            self._usb_monitor.start()
            self._heartbeat.set_component_health("usb_monitor", "healthy")

        self._activity_monitor.start()
        self._heartbeat.set_component_health("activity_monitor", "healthy")

        if self._clipboard_ok and self.config.enable_clipboard:
            self._heartbeat.set_component_health("clipboard_monitor", "healthy")
        else:
            self._heartbeat.set_component_health("clipboard_monitor", "degraded", "Disabled or unavailable")

        # Main clipboard polling loop
        sleep_s = self.config.poll_interval_ms / 1000.0
        while not self._stop.is_set():
            if self._clipboard_ok and self.config.enable_clipboard:
                try:
                    content = self._read_clipboard()
                except Exception as e:
                    log.exception("clipboard read failed: %s", e)
                    content = ""
                if content:
                    h = self._hash(content)
                    if h != self._last_hash:
                        self._last_hash = h
                        try:
                            self._process_clipboard_change(content)
                        except Exception as e:
                            log.exception("processing failed: %s", e)
            self._stop.wait(sleep_s)

        log.info("Agent stopped (queued incidents: %d)", self._client.queue_size)
        return 0


def main() -> int:
    return SentinelAgent().run()


if __name__ == "__main__":
    sys.exit(main())

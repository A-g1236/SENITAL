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

try:
    import psutil
except ImportError:
    psutil = None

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
from .network import NetworkMonitor, block_domain, unblock_domain, valid_domain
from .active_window import ActiveWindowMonitor, is_shadow_ai_window
from .fs_monitor import FileSystemMonitor
from .process_monitor import ProcessMonitor
from .usb_monitor import USBMonitor
from .activity_monitor import ActivityMonitor
from .self_healing import SelfHealingMonitor
from .hardware import HardwareMonitor
from .discovery_monitor import DiscoveryMonitor
from .remote_desktop import RemoteDesktop

log = logging.getLogger("sentinel.agent")


def _restrict_quarantine_acl(path: Path) -> bool:
    """Limit Windows quarantine access to SYSTEM and local Administrators."""
    if platform.system() != "Windows":
        return True
    try:
        import subprocess
        result = subprocess.run(
            ["icacls", str(path), "/inheritance:r", "/grant:r",
             "*S-1-5-18:(F)", "*S-1-5-32-544:(F)"],
            capture_output=True,
            text=True,
            timeout=10,
            check=False,
        )
        if result.returncode != 0:
            log.warning("Quarantine ACL restriction degraded for %s: %s", path, (result.stderr or result.stdout).strip())
            return False
        return True
    except (OSError, subprocess.TimeoutExpired) as e:
        log.warning("Quarantine ACL restriction unavailable for %s: %s", path, e)
        return False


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
        self._blocked_domains: set[str] = set()
        self._applied_blocked_domains: set[str] = set()
        self._blocked_apps: set[str] = set()
        self._policy_blocked_processes = {p.lower() for p in self.config.blocked_processes if isinstance(p, str)}
        self._enforcement_level = "monitor"
        self._shadow_window_last_report = 0.0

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
        self._self_healing = SelfHealingMonitor(callback=self._on_autonomous_event)
        self._hardware = HardwareMonitor(callback=self._on_autonomous_event)
        self._discovery = DiscoveryMonitor(callback=self._on_autonomous_event)
        self._active_window = ActiveWindowMonitor()
        
        # Will be initialized once device_id is available
        self._remote_desktop = None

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

    def _on_autonomous_event(self, source: str, message: str) -> None:
        # source can be self_healing, hardware_degradation, iot_discovery
        self._client.scan_and_report(
            content=message,
            destination="autonomous_ops",
            source=source,
            hostname=self.config.hostname,
            username=self.config.username,
        )

    def _on_telemetry_batch(self, batch) -> None:
        if batch:
            self._client.send_telemetry(batch, hostname=self.config.hostname, username=self.config.username)
            # Scan new URLs asynchronously
            for item in batch:
                url = item.get("url")
                if url and url.startswith("http"):
                    threading.Thread(target=self._scan_website, args=(url,), daemon=True).start()

    def _scan_website(self, url: str) -> None:
        try:
            import urllib.request
            log.info("Scanning website content for: %s", url)
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
            with urllib.request.urlopen(req, timeout=5) as response:
                content = response.read().decode('utf-8', errors='ignore')
                
                # Scan first 10KB to avoid performance hits
                snippet = content[:10240]
                result = self._engine.scan(snippet)
                if result.risk_score > 0:
                    log.warning("Website scan alert: %s (risk=%s)", url, result.risk_score)
                    self._heartbeat.increment_incidents()
                    if result.risk_score >= self.config.block_threshold:
                        self._heartbeat.increment_blocked()
                        
                    self._client.scan_and_report(
                        content=f"Detected malicious/AI content on {url}:\n{snippet[:512]}",
                        destination=url,
                        source="website_scanner",
                        hostname=self.config.hostname,
                        username=self.config.username,
                    )
        except Exception as e:
            log.debug("Website scan failed for %s: %s", url, e)

    # ═══════════════════════════════════════════════════════════
    # POLICY & COMMAND HANDLERS
    # ═══════════════════════════════════════════════════════════

    def _handle_policy_update(self, policy: dict) -> None:
        log.info("Received policy update: version=%s", policy.get("version", "?"))
        # Update blocked process list
        blocked = policy.get("blockedProcesses", [])
        if not isinstance(blocked, (list, tuple, set)):
            blocked = []
        domains = policy.get("blockedDomains", [])
        apps = policy.get("blockedApps", [])
        if not isinstance(domains, (list, tuple, set)):
            domains = []
        if not isinstance(apps, (list, tuple, set)):
            apps = []
        new_domains = ({d.strip().rstrip(".").lower() for d in domains if isinstance(d, str) and valid_domain(d)}
                       if "blockedDomains" in policy else set(self._blocked_domains))
        if "blockedApps" in policy:
            self._blocked_apps = {a.strip().lower() for a in apps if isinstance(a, str) and a.strip()}
        if "blockedProcesses" in policy:
            self._policy_blocked_processes = {p.strip().lower() for p in blocked if isinstance(p, str) and p.strip()}
        blocked_processes = set(self._policy_blocked_processes)
        self._blocked_domains = new_domains
        self._network_monitor.update_blocked_domains(new_domains)
        level = str(policy.get("enforcementLevel", self._enforcement_level)).lower()
        self._enforcement_level = level if level in {"monitor", "warn", "block"} else "monitor"
        self._process_monitor.update_blocked_list(list(blocked_processes | (self._blocked_apps if self._enforcement_level == "block" else set())))
        self._process_monitor.set_enforcement(self._enforcement_level == "block")
        if self._enforcement_level == "block":
            for domain in self._applied_blocked_domains - new_domains:
                unblock_domain(domain)
            failed = [d for d in new_domains if not block_domain(d)]
            self._applied_blocked_domains = new_domains - set(failed)
            if failed:
                log.warning("hosts_blocking degraded for %d policy domains (administrator/root access may be required)", len(failed))
        else:
            for domain in self._applied_blocked_domains:
                unblock_domain(domain)
            self._applied_blocked_domains.clear()
        # Update block threshold
        if "blockThreshold" in policy:
            self.config.block_threshold = policy["blockThreshold"]

    def _handle_remote_command(self, cmd: dict) -> None:
        cmd_type = cmd.get("commandType", "")
        log.info("Received remote command: %s (id=%s)", cmd_type, cmd.get("id", "?"))

        if cmd_type == "collect_logs":
            log.info("Collecting deep forensics snapshot...")
            try:
                import json
                procs = []
                if psutil:
                    for p in psutil.process_iter(['pid', 'name', 'username', 'cmdline']):
                        try:
                            procs.append(p.info)
                        except Exception:
                            pass
                    
                    conns = []
                    for c in psutil.net_connections(kind='inet'):
                        conns.append({
                            "fd": c.fd, "family": str(c.family), "type": str(c.type),
                            "laddr": str(c.laddr), "raddr": str(c.raddr), "status": c.status, "pid": c.pid
                        })
                    
                    mem = psutil.virtual_memory()
                    forensics = {
                        "processes": procs[:100], # limit size
                        "network_connections": conns,
                        "memory": {"total": mem.total, "available": mem.available, "percent": mem.percent}
                    }
                else:
                    forensics = {"error": "psutil not available"}
                
                self._client.scan_and_report(
                    content=f"Forensics Snapshot:\n{json.dumps(forensics, indent=2)[:3500]}",
                    destination="forensics",
                    source="forensics_collector",
                    hostname=self.config.hostname,
                    username=self.config.username,
                )
            except Exception as e:
                log.error("Forensics collection failed: %s", e)
        elif cmd_type == "restart_service":
            log.info("Service restart requested — scheduling...")
        elif cmd_type == "update_now":
            log.info("Update check requested...")
        elif cmd_type == "run_scan":
            log.info("Full system scan requested...")
        elif cmd_type == "execute":
            log.warning("Rejected arbitrary remote execute command; only named diagnostic actions are supported")
            self._client.scan_and_report(
                content="Command execution rejected: arbitrary remote commands are not permitted",
                destination="remote_command_result",
                source="remote_execution",
                hostname=self.config.hostname,
                username=self.config.username,
            )
        elif cmd_type == "start_stream":
            if not self._remote_desktop:
                self._remote_desktop = RemoteDesktop(self._client, self._heartbeat._device_id)
            self._remote_desktop.start_streaming()
            log.warning("Remote Desktop streaming started")

        elif cmd_type == "stop_stream":
            if self._remote_desktop:
                self._remote_desktop.stop_streaming()
            log.warning("Remote Desktop streaming stopped")

        elif cmd_type == "block_domain":
            domain = cmd.get("payload", "")
            if domain:
                log.warning("Dynamic Web Blocking: Sinkholing %s", domain)
                from .network import block_domain
                block_domain(domain)
                
        elif cmd_type == "unblock_domain":
            domain = cmd.get("payload", "")
            if domain:
                log.info("Dynamic Web Unblocking: Restoring %s", domain)
                from .network import unblock_domain
                unblock_domain(domain)

        elif cmd_type == "remote_input":
            if self._remote_desktop:
                self._remote_desktop.handle_input(cmd.get("payload", {}))
                
        elif cmd_type == "deploy_patch":
            log.warning("Rejected unsigned remote patch script; signed package updates are not configured")

        elif cmd_type == "lock_device":
            log.warning("Executing remote OS lock...")
            try:
                import subprocess
                plat = platform.system()
                if plat == "Darwin":
                    subprocess.run(["/System/Library/CoreServices/Menu Extras/User.menu/Contents/Resources/CGSession", "-suspend"], check=False)
                elif plat == "Windows":
                    subprocess.run(["rundll32.exe", "user32.dll,LockWorkStation"], check=False)
                elif plat == "Linux":
                    subprocess.run(["loginctl", "lock-session"], check=False)
            except Exception as e:
                log.error("Failed to lock device: %s", e)

        elif cmd_type == "get_software_inventory":
            log.info("Collecting software inventory...")
            try:
                import subprocess
                plat = platform.system()
                output = ""
                if plat == "Darwin":
                    res = subprocess.run(["system_profiler", "SPApplicationsDataType"], capture_output=True, text=True, timeout=30)
                    output = res.stdout
                elif plat == "Windows":
                    res = subprocess.run(["wmic", "product", "get", "name,version"], capture_output=True, text=True, timeout=30)
                    output = res.stdout
                elif plat == "Linux":
                    res = subprocess.run(["dpkg", "-l"], capture_output=True, text=True, timeout=30)
                    output = res.stdout
                
                self._client.scan_and_report(
                    content=output[:4096] if output else "Inventory collection yielded no data.",
                    destination="software_inventory",
                    source="uem_inventory",
                    hostname=self.config.hostname,
                    username=self.config.username,
                )
            except Exception as e:
                log.error("Failed to collect inventory: %s", e)

        elif cmd_type == "wipe_device":
            log.critical("FATAL: ENTERPRISE WIPE COMMAND RECEIVED.")
            try:
                import os, sys
                from pathlib import Path
                cfg_path = Path(os.path.expanduser("~/.sentinel/config.json"))
                if cfg_path.exists():
                    cfg_path.unlink()
                
                db_path = Path(os.path.expanduser("~/.sentinel_agent_queue.db"))
                if db_path.exists():
                    db_path.unlink()
                    
                log.critical("Wipe complete. Terminating agent.")
                os._exit(0)
            except Exception as e:
                log.error("Wipe failed: %s", e)
                
        elif cmd_type == "isolate_network":
            log.warning("Initiating network isolation...")
            try:
                import subprocess
                plat = platform.system()
                if plat == "Darwin":
                    import urllib.parse
                    parsed_url = urllib.parse.urlparse(self.config.server_url)
                    server_ip = parsed_url.hostname or "127.0.0.1"
                    pf_rule = f"block drop all\npass out to {server_ip}\npass in from {server_ip}\n"
                    with open("/tmp/sentinel_isolate.conf", "w") as f:
                        f.write(pf_rule)
                    subprocess.run(["sudo", "pfctl", "-e", "-f", "/tmp/sentinel_isolate.conf"], check=False)
                elif plat == "Windows":
                    subprocess.run(["netsh", "advfirewall", "set", "allprofiles", "firewallpolicy", "blockinbound,blockoutbound"], check=False)
                elif plat == "Linux":
                    subprocess.run(["sudo", "iptables", "-P", "INPUT", "DROP"], check=False)
                    subprocess.run(["sudo", "iptables", "-P", "OUTPUT", "DROP"], check=False)

                self._client.scan_and_report(
                    content="Network isolation engaged successfully. Host is quarantined.",
                    destination="firewall",
                    source="network_isolation",
                    hostname=self.config.hostname,
                    username=self.config.username,
                )
            except Exception as e:
                log.error("Network isolation failed: %s", e)
        elif cmd_type == "quarantine_file":
            filepath = cmd.get("payload", "")
            log.warning("Quarantining file: %s", filepath)
            if filepath:
                try:
                    import os, shutil
                    q_dir = Path("/var/lib/sentinel/quarantine") if platform.system() != "Windows" else Path("C:/ProgramData/Sentinel/Quarantine")
                    src = Path(filepath)
                    resolved = src.resolve(strict=True)
                    forbidden = [Path(p).resolve() for p in (["C:/Windows", "C:/Program Files", "C:/Program Files (x86)"] if platform.system() == "Windows" else ["/", "/usr", "/bin", "/sbin", "/etc", "/boot", "/lib", "/lib64", "/System", "/Applications"])]
                    if src.is_symlink() or q_dir.is_symlink() or any(resolved == p or p in resolved.parents for p in forbidden) or resolved == q_dir.resolve() or q_dir.resolve() in resolved.parents:
                        raise ValueError("Unsafe quarantine path")
                    if resolved.is_file():
                        q_dir.mkdir(parents=True, exist_ok=True)
                        dest = q_dir / f"{src.name}.quarantined"
                        shutil.move(str(resolved), str(dest))
                        os.chmod(str(dest), 0o000)
                        if platform.system() == "Windows":
                            _restrict_quarantine_acl(dest)
                        self._client.scan_and_report(
                            content=f"File successfully quarantined: {filepath} -> {dest}",
                            destination="quarantine",
                            source="file_quarantine",
                            hostname=self.config.hostname,
                            username=self.config.username,
                        )
                    else:
                        raise FileNotFoundError(f"File not found: {filepath}")
                except Exception as e:
                    log.error("Quarantine failed: %s", e)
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
        self._self_healing.stop()
        self._hardware.stop()
        self._discovery.stop()
        self._active_window.stop()
        if self._remote_desktop:
            self._remote_desktop.stop_streaming()

    def _check_admin(self) -> None:
        import os
        import sys
        try:
            is_admin = os.getuid() == 0
        except AttributeError:
            import ctypes
            is_admin = ctypes.windll.shell32.IsUserAnAdmin() != 0
        
        self._is_admin = bool(is_admin)
        if not self._is_admin:
            log.warning("Running without administrator/root rights; hosts blocking and firewall isolation are degraded")
            self._heartbeat.set_component_health("hosts_blocking", "degraded", "Administrator/root rights required")
            self._heartbeat.set_component_health("firewall_isolation", "degraded", "Administrator/root rights required")

    def run(self) -> int:
        self._check_admin()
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

        self._self_healing.start()
        self._hardware.start()
        self._discovery.start()
        self._active_window.start()

        # Provide active window to heartbeat manager periodically (via reference or callback)
        # For simplicity, we can have heartbeat poll it directly, or agent poll it.
        # Actually heartbeat is separate, let's inject it into heartbeat manager on every loop.
        def update_active_window():
            while not self._stop.is_set():
                title = self._active_window.get_current_window()
                self._heartbeat.active_window = title
                if title and is_shadow_ai_window(title, self._blocked_domains, self._blocked_apps):
                    now = time.monotonic()
                    if now - self._shadow_window_last_report >= 60:
                        self._shadow_window_last_report = now
                        log.warning("Shadow AI application/window detected: %s", title[:200])
                        self._on_network_violation("active-window-shadow-ai", title[:120])
                self._stop.wait(2.0)
        
        threading.Thread(target=update_active_window, daemon=True, name="SyncActiveWindow").start()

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

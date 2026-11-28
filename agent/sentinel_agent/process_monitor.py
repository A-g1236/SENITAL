"""Process monitoring subsystem.

Enumerates running processes, detects new/terminated processes, and checks
against blocked process lists from policy configuration.
"""
from __future__ import annotations

import logging
import threading
import time
import subprocess
import sys
import os
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Callable, Dict, List, Optional, Set

log = logging.getLogger("sentinel.process_monitor")

try:
    import psutil
    HAS_PSUTIL = True
except ImportError:
    HAS_PSUTIL = False
    log.warning("psutil not installed — process monitor will be limited")


@dataclass
class ProcessInfo:
    pid: int
    name: str
    path: str = ""
    username: str = ""
    cmdline: str = ""
    parent_pid: Optional[int] = None
    cpu_percent: float = 0.0
    memory_mb: float = 0.0
    created_at: str = ""
    status: str = "running"
    signature_status: str = "unknown"

def verify_signature(path: str) -> str:
    """Verify digital signature of an executable."""
    if not path:
        return "unknown"
        
    if sys.platform == "darwin":
        try:
            res = subprocess.run(["codesign", "-v", path], capture_output=True, text=True, timeout=1.0)
            return "valid" if res.returncode == 0 else "invalid/unsigned"
        except Exception:
            return "error"
            
    elif sys.platform == "win32":
        # Simplified Windows check - in production we'd use Get-AuthenticodeSignature
        # or pefile/wintrust API
        try:
            ps_cmd = '(Get-AuthenticodeSignature -LiteralPath $env:SENTINEL_TARGET_PATH).Status.ToString()'
            env = {**os.environ, "SENTINEL_TARGET_PATH": path}
            res = subprocess.run(
                ["powershell", "-NoProfile", "-NonInteractive", "-Command", ps_cmd],
                capture_output=True,
                text=True,
                timeout=2.0,
                env=env,
            )
            status = res.stdout.strip()
            if status == "Valid":
                return "valid"
            elif status == "NotSigned":
                return "unsigned"
            return "invalid"
        except Exception:
            return "error"
            
    return "unsupported_os"


class ProcessMonitor:
    """Background process monitoring with policy-based blocking."""

    def __init__(
        self,
        blocked_processes: Optional[List[str]] = None,
        callback: Optional[Callable[[str, ProcessInfo], None]] = None,
        interval: float = 10.0,
    ):
        self._blocked = set(n.lower() for n in (blocked_processes or []))
        self._callback = callback
        self._interval = interval
        self._stop = threading.Event()
        self._thread: Optional[threading.Thread] = None
        self._known_pids: Set[int] = set()
        self._processes: Dict[int, ProcessInfo] = {}
        self._enforce_blocked = False

    def set_enforcement(self, enabled: bool) -> None:
        """Enable termination only when an explicit blocking policy requests it."""
        self._enforce_blocked = bool(enabled)

    def start(self) -> None:
        if not HAS_PSUTIL:
            log.info("Process monitor disabled (psutil not available)")
            return
        if self._thread and self._thread.is_alive():
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._loop, daemon=True, name="SentinelProcessMon")
        self._thread.start()
        log.info("Process monitor started (interval=%.1fs, blocked=%d)", self._interval, len(self._blocked))

    def stop(self) -> None:
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=3)
            self._thread = None
        log.info("Process monitor stopped")

    def get_processes(self) -> List[ProcessInfo]:
        return list(self._processes.values())

    def get_process(self, pid: int) -> Optional[ProcessInfo]:
        return self._processes.get(pid)

    def update_blocked_list(self, names: List[str]) -> None:
        self._blocked = set(n.lower() for n in names)

    def _enumerate(self) -> Dict[int, ProcessInfo]:
        result = {}
        if not HAS_PSUTIL:
            return result
        for proc in psutil.process_iter(["pid", "name", "exe", "username", "cmdline", "ppid", "cpu_percent", "memory_info", "create_time", "status"]):
            try:
                info = proc.info
                mem_mb = (info.get("memory_info") or psutil._common.pmem(0, 0, 0, 0, 0, 0, 0)).rss / (1024 * 1024) if info.get("memory_info") else 0.0
                cmdline_parts = info.get("cmdline") or []
                result[info["pid"]] = ProcessInfo(
                    pid=info["pid"],
                    name=info.get("name") or "",
                    path=info.get("exe") or "",
                    username=info.get("username") or "",
                    cmdline=" ".join(cmdline_parts)[:512] if cmdline_parts else "",
                    parent_pid=info.get("ppid"),
                    cpu_percent=info.get("cpu_percent") or 0.0,
                    memory_mb=round(mem_mb, 1),
                    created_at=datetime.fromtimestamp(info.get("create_time") or 0, tz=timezone.utc).isoformat() if info.get("create_time") else "",
                    status=info.get("status") or "unknown",
                    signature_status="pending"  # Will be evaluated lazily or on-demand
                )
            except (psutil.NoSuchProcess, psutil.AccessDenied, psutil.ZombieProcess):
                continue
        return result

    def _check_blocked(self, proc: ProcessInfo) -> bool:
        name_lower = proc.name.lower()
        for blocked in self._blocked:
            if blocked in name_lower:
                return True
        return False

    def _loop(self) -> None:
        while not self._stop.is_set():
            try:
                current = self._enumerate()
                current_pids = set(current.keys())

                # Detect new processes
                new_pids = current_pids - self._known_pids
                for pid in new_pids:
                    proc = current[pid]
                    if self._check_blocked(proc):
                        log.warning("BLOCKED process detected: %s (pid=%d)", proc.name, pid)
                        if self._enforce_blocked and HAS_PSUTIL:
                            try:
                                psutil.Process(pid).terminate()
                                log.info("Terminated policy-blocked process %s (pid=%d)", proc.name, pid)
                            except (psutil.NoSuchProcess, psutil.AccessDenied) as e:
                                log.warning("Could not terminate policy-blocked process %s (pid=%d): %s", proc.name, pid, e)
                        if self._callback:
                            self._callback("blocked_process", proc)
                    else:
                        # Verify signature for new processes
                        proc.signature_status = verify_signature(proc.path)
                        if proc.signature_status in ["invalid", "invalid/unsigned"]:
                            log.info("Process with invalid signature detected: %s", proc.name)
                            if self._callback:
                                self._callback("invalid_signature", proc)

                # Update state
                self._known_pids = current_pids
                self._processes = current

            except Exception as e:
                log.exception("Process monitor error: %s", e)

            self._stop.wait(self._interval)

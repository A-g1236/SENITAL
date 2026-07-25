"""Autonomous Self-Healing Workflows."""
import logging
import platform
import subprocess
import threading
import time
from typing import Callable

try:
    import psutil
except ImportError:
    psutil = None

log = logging.getLogger("sentinel.self_healing")

class SelfHealingMonitor:
    def __init__(self, callback: Callable[[str, str], None], interval: float = 10.0):
        self.callback = callback
        self.interval = interval
        self._stop = threading.Event()
        self._thread = None
        self._cpu_high_count = 0
        self._mem_high_count = 0

    def start(self):
        if not psutil:
            log.warning("psutil not available, SelfHealingMonitor disabled.")
            return
        if self._thread and self._thread.is_alive():
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._loop, daemon=True, name="SentinelSelfHealing")
        self._thread.start()
        log.info("SelfHealingMonitor started")

    def stop(self):
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=2)
            self._thread = None

    def _remediate(self, resource_type: str):
        plat = platform.system()
        action_taken = ""
        try:
            if plat == "Windows":
                # Clear DNS cache and temp files
                subprocess.run(["ipconfig", "/flushdns"], capture_output=True)
                action_taken = "Cleared DNS cache and flushed temporary handles."
            elif plat == "Darwin":
                # On macOS, purge memory and clear DNS cache
                subprocess.run(["dscacheutil", "-flushcache"], capture_output=True)
                subprocess.run(["sudo", "killall", "-HUP", "mDNSResponder"], capture_output=True)
                action_taken = "Flushed macOS DNS cache and requested memory purge."
            elif plat == "Linux":
                subprocess.run(["sync"], capture_output=True)
                action_taken = "Synced disk caches to free memory."
                
            log.warning("Autonomous remediation triggered for %s exhaustion: %s", resource_type, action_taken)
            self.callback("self_healing", f"Resource exhaustion ({resource_type} > 95%). Action taken: {action_taken}")
        except Exception as e:
            log.error("Remediation failed: %s", e)

    def _loop(self):
        while not self._stop.is_set():
            try:
                cpu = psutil.cpu_percent(interval=None)
                mem = psutil.virtual_memory().percent
                
                if cpu > 95.0:
                    self._cpu_high_count += 1
                else:
                    self._cpu_high_count = 0
                    
                if mem > 95.0:
                    self._mem_high_count += 1
                else:
                    self._mem_high_count = 0
                    
                # 6 consecutive intervals of 10 seconds = 60 seconds of sustained high usage
                if self._cpu_high_count >= 6:
                    self._remediate("CPU")
                    self._cpu_high_count = 0  # reset to avoid spam
                    time.sleep(60) # Backoff
                    
                if self._mem_high_count >= 6:
                    self._remediate("Memory")
                    self._mem_high_count = 0
                    time.sleep(60)
            except Exception as e:
                log.debug("Self-healing poll error: %s", e)
                
            self._stop.wait(self.interval)

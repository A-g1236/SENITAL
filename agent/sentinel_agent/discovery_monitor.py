"""Invisible Endpoint Discovery (IoT Tracker)."""
import logging
import platform
import subprocess
import threading
from typing import Callable

log = logging.getLogger("sentinel.discovery")

class DiscoveryMonitor:
    def __init__(self, callback: Callable[[str, str], None], interval: float = 900.0):
        self.callback = callback
        self.interval = interval # 15 minutes
        self._stop = threading.Event()
        self._thread = None
        self._known_devices = set()

    def start(self):
        if self._thread and self._thread.is_alive():
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._loop, daemon=True, name="SentinelDiscovery")
        self._thread.start()
        log.info("DiscoveryMonitor started")

    def stop(self):
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=2)
            self._thread = None

    def _loop(self):
        while not self._stop.is_set():
            try:
                # Perform an ARP scan to find devices on the local network
                plat = platform.system()
                discovered = []
                
                try:
                    res = subprocess.run(["arp", "-a"], capture_output=True, text=True, timeout=10)
                    for line in res.stdout.splitlines():
                        if not line.strip():
                            continue
                        # Basic parsing, depends on OS output format
                        # Windows: Internet Address      Physical Address      Type
                        # macOS/Linux: ? (192.168.1.1) at 00:11:22:33:44:55 on en0
                        discovered.append(line.strip())
                except Exception as e:
                    log.debug("ARP scan failed: %s", e)

                if discovered:
                    # Just count them or parse them. For POC we will just report the count.
                    # Send discovery report
                    import hashlib
                    # Hash the arp output to only report on changes
                    current_hash = hashlib.md5("".join(discovered).encode()).hexdigest()
                    if current_hash not in self._known_devices:
                        self._known_devices.add(current_hash)
                        log.info("Discovered unmanaged devices on local network segment.")
                        self.callback("iot_discovery", f"IoT/Unmanaged Device Scan complete. Found {len(discovered)} entries in ARP table.")

            except Exception as e:
                log.debug("Discovery monitor poll error: %s", e)
                
            self._stop.wait(self.interval)

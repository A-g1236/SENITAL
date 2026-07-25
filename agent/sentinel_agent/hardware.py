"""Predictive Hardware Lifecycle Telemetry."""
import logging
import threading
from typing import Callable

try:
    import psutil
except ImportError:
    psutil = None

log = logging.getLogger("sentinel.hardware")

class HardwareMonitor:
    def __init__(self, callback: Callable[[str, str], None], interval: float = 300.0):
        self.callback = callback
        self.interval = interval # 5 minutes
        self._stop = threading.Event()
        self._thread = None
        self._battery_alert_sent = False
        self._disk_alert_sent = False

    def start(self):
        if not psutil:
            log.warning("psutil not available, HardwareMonitor disabled.")
            return
        if self._thread and self._thread.is_alive():
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._loop, daemon=True, name="SentinelHardware")
        self._thread.start()
        log.info("HardwareMonitor started")

    def stop(self):
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=2)
            self._thread = None

    def _loop(self):
        while not self._stop.is_set():
            try:
                # 1. Disk Degradation Check
                try:
                    disk = psutil.disk_usage('/')
                    if disk.percent > 95.0 and not self._disk_alert_sent:
                        log.warning("Hardware Degradation: SSD nearing critical capacity (%s%%)", disk.percent)
                        self.callback("hardware_degradation", f"SSD/Hard Drive is at {disk.percent}% capacity. Pending procurement/cleanup ticket recommended.")
                        self._disk_alert_sent = True
                    elif disk.percent < 90.0:
                        self._disk_alert_sent = False # reset if cleared
                except Exception:
                    pass

                # 2. Battery Degradation Check
                try:
                    batt = psutil.sensors_battery()
                    if batt:
                        # If battery is extremely low and not plugged in, or health is degraded (can't easily get max capacity via psutil, so we rely on constant low state)
                        if batt.percent < 5 and not batt.power_plugged and not self._battery_alert_sent:
                            log.warning("Hardware Alert: Battery critically low (%s%%) and unplugged.", batt.percent)
                            self.callback("hardware_degradation", f"Battery critically low at {batt.percent}%. If this happens frequently, battery replacement is required.")
                            self._battery_alert_sent = True
                        elif batt.percent > 20:
                            self._battery_alert_sent = False
                except Exception:
                    pass

            except Exception as e:
                log.debug("Hardware monitor poll error: %s", e)
                
            self._stop.wait(self.interval)

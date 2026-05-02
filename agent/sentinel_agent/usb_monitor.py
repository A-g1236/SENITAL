"""USB device monitoring subsystem.

Monitors USB device connections/disconnections and enforces policy-based
access control (allow_all, block_all, block_unauthorized).
"""
from __future__ import annotations

import logging
import platform
import subprocess
import threading
import time
from dataclasses import dataclass
from typing import Callable, Dict, List, Optional, Set

log = logging.getLogger("sentinel.usb_monitor")


@dataclass
class USBDevice:
    vendor_id: str = ""
    product_id: str = ""
    name: str = ""
    serial: str = ""
    device_class: str = ""
    is_storage: bool = False


class USBMonitor:
    """Background USB device monitor with policy enforcement."""

    def __init__(
        self,
        mode: str = "monitor",  # monitor, block_all, block_unauthorized
        allowed_devices: Optional[List[str]] = None,
        callback: Optional[Callable[[str, USBDevice], None]] = None,
        interval: float = 5.0,
    ):
        self._mode = mode
        self._allowed = set(allowed_devices or [])
        self._callback = callback
        self._interval = interval
        self._stop = threading.Event()
        self._thread: Optional[threading.Thread] = None
        self._known_devices: Dict[str, USBDevice] = {}

    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._loop, daemon=True, name="SentinelUSBMon")
        self._thread.start()
        log.info("USB monitor started (mode=%s)", self._mode)

    def stop(self) -> None:
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=3)
            self._thread = None
        log.info("USB monitor stopped")

    def get_devices(self) -> List[USBDevice]:
        return list(self._known_devices.values())

    def _enumerate_macos(self) -> Dict[str, USBDevice]:
        """Use system_profiler to enumerate USB devices on macOS."""
        devices = {}
        try:
            out = subprocess.check_output(
                ["system_profiler", "SPUSBDataType", "-detailLevel", "mini"],
                timeout=10, text=True, stderr=subprocess.DEVNULL,
            )
            current_name = ""
            current_vid = ""
            current_pid = ""
            for line in out.splitlines():
                stripped = line.strip()
                if stripped.endswith(":") and not stripped.startswith("USB"):
                    current_name = stripped.rstrip(":")
                elif "Vendor ID:" in stripped:
                    current_vid = stripped.split(":")[-1].strip().split()[0]
                elif "Product ID:" in stripped:
                    current_pid = stripped.split(":")[-1].strip().split()[0]
                    if current_vid and current_pid:
                        key = f"{current_vid}:{current_pid}"
                        devices[key] = USBDevice(
                            vendor_id=current_vid,
                            product_id=current_pid,
                            name=current_name,
                            is_storage="Storage" in current_name or "Disk" in current_name,
                        )
        except (subprocess.SubprocessError, OSError) as e:
            log.debug("USB enumeration failed: %s", e)
        return devices

    def _enumerate_linux(self) -> Dict[str, USBDevice]:
        """Use lsusb to enumerate USB devices on Linux."""
        devices = {}
        try:
            out = subprocess.check_output(
                ["lsusb"], timeout=10, text=True, stderr=subprocess.DEVNULL,
            )
            for line in out.splitlines():
                # Bus 001 Device 003: ID 1234:5678 Manufacturer Name
                parts = line.split("ID ")
                if len(parts) >= 2:
                    id_and_name = parts[1]
                    id_part = id_and_name.split()[0] if id_and_name else ""
                    name = " ".join(id_and_name.split()[1:]) if id_and_name else ""
                    if ":" in id_part:
                        vid, pid = id_part.split(":", 1)
                        key = f"{vid}:{pid}"
                        devices[key] = USBDevice(
                            vendor_id=vid, product_id=pid, name=name,
                        )
        except (subprocess.SubprocessError, OSError, FileNotFoundError):
            pass
        return devices

    def _enumerate(self) -> Dict[str, USBDevice]:
        system = platform.system()
        if system == "Darwin":
            return self._enumerate_macos()
        elif system == "Linux":
            return self._enumerate_linux()
        # Windows would use WMI - stub for now
        return {}

    def _loop(self) -> None:
        while not self._stop.is_set():
            try:
                current = self._enumerate()
                current_keys = set(current.keys())
                known_keys = set(self._known_devices.keys())

                # Detect new devices
                for key in current_keys - known_keys:
                    device = current[key]
                    log.info("USB device connected: %s (%s)", device.name, key)

                    if self._mode == "block_all" and device.is_storage:
                        log.warning("BLOCKED USB storage device: %s", device.name)
                        if self._callback:
                            self._callback("usb_blocked", device)
                    elif self._mode == "block_unauthorized" and key not in self._allowed:
                        log.warning("UNAUTHORIZED USB device: %s (%s)", device.name, key)
                        if self._callback:
                            self._callback("usb_unauthorized", device)
                    elif self._callback:
                        self._callback("usb_connected", device)

                # Detect removed devices
                for key in known_keys - current_keys:
                    device = self._known_devices[key]
                    log.info("USB device disconnected: %s (%s)", device.name, key)
                    if self._callback:
                        self._callback("usb_disconnected", device)

                self._known_devices = current

            except Exception as e:
                log.exception("USB monitor error: %s", e)

            self._stop.wait(self._interval)

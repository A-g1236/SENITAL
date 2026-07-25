"""Continuous activity and browser tracker."""
from __future__ import annotations

import datetime
import logging
import platform
import subprocess
import threading
import time
from typing import Callable, Dict, Any, List

try:
    import psutil
except ImportError:
    psutil = None

log = logging.getLogger("sentinel.activity")

class ActivityMonitor:
    def __init__(self, callback: Callable[[List[Dict[str, Any]]], None], interval: float = 30.0):
        self.callback = callback
        self.interval = interval
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None
        self._current_app = ""
        self._current_title = ""
        self._current_url = ""
        self._start_time = time.time()
        self._batch: List[Dict[str, Any]] = []

    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._loop, daemon=True, name="SentinelActivityMon")
        self._thread.start()
        log.info("Activity monitor started")

    def stop(self) -> None:
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=3)
            self._thread = None
        log.info("Activity monitor stopped")

    def _get_active_mac(self) -> tuple[str, str, str]:
        try:
            # AppleScript to get active app and window
            script = '''
            tell application "System Events"
                set frontApp to name of first application process whose frontmost is true
            end tell
            set windowTitle to ""
            set activeUrl to ""
            try
                if frontApp is "Google Chrome" then
                    tell application "Google Chrome"
                        set windowTitle to title of active tab of front window
                        set activeUrl to URL of active tab of front window
                    end tell
                else if frontApp is "Safari" then
                    tell application "Safari"
                        set windowTitle to name of current tab of front window
                        set activeUrl to URL of current tab of front window
                    end tell
                else
                    tell application "System Events"
                        tell process frontApp
                            set windowTitle to name of front window
                        end tell
                    end tell
                end if
            end try
            return frontApp & "|||" & windowTitle & "|||" & activeUrl
            '''
            res = subprocess.run(["osascript", "-e", script], capture_output=True, text=True, timeout=2.0)
            if res.returncode == 0:
                parts = res.stdout.strip().split("|||")
                if len(parts) == 3:
                    return parts[0], parts[1], parts[2]
                elif len(parts) > 0:
                    return parts[0], "", ""
        except Exception as e:
            log.debug("Failed to get mac active window: %s", e)
        return "Unknown", "", ""

    def _get_active_win(self) -> tuple[str, str, str]:
        # Simplified Windows active window tracking using ctypes
        import ctypes
        try:
            hwnd = ctypes.windll.user32.GetForegroundWindow()
            length = ctypes.windll.user32.GetWindowTextLengthW(hwnd)
            buf = ctypes.create_unicode_buffer(length + 1)
            ctypes.windll.user32.GetWindowTextW(hwnd, buf, length + 1)
            title = buf.value
            
            pid = ctypes.c_ulong()
            ctypes.windll.user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
            app_name = "Unknown"
            if psutil:
                try:
                    p = psutil.Process(pid.value)
                    app_name = p.name()
                except Exception:
                    pass
            return app_name, title, "" # Getting URL on Windows requires UIAutomation or extension
        except Exception as e:
            log.debug("Failed to get win active window: %s", e)
        return "Unknown", "", ""

    def _poll(self) -> None:
        sys_plat = platform.system()
        app, title, url = "Unknown", "", ""
        
        if sys_plat == "Darwin":
            app, title, url = self._get_active_mac()
        elif sys_plat == "Windows":
            app, title, url = self._get_active_win()
            
        now = time.time()
        
        # If context changed or 30 seconds passed, log it
        if app != self._current_app or title != self._current_title or url != self._current_url or (now - self._start_time) >= self.interval:
            duration = int(now - self._start_time)
            if duration > 0 and self._current_app and self._current_app != "Unknown":
                self._batch.append({
                    "app_name": self._current_app,
                    "window_title": self._current_title,
                    "url": self._current_url,
                    "duration_seconds": duration,
                    "timestamp": datetime.datetime.fromtimestamp(self._start_time, tz=datetime.timezone.utc).isoformat()
                })
            
            self._current_app = app
            self._current_title = title
            self._current_url = url
            self._start_time = now
            
        # If batch gets too large or interval passed, flush it
        if len(self._batch) >= 10 or (len(self._batch) > 0 and (now - self._start_time) >= self.interval):
            self.callback(self._batch)
            self._batch = []

    def _loop(self) -> None:
        while not self._stop.is_set():
            try:
                self._poll()
            except Exception as e:
                log.exception("Activity monitor poll error: %s", e)
            self._stop.wait(3.0)  # Check every 3 seconds

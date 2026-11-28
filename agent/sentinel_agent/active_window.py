"""Active Window Surveillance Monitor.

Continuously polls the OS for the currently focused application/window title.
This provides administrators with real-time visibility into exactly what the 
user is looking at (e.g., "Google Chrome - How to bypass Sentinel").
"""
import logging
import platform
import threading
import time
from typing import Callable

log = logging.getLogger("sentinel.active_window")

def is_shadow_ai_window(title: str, domains=None, apps=None) -> bool:
    """Recognize known AI services from a browser URL or foreground title."""
    from .local_detector import contains_shadow_ai_reference
    return contains_shadow_ai_reference(title or "", domains=domains, apps=apps)

try:
    import pygetwindow as gw
except ImportError:
    gw = None


class ActiveWindowMonitor:
    def __init__(self, poll_interval_s: float = 2.0):
        self.poll_interval_s = poll_interval_s
        self._stop = threading.Event()
        self._thread = None
        self._current_window = ""
        self._platform = platform.system().lower()

    def _get_active_window_mac(self) -> str:
        """Use AppleScript to get the active window on macOS."""
        import subprocess
        script = """
        try
            tell application "System Events"
                set frontApp to first application process whose frontmost is true
                set frontAppName to name of frontApp
                tell process frontAppName
                    tell (1st window whose value of attribute "AXMain" is true)
                        set windowTitle to value of attribute "AXTitle"
                    end tell
                end tell
            end tell
            return frontAppName & " - " & windowTitle
        on error
            return ""
        end try
        """
        try:
            res = subprocess.run(["osascript", "-e", script], capture_output=True, text=True, timeout=1)
            return res.stdout.strip()
        except Exception:
            return ""

    def _get_active_window(self) -> str:
        if self._platform == "darwin":
            return self._get_active_window_mac()
        
        if gw:
            try:
                win = gw.getActiveWindow()
                if win:
                    return win.title
            except Exception as e:
                log.debug("pygetwindow error: %s", e)
        return ""

    def _loop(self) -> None:
        while not self._stop.is_set():
            try:
                title = self._get_active_window()
                if title:
                    self._current_window = title
            except Exception as e:
                log.debug("Active window poll failed: %s", e)
            self._stop.wait(self.poll_interval_s)

    def get_current_window(self) -> str:
        return self._current_window

    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._loop, daemon=True, name="SentinelActiveWin")
        self._thread.start()
        log.info("Active window monitor started")

    def stop(self) -> None:
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=2.0)
            self._thread = None
        log.info("Active window monitor stopped")

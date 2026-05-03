"""Cross-platform clipboard reader.

Tries platform-specific APIs first (fast, low overhead), then falls back to
the `pyperclip` library if available. If nothing works, raises
ClipboardUnavailable on instantiation so the caller can disable the monitor.
"""
from __future__ import annotations

import platform
import subprocess
from typing import Callable


class ClipboardUnavailable(RuntimeError):
    pass


def _macos_reader() -> Callable[[], str]:
    def read() -> str:
        try:
            out = subprocess.run(
                ["pbpaste"], capture_output=True, text=True, timeout=2
            )
            return out.stdout if out.returncode == 0 else ""
        except (FileNotFoundError, subprocess.TimeoutExpired):
            return ""
    return read


def _linux_reader() -> Callable[[], str]:
    # Try wl-paste (Wayland) → xclip (X11) → xsel
    candidates = [
        ["wl-paste", "--no-newline"],
        ["xclip", "-selection", "clipboard", "-o"],
        ["xsel", "--clipboard", "--output"],
    ]
    for cmd in candidates:
        try:
            subprocess.run([cmd[0], "--version"], capture_output=True, timeout=1)
            def make(cmd_=cmd) -> Callable[[], str]:
                def r() -> str:
                    try:
                        out = subprocess.run(cmd_, capture_output=True, text=True, timeout=2)
                        return out.stdout if out.returncode == 0 else ""
                    except (FileNotFoundError, subprocess.TimeoutExpired):
                        return ""
                return r
            return make()
        except (FileNotFoundError, subprocess.TimeoutExpired):
            continue
    raise ClipboardUnavailable("No clipboard tool found (install wl-clipboard, xclip, or xsel)")


def _windows_reader() -> Callable[[], str]:
    try:
        import ctypes
        from ctypes import wintypes
    except ImportError as e:
        raise ClipboardUnavailable("ctypes not available") from e

    user32 = ctypes.WinDLL("user32", use_last_error=True)
    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)

    CF_UNICODETEXT = 13
    user32.OpenClipboard.argtypes = [wintypes.HWND]
    user32.OpenClipboard.restype = wintypes.BOOL
    user32.GetClipboardData.argtypes = [wintypes.UINT]
    user32.GetClipboardData.restype = wintypes.HANDLE
    user32.CloseClipboard.restype = wintypes.BOOL
    kernel32.GlobalLock.argtypes = [wintypes.HGLOBAL]
    kernel32.GlobalLock.restype = wintypes.LPVOID
    kernel32.GlobalUnlock.argtypes = [wintypes.HGLOBAL]

    def read() -> str:
        if not user32.OpenClipboard(None):
            return ""
        try:
            handle = user32.GetClipboardData(CF_UNICODETEXT)
            if not handle:
                return ""
            ptr = kernel32.GlobalLock(handle)
            if not ptr:
                return ""
            try:
                return ctypes.wstring_at(ptr)
            finally:
                kernel32.GlobalUnlock(handle)
        finally:
            user32.CloseClipboard()

    return read


def get_reader() -> Callable[[], str]:
    """Return a no-arg callable that reads the current clipboard text."""
    system = platform.system()
    if system == "Darwin":
        return _macos_reader()
    if system == "Linux":
        return _linux_reader()
    if system == "Windows":
        return _windows_reader()

    # Fallback: pyperclip
    try:
        import pyperclip  # type: ignore
        def read() -> str:
            try:
                return pyperclip.paste() or ""
            except Exception:
                return ""
        return read
    except ImportError:
        raise ClipboardUnavailable(f"Unsupported platform: {system}")

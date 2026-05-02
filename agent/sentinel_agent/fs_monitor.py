"""File System Monitor.

Watches critical sensitive files (like ~/.bash_history, ~/.ssh/id_rsa, ~/.aws/credentials)
for modifications. Reports incidents if these files are accessed/modified.
"""
from __future__ import annotations

import logging
import os
import threading
import time
from pathlib import Path
from typing import Callable

log = logging.getLogger("sentinel.fs_monitor")

class FileSystemMonitor:
    def __init__(self, callback: Callable[[str, str], None], poll_interval_s: float = 10.0):
        self.callback = callback
        self.poll_interval_s = poll_interval_s
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None
        self._mtimes: dict[Path, float] = {}
        
        home = Path.home()
        self._watch_files = [
            home / ".bash_history",
            home / ".zsh_history",
            home / ".aws" / "credentials",
            home / ".ssh" / "id_rsa",
            home / ".ssh" / "id_ed25519",
            home / ".config" / "gcloud" / "credentials.db"
        ]

    def _scan(self) -> None:
        for p in self._watch_files:
            try:
                if not p.exists() or not p.is_file():
                    continue
                
                mtime = p.stat().st_mtime
                if p not in self._mtimes:
                    self._mtimes[p] = mtime
                elif mtime > self._mtimes[p]:
                    # File was modified
                    self._mtimes[p] = mtime
                    self.callback("file_modification", str(p))
            except Exception as e:
                log.debug("Failed to stat %s: %s", p, e)

    def _loop(self) -> None:
        while not self._stop.is_set():
            self._scan()
            self._stop.wait(self.poll_interval_s)

    def start(self) -> None:
        if self._thread is None or not self._thread.is_alive():
            self._stop.clear()
            # Initial stat to populate mtimes without triggering events
            self._scan()
            self._thread = threading.Thread(target=self._loop, daemon=True, name="SentinelFSMon")
            self._thread.start()
            log.info("File system monitor started watching %d paths", len(self._watch_files))

    def stop(self) -> None:
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=2.0)
            self._thread = None
            log.info("File system monitor stopped")

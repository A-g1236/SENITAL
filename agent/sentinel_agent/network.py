"""Network monitoring and safe hosts-file enforcement for Shadow AI policy."""
from __future__ import annotations

import ipaddress
import logging
import os
import re
import socket
import sys
import threading
import time
from pathlib import Path
from typing import Callable

try:
    import psutil
except ImportError:
    psutil = None

log = logging.getLogger("sentinel.network")

# Hostnames are matched by exact name or subdomain suffix. App names are process
# name fragments; these lists are detection defaults, not a claim that all apps
# can be stopped without an explicit blocking policy.
AI_DOMAINS = {
    "openai.com", "chatgpt.com", "chat.com", "anthropic.com", "claude.ai",
    "google.com", "gemini.google.com", "generativelanguage.googleapis.com",
    "deepmind.google", "perplexity.ai", "copilot.microsoft.com", "bing.com",
    "deepseek.com", "x.ai", "grok.com", "poe.com", "character.ai",
    "mistral.ai", "huggingface.co", "cohere.com", "you.com", "phind.com",
    "cursor.com", "cursor.sh", "bolt.new", "v0.dev", "lovable.dev",
}
AI_APPS = {
    "chatgpt", "claude", "gemini", "perplexity", "copilot", "deepseek",
    "grok", "poe", "character", "mistral", "huggingchat", "cursor",
    "bolt", "lovable", "phind", "v0",
}
_DOMAIN_RE = re.compile(r"^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$", re.I)
_HOSTS_MARKER = "# Sentinel Shadow AI Block"


def valid_domain(domain: str) -> bool:
    domain = domain.strip().rstrip(".").lower()
    return bool(domain and _DOMAIN_RE.fullmatch(domain) and "." in domain)


def _hosts_path(path: str | os.PathLike | None = None) -> Path:
    if path is not None:
        return Path(path)
    return Path(r"C:\Windows\System32\drivers\etc\hosts") if sys.platform == "win32" else Path("/etc/hosts")


def block_domain(domain: str, hosts_path: str | os.PathLike | None = None) -> bool:
    """Add a marked loopback mapping. Invalid hostnames are rejected."""
    domain = domain.strip().rstrip(".").lower()
    if not valid_domain(domain):
        log.warning("Refusing invalid blocked domain: %r", domain)
        return False
    path = _hosts_path(hosts_path)
    try:
        if path.is_symlink():
            log.warning("Refusing to modify symlink hosts file: %s", path)
            return False
        content = path.read_text(encoding="utf-8", errors="replace")
        if any(line.split(_HOSTS_MARKER)[0].split()[-1:] == [domain] and _HOSTS_MARKER in line for line in content.splitlines()):
            return True
        with path.open("a", encoding="utf-8") as f:
            f.write(f"\n0.0.0.0 {domain} {_HOSTS_MARKER}\n:: {domain} {_HOSTS_MARKER}\n")
        return True
    except PermissionError:
        log.warning("hosts_blocking degraded: permission denied for %s", path)
    except OSError as e:
        log.warning("hosts_blocking degraded for %s: %s", domain, e)
    return False


def unblock_domain(domain: str, hosts_path: str | os.PathLike | None = None) -> bool:
    """Remove only Sentinel-owned entries for a validated hostname."""
    domain = domain.strip().rstrip(".").lower()
    if not valid_domain(domain):
        return False
    path = _hosts_path(hosts_path)
    try:
        if path.is_symlink():
            log.warning("Refusing to modify symlink hosts file: %s", path)
            return False
        lines = path.read_text(encoding="utf-8", errors="replace").splitlines(keepends=True)
        kept = [line for line in lines if not (_HOSTS_MARKER in line and line.split(_HOSTS_MARKER)[0].split()[-1:] == [domain])]
        if kept != lines:
            path.write_text("".join(kept), encoding="utf-8")
        return True
    except PermissionError:
        log.warning("hosts_blocking degraded: permission denied removing %s", domain)
    except OSError as e:
        log.warning("Unable to remove Sentinel hosts entry for %s: %s", domain, e)
    return False


class NetworkMonitor:
    def __init__(self, callback: Callable[[str, str], None], poll_interval_s: float = 5.0, cooldown_s: float = 60.0):
        self.callback = callback
        self.poll_interval_s = poll_interval_s
        self.cooldown_s = cooldown_s
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None
        self._ip_cache: dict[str, str] = {}
        self._last_dns_refresh = 0.0
        self._domains = set(AI_DOMAINS)
        self._last_report: dict[tuple[str, str], float] = {}
        self._lock = threading.Lock()

    def update_blocked_domains(self, domains: list[str] | set[str]) -> None:
        with self._lock:
            self._domains = set(AI_DOMAINS) | {d.strip().rstrip(".").lower() for d in domains if isinstance(d, str) and valid_domain(d)}
            self._last_dns_refresh = 0

    def _refresh_dns(self) -> None:
        now = time.time()
        if now - self._last_dns_refresh < 600:
            return
        with self._lock:
            domains = set(self._domains)
        cache: dict[str, str] = {}
        for domain in domains:
            try:
                for ip in socket.gethostbyname_ex(domain)[2]:
                    cache[ip] = domain
            except (socket.gaierror, OSError):
                continue
        self._ip_cache = cache
        self._last_dns_refresh = now

    def _report(self, domain: str, proc_name: str) -> None:
        now = time.monotonic()
        key = (domain.lower(), proc_name.lower())
        previous = self._last_report.get(key, 0)
        if now - previous < self.cooldown_s:
            return
        self._last_report[key] = now
        self.callback(domain, proc_name)

    def _scan(self) -> None:
        if not psutil:
            return
        self._refresh_dns()
        if not self._ip_cache:
            return
        try:
            for conn in psutil.net_connections(kind="tcp"):
                if conn.status != "ESTABLISHED" or not conn.raddr:
                    continue
                domain = self._ip_cache.get(conn.raddr.ip)
                if not domain:
                    continue
                proc_name = "unknown"
                if conn.pid:
                    try:
                        proc_name = psutil.Process(conn.pid).name()
                    except (psutil.NoSuchProcess, psutil.AccessDenied):
                        pass
                self._report(domain, proc_name)
        except psutil.AccessDenied:
            log.warning("AccessDenied when listing network connections")
        except Exception as e:
            log.error("Network scan failed: %s", e)

    def _loop(self) -> None:
        while not self._stop.is_set():
            self._scan()
            self._stop.wait(self.poll_interval_s)

    def start(self) -> None:
        if not psutil:
            log.warning("psutil not installed, network monitoring disabled")
            return
        if self._thread is None or not self._thread.is_alive():
            self._stop.clear()
            self._thread = threading.Thread(target=self._loop, daemon=True, name="SentinelNetworkMon")
            self._thread.start()

    def stop(self) -> None:
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=2.0)
            self._thread = None

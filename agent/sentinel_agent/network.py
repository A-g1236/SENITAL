"""Network connection monitor for the agent.

Uses psutil to scan active connections for the current user and checks if they
are communicating with known AI service IP ranges/domains. This operates
without requiring root or deep packet inspection.
"""
from __future__ import annotations

import logging
import socket
import threading
import time
import sys
import os
from typing import Callable

try:
    import psutil
except ImportError:
    psutil = None

log = logging.getLogger("sentinel.network")

# Hardcoded common AI domains to monitor
AI_DOMAINS = [
    "api.openai.com",
    "chatgpt.com",
    "claude.ai",
    "api.anthropic.com",
    "gemini.google.com",
    "generativelanguage.googleapis.com",
    "perplexity.ai"
]

def block_domain(domain: str) -> bool:
    """Block a domain by adding it to the local hosts file."""
    hosts_path = "/etc/hosts" if sys.platform != "win32" else r"C:\Windows\System32\drivers\etc\hosts"
    
    try:
        with open(hosts_path, "r") as f:
            content = f.read()
        
        if f"0.0.0.0 {domain}" in content:
            return True
            
        with open(hosts_path, "a") as f:
            f.write(f"\n0.0.0.0 {domain} # Sentinel Block\n")
        log.info("Successfully blocked domain: %s", domain)
        return True
    except PermissionError:
        log.warning("Permission denied: Cannot modify hosts file to block %s. Run as Administrator/Root.", domain)
        return False
    except Exception as e:
        log.error("Failed to block domain %s: %s", domain, e)
        return False
        
def unblock_domain(domain: str) -> bool:
    """Unblock a domain by removing it from the local hosts file."""
    hosts_path = "/etc/hosts" if sys.platform != "win32" else r"C:\Windows\System32\drivers\etc\hosts"
    
    try:
        with open(hosts_path, "r") as f:
            lines = f.readlines()
            
        new_lines = [line for line in lines if f"0.0.0.0 {domain}" not in line]
        
        if len(lines) == len(new_lines):
            return True
            
        with open(hosts_path, "w") as f:
            f.writelines(new_lines)
        log.info("Successfully unblocked domain: %s", domain)
        return True
    except PermissionError:
        log.warning("Permission denied: Cannot modify hosts file to unblock %s. Run as Administrator/Root.", domain)
        return False
    except Exception as e:
        log.error("Failed to unblock domain %s: %s", domain, e)
        return False

class NetworkMonitor:
    def __init__(self, callback: Callable[[str, str], None], poll_interval_s: float = 5.0):
        """
        callback: function to call when an AI connection is detected. 
                  Signature: callback(domain: str, process_name: str)
        """
        self.callback = callback
        self.poll_interval_s = poll_interval_s
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None
        
        # Cache domain -> IP resolutions
        self._ip_cache: dict[str, str] = {}
        self._last_dns_refresh = 0.0

    def _refresh_dns(self) -> None:
        """Resolve AI domains to IP addresses every 10 minutes."""
        now = time.time()
        if now - self._last_dns_refresh < 600:
            return
            
        new_cache = {}
        for domain in AI_DOMAINS:
            try:
                # gethostbyname_ex returns (hostname, aliaslist, ipaddrlist)
                _, _, ips = socket.gethostbyname_ex(domain)
                for ip in ips:
                    new_cache[ip] = domain
            except socket.gaierror:
                pass
        self._ip_cache = new_cache
        self._last_dns_refresh = now
        log.debug("Refreshed DNS cache: %d IPs mapped", len(self._ip_cache))

    def _scan(self) -> None:
        if not psutil:
            return

        self._refresh_dns()
        if not self._ip_cache:
            return

        try:
            # On Windows/macOS, this might require privileges to see *all* connections, 
            # but usually sees the current user's connections.
            conns = psutil.net_connections(kind="tcp")
            for conn in conns:
                if conn.status == "ESTABLISHED" and conn.raddr:
                    remote_ip = conn.raddr.ip
                    if remote_ip in self._ip_cache:
                        domain = self._ip_cache[remote_ip]
                        
                        proc_name = "unknown"
                        if conn.pid:
                            try:
                                proc = psutil.Process(conn.pid)
                                proc_name = proc.name()
                            except (psutil.NoSuchProcess, psutil.AccessDenied):
                                pass
                                
                        self.callback(domain, proc_name)
        except psutil.AccessDenied:
            # We don't have permission to list connections.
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
            log.info("Network monitor started")

    def stop(self) -> None:
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=2.0)
            self._thread = None
            log.info("Network monitor stopped")

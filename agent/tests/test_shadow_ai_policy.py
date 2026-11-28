from __future__ import annotations

import os
import shutil
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sentinel_agent import agent as agent_module
from sentinel_agent.active_window import is_shadow_ai_window
from sentinel_agent.network import AI_DOMAINS, NetworkMonitor, block_domain, unblock_domain


def test_shadow_ai_catalog_and_window_detection():
    assert "claude.ai" in AI_DOMAINS
    assert "cursor.com" in AI_DOMAINS
    assert is_shadow_ai_window("Google Chrome - https://chatgpt.com/")
    assert is_shadow_ai_window("Cursor - project workspace")
    assert not is_shadow_ai_window("Google Chrome - https://fake-chatgpt.com/")


def test_network_callback_dedupes_by_domain_and_process(monkeypatch):
    now = [100.0]
    monkeypatch.setattr("sentinel_agent.network.time.monotonic", lambda: now[0])
    events = []
    monitor = NetworkMonitor(lambda d, p: events.append((d, p)), cooldown_s=60)
    monitor._report("chatgpt.com", "chrome.exe")
    monitor._report("chatgpt.com", "chrome.exe")
    monitor._report("chatgpt.com", "firefox.exe")
    now[0] += 61
    monitor._report("chatgpt.com", "chrome.exe")
    assert events == [("chatgpt.com", "chrome.exe"), ("chatgpt.com", "firefox.exe"), ("chatgpt.com", "chrome.exe")]


def test_hosts_file_policy_entries_are_owned_and_reversible(tmp_path):
    hosts = tmp_path / "hosts"
    hosts.write_text("127.0.0.1 localhost\n", encoding="utf-8")
    assert block_domain("chatgpt.com", hosts)
    assert block_domain("chatgpt.com", hosts)
    assert "0.0.0.0 chatgpt.com" in hosts.read_text(encoding="utf-8")
    assert not block_domain("evil.test; rm -rf /", hosts)
    # Preserve another tool's entry for the same domain.
    with hosts.open("a", encoding="utf-8") as f:
        f.write("127.0.0.2 chatgpt.com # other tool\n")
    assert unblock_domain("chatgpt.com", hosts)
    content = hosts.read_text(encoding="utf-8")
    assert "other tool" in content
    assert "Sentinel Shadow AI Block" not in content


def test_hosts_file_symlink_is_refused(tmp_path):
    target = tmp_path / "real-hosts"
    target.write_text("127.0.0.1 localhost\n", encoding="utf-8")
    link = tmp_path / "hosts-link"
    try:
        link.symlink_to(target)
    except (OSError, NotImplementedError):
        pytest.skip("Symlink creation is unavailable")
    assert not block_domain("example.ai", link)
    assert "example.ai" not in target.read_text(encoding="utf-8")


class _FakeProcesses:
    def __init__(self):
        self.blocked = None
        self.enforce = None

    def update_blocked_list(self, names):
        self.blocked = names

    def set_enforcement(self, enabled):
        self.enforce = enabled


class _FakeNetwork:
    def update_blocked_domains(self, domains):
        self.domains = domains


class _FakeHeartbeat:
    def __init__(self):
        self.health = []

    def set_component_health(self, *args):
        self.health.append(args)


def _bare_agent():
    instance = object.__new__(agent_module.SentinelAgent)
    instance.config = type("Config", (), {"block_threshold": 40, "blocked_processes": []})()
    instance._process_monitor = _FakeProcesses()
    instance._network_monitor = _FakeNetwork()
    instance._heartbeat = _FakeHeartbeat()
    instance._blocked_domains = set()
    instance._applied_blocked_domains = set()
    instance._blocked_apps = set()
    instance._policy_blocked_processes = set()
    instance._enforcement_level = "monitor"
    return instance


def test_policy_sync_updates_domains_apps_enforcement_and_hosts(tmp_path, monkeypatch):
    agent = _bare_agent()
    hosts = tmp_path / "hosts"
    hosts.write_text("127.0.0.1 localhost\n", encoding="utf-8")
    monkeypatch.setattr(agent_module, "block_domain", lambda d: block_domain(d, hosts))
    monkeypatch.setattr(agent_module, "unblock_domain", lambda d: unblock_domain(d, hosts))
    agent._handle_policy_update({"blockedDomains": ["example.ai", "bad domain"], "blockedApps": ["UnapprovedAI"], "blockedProcesses": ["remote.exe"], "enforcementLevel": "block"})
    assert "example.ai" in agent._network_monitor.domains
    assert set(agent._process_monitor.blocked) == {"remote.exe", "unapprovedai"}
    assert agent._process_monitor.enforce is True
    assert "0.0.0.0 example.ai" in hosts.read_text(encoding="utf-8")
    agent._handle_policy_update({"blockThreshold": 55})
    assert "example.ai" in agent._blocked_domains
    assert agent._enforcement_level == "block"
    agent._handle_policy_update({"blockedDomains": [], "blockedApps": [], "enforcementLevel": "monitor"})
    assert agent._process_monitor.enforce is False
    assert "Sentinel Shadow AI Block" not in hosts.read_text(encoding="utf-8")


def test_non_admin_startup_degrades_privileged_features(monkeypatch):
    agent = _bare_agent()
    monkeypatch.setattr(os, "getuid", lambda: 1000, raising=False)
    agent._check_admin()
    assert agent._is_admin is False
    assert ("hosts_blocking", "degraded", "Administrator/root rights required") in agent._heartbeat.health
    assert ("firewall_isolation", "degraded", "Administrator/root rights required") in agent._heartbeat.health


def test_execute_shell_injection_is_rejected(monkeypatch):
    agent = _bare_agent()
    agent.config.hostname = "host"
    agent.config.username = "user"
    class Client:
        def scan_and_report(self, **kwargs):
            self.report = kwargs
    agent._client = Client()
    monkeypatch.setattr("subprocess.run", lambda *a, **k: pytest.fail("subprocess must not run"))
    agent._handle_remote_command({"commandType": "execute", "payload": "echo safe; whoami"})
    assert "rejected" in agent._client.report["content"]


@pytest.mark.parametrize("unsafe", ["/etc/passwd", "/usr/bin/python3", "../../etc/shadow"])
def test_quarantine_rejects_system_and_traversal_paths(unsafe, monkeypatch):
    agent = _bare_agent()
    agent.config.hostname = "host"
    agent.config.username = "user"
    monkeypatch.setattr(agent_module.platform, "system", lambda: "Linux")
    monkeypatch.setattr(shutil, "move", lambda *a, **k: pytest.fail("unsafe file must not be moved"))
    # Existing system paths must not be moved; traversal is rejected even if missing.
    agent._handle_remote_command({"commandType": "quarantine_file", "payload": unsafe})


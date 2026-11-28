from __future__ import annotations

import subprocess
import sys
from pathlib import Path
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sentinel_agent import agent as agent_module
from sentinel_agent import process_monitor


def test_windows_signature_check_passes_path_only_through_environment(monkeypatch):
    target = 'C:\\Temp\\name"; Invoke-Expression "Write-Output PWNED'
    calls = []

    def fake_run(args, **kwargs):
        calls.append((args, kwargs))
        return SimpleNamespace(returncode=0, stdout="Valid\n", stderr="")

    monkeypatch.setattr(process_monitor.sys, "platform", "win32")
    monkeypatch.setattr(process_monitor.subprocess, "run", fake_run)
    assert process_monitor.verify_signature(target) == "valid"
    args, kwargs = calls[0]
    assert args == [
        "powershell", "-NoProfile", "-NonInteractive", "-Command",
        "(Get-AuthenticodeSignature -LiteralPath $env:SENTINEL_TARGET_PATH).Status.ToString()",
    ]
    assert kwargs["env"]["SENTINEL_TARGET_PATH"] == target
    assert target not in args[-1]


def test_windows_quarantine_acl_grants_only_system_and_administrators(tmp_path, monkeypatch):
    calls = []

    def fake_run(args, **kwargs):
        calls.append((args, kwargs))
        return SimpleNamespace(returncode=0, stdout="", stderr="")

    monkeypatch.setattr(agent_module.platform, "system", lambda: "Windows")
    monkeypatch.setattr(subprocess, "run", fake_run)
    target = tmp_path / "sample.quarantined"
    assert agent_module._restrict_quarantine_acl(target) is True
    args, kwargs = calls[0]
    assert args[:3] == ["icacls", str(target), "/inheritance:r"]
    assert "*S-1-5-18:(F)" in args
    assert "*S-1-5-32-544:(F)" in args
    assert kwargs["check"] is False
    assert kwargs["timeout"] == 10


def test_windows_quarantine_acl_failure_degrades_without_raising(tmp_path, monkeypatch):
    monkeypatch.setattr(agent_module.platform, "system", lambda: "Windows")
    monkeypatch.setattr(
        subprocess,
        "run",
        lambda *a, **k: SimpleNamespace(returncode=5, stdout="Access denied", stderr=""),
    )
    assert agent_module._restrict_quarantine_acl(tmp_path / "sample.quarantined") is False

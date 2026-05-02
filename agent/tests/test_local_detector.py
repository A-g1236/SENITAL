"""Smoke tests for the bundled fallback detector."""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sentinel_agent.local_detector import DetectionEngine  # noqa: E402


def test_detects_ssn():
    eng = DetectionEngine()
    r = eng.scan("My SSN is 123-45-6789")
    assert any(f.type == "ssn" for f in r.findings)
    assert r.risk_score >= 50


def test_clean_returns_zero():
    eng = DetectionEngine()
    r = eng.scan("Hello, world.")
    assert r.risk_score == 0


def test_aws_key_detected():
    eng = DetectionEngine()
    r = eng.scan("AKIAIOSFODNN7EXAMPLE")
    assert any(f.type == "aws_access_key" for f in r.findings)

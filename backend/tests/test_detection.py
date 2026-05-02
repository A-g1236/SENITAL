"""Detection engine smoke tests.

Run with: pytest -q backend/tests
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.detection import DetectionEngine  # noqa: E402


def test_clean_content_scores_zero():
    eng = DetectionEngine()
    r = eng.scan("Just a normal sentence with no secrets in it.")
    assert r.risk_score == 0
    assert r.findings == []


def test_ssn_is_detected_and_masked():
    eng = DetectionEngine()
    r = eng.scan("My SSN is 123-45-6789, please help.")
    types = [f.type for f in r.findings]
    assert "ssn" in types
    ssn_finding = next(f for f in r.findings if f.type == "ssn")
    # Mask preserves last 4 chars only
    assert ssn_finding.example is not None
    assert "6789" in ssn_finding.example
    assert "•" in ssn_finding.example
    assert r.risk_score >= 50


def test_credit_card_luhn_validation():
    eng = DetectionEngine()
    # Valid Visa test number
    r_valid = eng.scan("Card: 4242 4242 4242 4242 expires 12/29")
    types = [f.type for f in r_valid.findings]
    assert "credit_card" in types
    # Invalid (random digits, fails Luhn)
    r_invalid = eng.scan("Card: 4242 4242 4242 4243 expires 12/29")
    types = [f.type for f in r_invalid.findings]
    assert "credit_card" not in types


def test_aws_key_detection():
    eng = DetectionEngine()
    r = eng.scan("export AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE")
    assert any(f.type == "aws_access_key" for f in r.findings)
    assert r.risk_score >= 60


def test_github_token_detection():
    eng = DetectionEngine()
    token = "ghp_" + "a" * 36
    r = eng.scan(f"my token is {token} please")
    assert any(f.type == "github_token" for f in r.findings)


def test_private_key_block_detection():
    eng = DetectionEngine()
    payload = "-----BEGIN RSA PRIVATE KEY-----\nMIICXgIBAA..."
    r = eng.scan(payload)
    assert any(f.type == "private_key" for f in r.findings)
    assert r.risk_score >= 70


def test_jwt_detection():
    eng = DetectionEngine()
    jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc123def456"
    r = eng.scan(f"Authorization: Bearer {jwt}")
    assert any(f.type == "jwt" for f in r.findings)


def test_database_connection_string():
    eng = DetectionEngine()
    r = eng.scan("postgres://user:pass@db.acme.com:5432/customers")
    assert any(f.type == "db_connection" for f in r.findings)
    assert r.risk_score >= 55


def test_destination_multiplier_for_public_ai():
    eng = DetectionEngine()
    plain = eng.scan("My SSN is 123-45-6789")
    public = eng.scan("My SSN is 123-45-6789", destination="chat.openai.com")
    assert public.risk_score > plain.risk_score


def test_volume_increases_risk():
    eng = DetectionEngine()
    one = eng.scan("Email me at a@b.com")
    many_emails = "\n".join(f"user{i}@acme.com" for i in range(10))
    many = eng.scan(many_emails)
    assert many.risk_score > one.risk_score


def test_should_block_threshold():
    eng = DetectionEngine()
    r = eng.scan("My SSN is 123-45-6789", destination="chat.openai.com")
    assert r.should_block(threshold=50) is True
    assert r.should_block(threshold=99) is False


def test_performance_budget():
    """Engine should scan ~10KB content in well under 100ms."""
    eng = DetectionEngine()
    payload = ("Some lorem ipsum text with a@b.com sprinkled in. " * 200)
    r = eng.scan(payload)
    assert r.duration_ms < 100, f"Too slow: {r.duration_ms}ms"

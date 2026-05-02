"""End-to-end API tests for the new Phase-2 surface.

Spins up the Flask app against an in-memory SQLite, registers an admin user,
and exercises the new audit / api-key / pattern / forensics / report routes.
"""
from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

# Ensure each test process gets its own DB
os.environ["SENTINEL_DATABASE_URL"] = (
    f"sqlite:///{tempfile.NamedTemporaryFile(suffix='.db', delete=False).name}"
)
os.environ.setdefault("SENTINEL_AGENT_API_KEY", "sk_sentinel_demo")

from app import create_app  # noqa: E402
from app.auth import hash_password  # noqa: E402
from app.models.db import get_session  # noqa: E402
from app.models.entities import User  # noqa: E402


@pytest.fixture(scope="module")
def app():
    app = create_app()
    app.config["TESTING"] = True

    # Seed an admin user for session-protected endpoints.
    with app.app_context():
        db = get_session()
        if not db.query(User).filter_by(email="admin@test.local").first():
            db.add(
                User(
                    username="admin",
                    email="admin@test.local",
                    password_hash=hash_password("test1234"),
                    role="admin",
                    department="Security",
                )
            )
            db.commit()

    return app


@pytest.fixture
def client(app):
    return app.test_client()


@pytest.fixture
def auth_client(app, client):
    res = client.post(
        "/api/sentinel/auth/login",
        json={"email": "admin@test.local", "password": "test1234"},
    )
    assert res.status_code == 200
    return client


# ── audit ────────────────────────────────────────────────────────────────────


def test_login_writes_audit_entry(auth_client):
    res = auth_client.get("/api/sentinel/v1/audit?action=auth.login")
    assert res.status_code == 200
    events = res.get_json()["events"]
    assert any(e["action"] == "auth.login" for e in events)


def test_audit_unauth_returns_401(client):
    fresh = client.application.test_client()
    res = fresh.get("/api/sentinel/v1/audit")
    assert res.status_code == 401


# ── api keys ─────────────────────────────────────────────────────────────────


def test_api_key_create_revoke_delete(auth_client):
    create = auth_client.post("/api/sentinel/v1/api-keys", json={"label": "test agent"})
    assert create.status_code == 201
    body = create.get_json()["key"]
    plaintext = body["plaintextKey"]
    key_id = body["id"]
    assert plaintext.startswith("sk_sentinel_")
    assert "•" not in plaintext  # plaintext shown once

    # The new key authenticates against the scan endpoint
    res = auth_client.post(
        "/api/sentinel/v1/scan",
        json={"content": "no secrets here", "destination": "example.com"},
        headers={"X-Sentinel-Agent-Key": plaintext},
    )
    assert res.status_code == 200

    # Revoke
    rev = auth_client.patch(f"/api/sentinel/v1/api-keys/{key_id}", json={"action": "revoke"})
    assert rev.status_code == 200
    assert rev.get_json()["key"]["revoked"] is True

    # Now scan should reject the revoked key
    res = auth_client.post(
        "/api/sentinel/v1/scan",
        json={"content": "still nothing"},
        headers={"X-Sentinel-Agent-Key": plaintext},
    )
    assert res.status_code == 401

    # Delete
    delete = auth_client.delete(f"/api/sentinel/v1/api-keys/{key_id}")
    assert delete.status_code == 200


# ── patterns ─────────────────────────────────────────────────────────────────


def test_patterns_endpoint_for_agents(client):
    # Anonymous: must reject
    res = client.get("/api/sentinel/v1/patterns")
    assert res.status_code == 401

    # With agent key: returns version + patterns
    res = client.get("/api/sentinel/v1/patterns", headers={"X-Sentinel-Agent-Key": "sk_sentinel_demo"})
    assert res.status_code == 200
    body = res.get_json()
    assert "version" in body and "patterns" in body
    types = {p["type"] for p in body["patterns"]}
    assert "ssn" in types
    assert "aws_access_key" in types


# ── forensics ────────────────────────────────────────────────────────────────


def test_forensics_user_timeline(auth_client):
    # Drop in two incidents for a fake user via the scan endpoint
    for _ in range(2):
        auth_client.post(
            "/api/sentinel/v1/scan",
            json={
                "content": "AKIAIOSFODNN7EXAMPLE leaked",
                "destination": "chat.openai.com",
                "report": True,
                "username": "alice",
                "hostname": "ALICE-MBP",
            },
            headers={"X-Sentinel-Agent-Key": "sk_sentinel_demo"},
        )

    res = auth_client.get("/api/sentinel/v1/forensics/users/alice/timeline")
    assert res.status_code == 200
    body = res.get_json()
    assert body["summary"]["totalIncidents"] >= 2
    assert body["timeline"][0]["username"] == "alice"


def test_forensics_correlate(auth_client):
    res = auth_client.get("/api/sentinel/v1/forensics/correlate?by=destination")
    assert res.status_code == 200
    clusters = res.get_json()["clusters"]
    # We populated chat.openai.com twice in the previous test
    assert any(c["key"] == "chat.openai.com" for c in clusters)


def test_forensics_correlate_invalid_param(auth_client):
    res = auth_client.get("/api/sentinel/v1/forensics/correlate?by=banana")
    assert res.status_code == 400


# ── reports ──────────────────────────────────────────────────────────────────


def test_weekly_summary_pdf(auth_client):
    res = auth_client.get("/api/sentinel/v1/reports/weekly-summary.pdf")
    assert res.status_code == 200
    assert res.mimetype == "application/pdf"
    assert res.data.startswith(b"%PDF-")
    assert b"%%EOF" in res.data
    assert b"SENTINEL" in res.data


def test_marketplace_endpoints(auth_client):
    res = auth_client.get("/api/sentinel/v1/marketplace/status")
    assert res.status_code == 200
    assert res.get_json()["status"] == "operational"

    res = auth_client.get("/api/sentinel/v1/marketplace/sdk")
    assert res.status_code == 200
    assert "sdk" in res.get_json()

    res = auth_client.get("/api/sentinel/v1/marketplace/usage")
    assert res.status_code == 200
    assert "totalScans" in res.get_json()


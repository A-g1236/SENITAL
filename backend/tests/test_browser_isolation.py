from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

os.environ["SENTINEL_DATABASE_URL"] = (
    f"sqlite:///{tempfile.NamedTemporaryFile(suffix='.db', delete=False).name}"
)
os.environ.setdefault("SENTINEL_AGENT_API_KEY", "sk_sentinel_demo")

from app import create_app
from app.auth import hash_password
from app.models.db import get_session
from app.models.entities import User, Tenant, Policy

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


def test_browser_isolation_session_lifecycle(auth_client):
    # 1. Create a session
    resp = auth_client.post(
        "/api/sentinel/v1/browser-isolation/session",
        json={"url": "https://chatgpt.com"}
    )
    assert resp.status_code == 201
    data = resp.json
    assert "session" in data
    session_id = data["session"]["id"]
    assert data["session"]["targetUrl"] == "https://chatgpt.com"
    assert data["session"]["status"] == "active"

    # 2. Get session info
    resp = auth_client.get(
        f"/api/sentinel/v1/browser-isolation/sessions/{session_id}"
    )
    assert resp.status_code == 200
    assert resp.json["session"]["id"] == session_id

    # 3. Log telemetry
    resp = auth_client.post(
        f"/api/sentinel/v1/browser-isolation/sessions/{session_id}/telemetry",
        json={"event": "clipboard_blocked", "details": {"size": 1024}}
    )
    assert resp.status_code == 201

    # 4. Terminate session
    resp = auth_client.delete(
        f"/api/sentinel/v1/browser-isolation/sessions/{session_id}"
    )
    assert resp.status_code == 200

    # Verify termination
    resp = auth_client.get(
        f"/api/sentinel/v1/browser-isolation/sessions/{session_id}"
    )
    assert resp.status_code == 200
    assert resp.json["session"]["status"] == "terminated"


def test_scan_isolate_policy(app, client):
    # Setup isolate policy
    with app.app_context():
        db_session = get_session()
        tenant = Tenant(name="Isolate Tenant")
        db_session.add(tenant)
        db_session.commit()

        p = Policy(
            name="Isolate ChatGPT",
            enabled=True,
            enforcement_level="isolate",
            expression_rule="destination == 'chatgpt.com'",
            tenant_id=tenant.id
        )
        db_session.add(p)
        db_session.commit()

        # Create agent API key for tenant
        from app.services.api_keys import issue
        ak, plaintext = issue("test-isolate", created_by="test")
        ak.tenant_id = tenant.id
        db_session.commit()

    headers = {"X-Sentinel-Agent-Key": plaintext}

    resp = client.post(
        "/api/sentinel/v1/scan",
        headers=headers,
        json={
            "content": "Hello World",
            "destination": "chatgpt.com",
            "username": "test.user"
        }
    )
    assert resp.status_code == 200
    data = resp.json
    assert data["blocked"] is True
    assert "isolationSession" in data
    assert data["isolationSession"]["targetUrl"] == "chatgpt.com"

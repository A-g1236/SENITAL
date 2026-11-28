import os
import tempfile
from pathlib import Path

# Configure isolated temporary SQLite DB before importing app
_tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
os.environ["ENVIRONMENT"] = "development"
os.environ["DATABASE_URL"] = f"sqlite:///{Path(_tmp.name) / 'test_senital.db'}"

from fastapi.testclient import TestClient  # noqa: E402
from app.core.config import settings  # noqa: E402
from app.core.db import SessionLocal, init_db  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.main import app  # noqa: E402
from app.models.entities import Tenant, User  # noqa: E402

init_db()
client = TestClient(app)


def _login(username: str, password: str) -> str:
    res = client.post("/api/login", json={"username": username, "password": password})
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


def _ensure_employee():
    with SessionLocal() as db:
        u = db.query(User).filter_by(email="emp@shield.ai").first()
        if not u:
            t = db.query(Tenant).first()
            u = User(
                username="emp",
                email="emp@shield.ai",
                display_name="Employee User",
                password_hash=hash_password("EmpPass@2026!"),
                role="employee",
                tenant_id=t.id if t else None,
            )
            db.add(u)
            db.commit()


def test_health_and_security_headers():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"
    assert res.headers.get("X-Content-Type-Options") == "nosniff"
    assert res.headers.get("X-Frame-Options") == "DENY"


def test_unauthenticated_agent_endpoints_rejected():
    assert client.post("/api/sentinel/v1/scan", json={"content": "hello"}).status_code == 401
    assert client.post("/api/sentinel/v1/heartbeat", json={"hostname": "pc1"}).status_code == 401
    assert client.post("/api/sentinel/v1/telemetry", json={"batch": []}).status_code == 401
    assert client.post(
        "/api/sentinel/v1/incidents",
        json={"username": "a", "hostname": "b"},
    ).status_code == 401


def test_rbac_blocks_employee_from_admin_routes():
    _ensure_employee()
    emp_token = _login("emp@shield.ai", "EmpPass@2026!")
    headers = {"Authorization": f"Bearer {emp_token}"}
    assert client.get("/api/sentinel/v1/stats", headers=headers).status_code == 403
    assert client.get("/api/sentinel/v1/api-keys", headers=headers).status_code == 403
    assert client.post(
        "/api/sentinel/v1/policies",
        headers=headers,
        json={"name": "Rogue Policy"},
    ).status_code == 403
    assert client.get("/api/v1/keys", headers=headers).status_code == 403


def test_agent_key_lifecycle_heartbeat_and_shadow_ai_scan():
    admin_token = _login("admin@shield.ai", "Admin@Shield2026!")
    admin_headers = {"Authorization": f"Bearer {admin_headers_tok}" if False else f"Bearer {admin_token}"}

    # Create a dedicated agent enrollment key
    key_res = client.post("/api/sentinel/v1/api-keys", headers=admin_headers, json={"label": "Win-Test-Key"})
    assert key_res.status_code == 201, key_res.text
    agent_key = key_res.json()["plaintextKey"]
    key_id = key_res.json()["key"]["id"]

    # Heartbeat with valid agent key returns deviceId + Shadow AI policy bundle
    hb = client.post(
        "/api/sentinel/v1/heartbeat",
        headers={"X-Sentinel-Agent-Key": agent_key},
        json={
            "hostname": "WIN-TEST-01",
            "username": "alice",
            "platform_name": "windows",
            "cpu_usage": 14.5,
            "memory_usage": 42.0,
        },
    )
    assert hb.status_code == 200, hb.text
    hb_data = hb.json()
    assert hb_data["deviceId"]
    assert "chatgpt.com" in hb_data["policyUpdate"]["blockedDomains"]

    # Scan sensitive payload sent to Shadow AI destination -> blocked & incident persisted
    scan = client.post(
        "/api/sentinel/v1/scan",
        headers={"X-Sentinel-Agent-Key": agent_key},
        json={
            "content": "AWS key AKIAIOSFODNN7EXAMPLE going to chatgpt",
            "destination": "chatgpt.com",
            "source": "clipboard",
            "hostname": "WIN-TEST-01",
            "username": "alice",
            "report": True,
        },
    )
    assert scan.status_code == 200, scan.text
    scan_data = scan.json()
    assert scan_data["blocked"] is True
    assert scan_data["shadowAiDetected"] is True
    assert scan_data["riskScore"] >= 80
    assert scan_data["incident"]["id"].startswith("inc_")

    # Revoking the key immediately blocks further agent access
    rev = client.patch(f"/api/sentinel/v1/api-keys/{key_id}", headers=admin_headers)
    assert rev.status_code == 200
    assert (
        client.post(
            "/api/sentinel/v1/scan",
            headers={"X-Sentinel-Agent-Key": agent_key},
            json={"content": "test"},
        ).status_code
        == 401
    )


def test_dashboard_and_gateway_endpoints():
    admin_token = _login("admin@shield.ai", "Admin@Shield2026!")
    h = {"Authorization": f"Bearer {admin_token}"}

    assert client.get("/api/v1/stats", headers=h).status_code == 200
    assert client.get("/api/v1/incidents", headers=h).status_code == 200
    assert client.get("/api/v1/models", headers=h).status_code == 200
    assert client.get("/api/v1/analytics/compliance", headers=h).status_code == 200
    assert client.get("/api/v1/analytics/cost", headers=h).status_code == 200
    assert client.get("/api/sentinel/v1/devices", headers=h).status_code == 200
    assert client.get("/api/sentinel/v1/devices/stats", headers=h).status_code == 200
    assert client.get("/api/sentinel/v1/shadow-ai/catalog", headers=h).status_code == 200

    # Vault key encryption & masking
    vk = client.post(
        "/api/v1/keys",
        headers=h,
        json={"provider": "openai", "key": "sk-test-secret-value-123456", "label": "Primary"},
    )
    assert vk.status_code == 201
    assert "sk-test-secret-value" not in vk.json()["key"]["maskedKey"]

    # PDF report export
    pdf_res = client.get("/api/sentinel/v1/reports/weekly-summary.pdf", headers=h)
    assert pdf_res.status_code == 200
    assert pdf_res.content.startswith(b"%PDF")

    # Unsupported remote command blocked
    devs = client.get("/api/sentinel/v1/devices", headers=h).json()["devices"]
    assert len(devs) >= 1
    bad_cmd = client.post(
        f"/api/sentinel/v1/devices/{devs[0]['id']}/command",
        headers=h,
        json={"type": "rm_rf_everything"},
    )
    assert bad_cmd.status_code == 400

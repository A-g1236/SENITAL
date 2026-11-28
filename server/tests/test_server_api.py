"""Comprehensive end-to-end API test suite for SENITAL Unified FastAPI Server.
Exercises Auth, Sentinel Endpoint DLP, Fleet Management (UEM), Forensics, Reports,
and AI-DLP Gateway microservices.
"""
import os
import tempfile
import pytest
from fastapi.testclient import TestClient

# Ensure test DB isolation
test_db_file = tempfile.NamedTemporaryFile(suffix=".db", delete=False).name
os.environ["DATABASE_URL"] = f"sqlite:///{test_db_file}"
os.environ["ENVIRONMENT"] = "testing"
os.environ["JWT_SECRET"] = "test-secret-key-32-chars-long-12345678"

from app.main import app
from app.core.db import init_db, SessionLocal
from app.models.entities import User, Endpoint, Incident, Policy, ManagedModel


@pytest.fixture(scope="module")
def client():
    init_db()
    with TestClient(app) as c:
        yield c


@pytest.fixture(scope="module")
def auth_headers(client):
    res = client.post(
        "/api/login",
        json={"username": "admin@shield.ai", "password": "Admin@Shield2026!"},
    )
    assert res.status_code == 200, res.text
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


# ── Health Checks ────────────────────────────────────────────────────────────

def test_health_checks(client):
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"

    res_sentinel = client.get("/api/sentinel/health")
    assert res_sentinel.status_code == 200
    assert res_sentinel.json()["status"] == "ok"


# ── Auth & Users ─────────────────────────────────────────────────────────────

def test_login_and_verify(client, auth_headers):
    me_res = client.get("/api/verify", headers=auth_headers)
    assert me_res.status_code == 200
    assert me_res.json()["email"] == "admin@shield.ai"

    me_sentinel = client.get("/api/sentinel/auth/me", headers=auth_headers)
    assert me_sentinel.status_code == 200
    assert me_sentinel.json()["username"] == "admin"


def test_password_reset_flow(client, monkeypatch):
    import re
    from app.core.config import settings
    from app.core.security import hash_password

    # Ensure a dedicated disposable user exists for password reset round-trip
    with SessionLocal() as db:
        u = db.query(User).filter_by(email="reset-test@shield.ai").first()
        if not u:
            u = User(
                username="reset_test",
                email="reset-test@shield.ai",
                display_name="Reset Test",
                password_hash=hash_password("InitialPass2026!"),
                role="employee",
            )
            db.add(u)
            db.commit()

    # Without SMTP in production -> 503
    monkeypatch.setattr(settings, "ENVIRONMENT", "production")
    monkeypatch.setattr(settings, "SMTP_HOST", "")
    prod_res = client.post("/api/forgot-password", json={"email": "reset-test@shield.ai"})
    assert prod_res.status_code == 503

    # With SMTP configured -> email dispatched and token never leaked in JSON
    sent_messages = []

    class _FakeSMTP:
        def __init__(self, host, port, timeout=15):
            pass

        def __enter__(self):
            return self

        def __exit__(self, exc_type, exc, tb):
            return False

        def starttls(self):
            pass

        def login(self, user, password):
            pass

        def send_message(self, msg):
            sent_messages.append(msg)

    monkeypatch.setattr(settings, "ENVIRONMENT", "testing")
    monkeypatch.setattr(settings, "SMTP_HOST", "smtp.example.com")
    monkeypatch.setattr(settings, "SMTP_PORT", 587)
    monkeypatch.setattr(settings, "SMTP_USER", "mailer@example.com")
    monkeypatch.setattr(settings, "SMTP_PASSWORD", "app-secret-pass")
    monkeypatch.setattr(settings, "FROM_EMAIL", "noreply@shield.ai")
    monkeypatch.setattr("app.api.auth.smtplib.SMTP", _FakeSMTP)

    forgot = client.post("/api/forgot-password", json={"email": "reset-test@shield.ai"})
    assert forgot.status_code == 200
    assert forgot.json()["status"] == "sent"
    assert "token" not in forgot.json()
    assert len(sent_messages) == 1

    # Request a second token for the same account; resetting with one must invalidate both
    forgot_2 = client.post("/api/forgot-password", json={"email": "reset-test@shield.ai"})
    assert forgot_2.status_code == 200
    assert len(sent_messages) == 2

    m1 = re.search(r"Recovery token:\s*(\S+)", sent_messages[0].get_content())
    m2 = re.search(r"Recovery token:\s*(\S+)", sent_messages[1].get_content())
    assert m1 and m2
    token = m2.group(1)
    earlier_token = m1.group(1)

    # Missing or invalid token must be rejected
    bad_reset = client.post("/api/reset-password", json={"password": "NewSecretPassword2026!"})
    assert bad_reset.status_code == 400
    bad_tok = client.post("/api/reset-password", json={"token": "invalid-token", "password": "NewSecretPassword2026!"})
    assert bad_tok.status_code == 400

    # Valid token completes password reset and allows sign-in with new password
    ok_reset = client.post(
        "/api/reset-password",
        json={"email": "reset-test@shield.ai", "token": token, "new_password": "UpdatedSecret2026!"},
    )
    assert ok_reset.status_code == 200, ok_reset.text
    login_res = client.post(
        "/api/login",
        json={"username": "reset-test@shield.ai", "password": "UpdatedSecret2026!"},
    )
    assert login_res.status_code == 200

    # Reusing the same token or any earlier unused token for the account must fail
    reuse_res = client.post(
        "/api/reset-password",
        json={"email": "reset-test@shield.ai", "token": token, "new_password": "AnotherSecret2026!"},
    )
    assert reuse_res.status_code == 400
    earlier_res = client.post(
        "/api/reset-password",
        json={"email": "reset-test@shield.ai", "token": earlier_token, "new_password": "AnotherSecret2026!"},
    )
    assert earlier_res.status_code == 400


@pytest.fixture(scope="module")
def agent_headers(client, auth_headers):
    res = client.post(
        "/api/sentinel/v1/api-keys",
        json={"label": "API-Suite-Agent-Key"},
        headers=auth_headers,
    )
    assert res.status_code == 201, res.text
    return {"X-Sentinel-Agent-Key": res.json()["plaintextKey"]}


# ── Sentinel Fleet & UEM (Unified Endpoint Management) ──────────────────────

def test_sentinel_stats(client, auth_headers):
    res = client.get("/api/sentinel/v1/stats", headers=auth_headers)
    assert res.status_code == 200
    data = res.json()
    assert "totalIncidents" in data
    assert "activeAgents" in data


def test_device_stats(client, auth_headers):
    res = client.get("/api/sentinel/v1/devices/stats", headers=auth_headers)
    assert res.status_code == 200
    data = res.json()
    assert "totalDevices" in data
    assert "onlineDevices" in data
    assert "avgTrustScore" in data


def test_agent_heartbeat_and_devices_list(client, auth_headers, agent_headers):
    # Agent check-in
    hb_payload = {
        "device_id": "dev_test_001",
        "hostname": "WORKSTATION-SEC-01",
        "username": "alice.security",
        "platform_name": "windows",
        "ip_address": "192.168.1.120",
        "mac_address": "00:1A:2B:3C:4D:5E",
        "cpu_usage": 14.5,
        "memory_usage": 45.2,
        "disk_usage": 32.0,
        "uptime_seconds": 3600,
        "active_window": "VSCode - secure_gateway.py",
        "incident_count": 0,
        "blocked_requests": 0,
    }
    hb_res = client.post(
        "/api/sentinel/v1/heartbeat",
        json=hb_payload,
        headers=agent_headers,
    )
    assert hb_res.status_code == 200
    hb_data = hb_res.json()
    assert hb_data["status"] == "ok"

    # Query devices list
    dev_res = client.get("/api/sentinel/v1/devices", headers=auth_headers)
    assert dev_res.status_code == 200
    assert "devices" in dev_res.json()
    devices = dev_res.json()["devices"]
    assert any(d["hostname"] == "WORKSTATION-SEC-01" for d in devices)


def test_device_command_dispatch(client, auth_headers, agent_headers):
    # Dispatch command to device
    cmd_res = client.post(
        "/api/sentinel/v1/devices/dev_test_001/command",
        json={"commandType": "run_scan", "payload": {"depth": "full"}},
        headers=auth_headers,
    )
    assert cmd_res.status_code == 200
    cmd_data = cmd_res.json()
    assert cmd_data["ok"] is True
    assert cmd_data["command"]["commandType"] == "run_scan"

    # Heartbeat picks up the pending command
    hb_res = client.post(
        "/api/sentinel/v1/heartbeat",
        json={"device_id": "dev_test_001", "hostname": "WORKSTATION-SEC-01"},
        headers=agent_headers,
    )
    assert hb_res.status_code == 200
    cmds = hb_res.json()["commands"]
    assert any(c["commandType"] == "run_scan" for c in cmds)


def test_agent_telemetry_ingestion(client, agent_headers):
    batch_payload = {
        "hostname": "WORKSTATION-SEC-01",
        "username": "alice.security",
        "batch": [
            {
                "app_name": "Google Chrome",
                "window_title": "ChatGPT - Research",
                "url": "https://chatgpt.com",
                "duration_seconds": 120,
            },
            {
                "app_name": "Terminal",
                "window_title": "bash - git push",
                "url": "",
                "duration_seconds": 35,
            },
        ],
    }
    tel_res = client.post(
        "/api/sentinel/v1/telemetry",
        json=batch_payload,
        headers=agent_headers,
    )
    assert tel_res.status_code == 200
    assert tel_res.json()["ingested"] == 2


# ── Sentinel Detection & Scanning ───────────────────────────────────────────

def test_scan_and_inline_incident_creation(client, agent_headers):
    payload = {
        "content": "Confidential AWS key: AKIAIOSFODNN7EXAMPLE and private password in https://admin:SuperSecret123@db.prod.internal",
        "destination": "chat.openai.com",
        "source": "clipboard",
        "hostname": "WORKSTATION-SEC-01",
        "username": "alice.security",
        "report": True,
    }
    scan_res = client.post(
        "/api/sentinel/v1/scan",
        json=payload,
        headers=agent_headers,
    )
    assert scan_res.status_code == 200
    data = scan_res.json()
    assert data["riskScore"] >= 60
    assert data["blocked"] is True
    assert any(f["type"] == "aws_access_key" for f in data["findings"])


def test_incidents_list_and_update(client, auth_headers):
    inc_res = client.get("/api/sentinel/v1/incidents", headers=auth_headers)
    assert inc_res.status_code == 200
    data = inc_res.json()
    assert "incidents" in data
    incidents = data["incidents"]
    assert len(incidents) > 0

    first_id = incidents[0]["id"]
    patch_res = client.patch(
        f"/api/sentinel/v1/incidents/{first_id}",
        json={"resolved": True, "notes": "Audited and verified by security team"},
        headers=auth_headers,
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["incident"]["resolved"] is True


def test_patterns_endpoint(client, auth_headers):
    res = client.get("/api/sentinel/v1/patterns", headers=auth_headers)
    assert res.status_code == 200
    data = res.json()
    assert "patterns" in data
    types = {p.get("type") for p in data["patterns"]}
    assert "ssn" in types
    assert "aws_access_key" in types


# ── Forensics & Reports ──────────────────────────────────────────────────────

def test_forensics_timeline(client, auth_headers):
    res = client.get("/api/sentinel/v1/forensics/users/alice.security/timeline", headers=auth_headers)
    assert res.status_code == 200
    data = res.json()
    assert "timeline" in data
    assert "summary" in data


def test_forensics_correlate(client, auth_headers):
    res = client.get("/api/sentinel/v1/forensics/correlate?by=destination", headers=auth_headers)
    assert res.status_code == 200
    data = res.json()
    assert "clusters" in data


def test_report_downloads(client, auth_headers):
    # PDF summary
    pdf_res = client.get("/api/sentinel/v1/reports/weekly-summary.pdf", headers=auth_headers)
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"] == "application/pdf"
    assert pdf_res.content.startswith(b"%PDF-")

    # CSV report
    csv_res = client.get("/api/sentinel/v1/reports/incidents.csv", headers=auth_headers)
    assert csv_res.status_code == 200
    assert "Timestamp" in csv_res.text

    # Root alias downloads require auth (use fresh client without module login cookie)
    with TestClient(app) as anon_client:
        assert anon_client.get("/api/reports/compliance.pdf").status_code == 401
    root_pdf = client.get("/api/reports/compliance.pdf", headers=auth_headers)
    assert root_pdf.status_code == 200
    assert root_pdf.content.startswith(b"%PDF-")


# ── AI-DLP Microservices (Overview, Models, Keys, Compliance, Cost) ─────────

def test_aidlp_stats(client, auth_headers):
    res = client.get("/api/v1/stats", headers=auth_headers)
    assert res.status_code == 200
    data = res.json()
    assert "scanned" in data
    assert "sparkline" in data


def test_aidlp_models_crud(client, auth_headers):
    # Get models (frontend requires { "models": [...] })
    get_res = client.get("/api/v1/models", headers=auth_headers)
    assert get_res.status_code == 200
    data = get_res.json()
    assert "models" in data
    assert len(data["models"]) > 0

    # Create model
    create_res = client.post(
        "/api/v1/models",
        json={"name": "Custom Fine-tuned LLM", "provider": "vllm", "endpoint": "http://10.0.0.5:8000"},
        headers=auth_headers,
    )
    assert create_res.status_code == 200
    created_id = create_res.json()["model"]["id"]

    # Kill switch model
    patch_res = client.patch(
        "/api/v1/models",
        json={"id": created_id, "action": "kill"},
        headers=auth_headers,
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["model"]["status"] == "killed"

    # Delete model
    del_res = client.delete(f"/api/v1/models?id={created_id}", headers=auth_headers)
    assert del_res.status_code == 200


def test_aidlp_keys_crud(client, auth_headers):
    # Create key
    create_res = client.post(
        "/api/v1/keys",
        json={"provider": "anthropic", "key": "sk-ant-api03-abcdef1234567890", "label": "Claude Prod"},
        headers=auth_headers,
    )
    assert create_res.status_code == 201
    key_id = create_res.json()["key"]["id"]
    assert "..." in create_res.json()["key"]["maskedKey"]

    # Revoke key
    patch_res = client.patch(
        "/api/v1/keys",
        json={"id": key_id, "action": "revoke"},
        headers=auth_headers,
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["key"]["status"] == "revoked"

    # Delete key
    del_res = client.delete(f"/api/v1/keys?id={key_id}", headers=auth_headers)
    assert del_res.status_code == 200


def test_aidlp_clean_and_chat_completions(client, auth_headers):
    # Clean / redact text
    clean_res = client.post(
        "/api/v1/clean",
        json={"text": "Hello, contact me at analyst@shield.ai or call 555-019-2834"},
        headers=auth_headers,
    )
    assert clean_res.status_code == 200
    assert "[REDACTED_" in clean_res.json()["clean_text"]

    # Chat completion proxy
    chat_res = client.post(
        "/api/v1/chat/completions",
        json={
            "model": "gpt-4o",
            "messages": [{"role": "user", "content": "Help me summarize employee safety guidelines"}],
        },
        headers=auth_headers,
    )
    assert chat_res.status_code == 200
    assert "choices" in chat_res.json()
    assert chat_res.json()["choices"][0]["finish_reason"] == "stop"


def test_aidlp_compliance_and_cost(client, auth_headers):
    comp_res = client.get("/api/v1/analytics/compliance", headers=auth_headers)
    assert comp_res.status_code == 200
    comp_data = comp_res.json()
    assert "savingsByRegulation" in comp_data
    assert "riskScore" in comp_data
    assert "grade" in comp_data["riskScore"]

    cost_res = client.get("/api/v1/analytics/cost", headers=auth_headers)
    assert cost_res.status_code == 200
    assert "byModel" in cost_res.json()


def test_console_settings_integrations_and_tickets(client, auth_headers, monkeypatch):
    import threading
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
    from app.core.config import settings
    from app.core.security import hash_password
    from app.models.entities import SupportTicket, Tenant, TenantSetting

    class _ProbeHandler(BaseHTTPRequestHandler):
        def do_HEAD(self):
            if self.path == "/redirect":
                self.send_response(302)
                self.send_header("Location", "http://169.254.169.254/latest/meta-data/")
                self.end_headers()
            else:
                self.send_response(200)
                self.end_headers()

        def log_message(self, format, *args):
            pass

    srv = ThreadingHTTPServer(("127.0.0.1", 0), _ProbeHandler)
    port = srv.server_address[1]
    t = threading.Thread(target=srv.serve_forever, daemon=True)
    t.start()

    try:
        # Settings GET + PATCH persistence
        s_get = client.get("/api/v1/settings", headers=auth_headers)
        assert s_get.status_code == 200
        assert "maxTokenLimit" in s_get.json()

        s_patch = client.patch(
            "/api/v1/settings",
            json={"maxTokenLimit": 16384, "auditRetentionDays": 365},
            headers=auth_headers,
        )
        assert s_patch.status_code == 200
        assert s_patch.json()["settings"]["maxTokenLimit"] == 16384

        s_get2 = client.get("/api/v1/settings", headers=auth_headers)
        assert s_get2.json()["auditRetentionDays"] == 365

        # Integrations GET + PATCH (secret encrypted & never leaked) + real HTTP probe
        i_get = client.get("/api/v1/integrations", headers=auth_headers)
        assert i_get.status_code == 200
        assert len(i_get.json()["integrations"]) >= 5

        i_patch = client.patch(
            "/api/v1/integrations",
            json={
                "id": "elk",
                "enabled": True,
                "config": {
                    "endpoint": f"http://127.0.0.1:{port}/_health",
                    "channel": "senital",
                    "secret": "super-secret-hec-token",
                },
            },
            headers=auth_headers,
        )
        assert i_patch.status_code == 200
        cfg = i_patch.json()["integration"]["config"]
        assert cfg["configured"] is True
        assert "encryptedSecret" not in cfg
        assert "super-secret-hec-token" not in str(cfg)

        i_test = client.post("/api/v1/integrations/elk/test", headers=auth_headers)
        assert i_test.status_code == 200, i_test.text
        assert i_test.json()["ok"] is True
        assert i_test.json()["httpStatus"] == 200

        # Redirects must NOT be followed (SSRF protection)
        client.patch(
            "/api/v1/integrations",
            json={"id": "jira", "config": {"endpoint": f"http://127.0.0.1:{port}/redirect", "channel": "sec"}},
            headers=auth_headers,
        )
        redir_test = client.post("/api/v1/integrations/jira/test", headers=auth_headers)
        assert redir_test.status_code == 502

        # Production blocks loopback/private endpoints
        monkeypatch.setattr(settings, "ENVIRONMENT", "production")
        prod_priv = client.patch(
            "/api/v1/integrations",
            json={"id": "splunk", "config": {"endpoint": f"http://127.0.0.1:{port}/_health", "channel": "s"}},
            headers=auth_headers,
        )
        assert prod_priv.status_code == 400
        monkeypatch.undo()

        # Unreachable endpoint must fail with 502 instead of faking success
        client.patch(
            "/api/v1/integrations",
            json={"id": "datadog", "config": {"endpoint": "http://127.0.0.1:1/unreachable", "channel": "dd"}},
            headers=auth_headers,
        )
        bad_test = client.post("/api/v1/integrations/datadog/test", headers=auth_headers)
        assert bad_test.status_code == 502

        # Support tickets: admin sees tenant tickets; employee only sees own tickets
        t_post = client.post(
            "/api/v1/support/tickets",
            json={"subject": "Admin Confidential Case", "channel": "Priority SOC support", "priority": "P1", "description": "Admin ticket detail"},
            headers=auth_headers,
        )
        assert t_post.status_code == 201

        with SessionLocal() as db:
            emp = db.query(User).filter_by(email="emp-ticket@shield.ai").first()
            if not emp:
                admin_u = db.query(User).filter_by(email="admin@shield.ai").first()
                emp = User(
                    username="emp_ticket",
                    email="emp-ticket@shield.ai",
                    display_name="Employee Ticket",
                    password_hash=hash_password("EmpTicket@2026!"),
                    role="employee",
                    tenant_id=admin_u.tenant_id if admin_u else None,
                )
                db.add(emp)
            # Legacy null-tenant ticket & setting should backfill on init_db()
            db.add(SupportTicket(subject="Legacy Ticket Backfill", tenant_id=None, created_by="old@shield.ai"))
            if not db.query(TenantSetting).filter_by(key="console_settings").first():
                db.add(TenantSetting(key="console_settings", value={"maxTokenLimit": 4096}, tenant_id=None))
            db.commit()

        init_db()
        with SessionLocal() as db:
            default_tenant = db.query(Tenant).filter_by(name="Default Org").first()
            legacy_tkt = db.query(SupportTicket).filter_by(subject="Legacy Ticket Backfill").first()
            assert legacy_tkt is not None and legacy_tkt.tenant_id == default_tenant.id
            assert db.query(TenantSetting).filter_by(key="console_settings", tenant_id=None).first() is None

        emp_login = client.post("/api/login", json={"username": "emp-ticket@shield.ai", "password": "EmpTicket@2026!"})
        assert emp_login.status_code == 200
        emp_hdrs = {"Authorization": f"Bearer {emp_login.json()['access_token']}"}
        emp_tickets = client.get("/api/v1/support/tickets", headers=emp_hdrs).json()["tickets"]
        assert all(t["subject"] != "Admin Confidential Case" for t in emp_tickets)

        admin_tickets = client.get("/api/v1/support/tickets", headers=auth_headers).json()["tickets"]
        assert any(t["subject"] == "Admin Confidential Case" for t in admin_tickets)
        assert any(t["subject"] == "Legacy Ticket Backfill" for t in admin_tickets)
    finally:
        srv.shutdown()

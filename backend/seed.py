"""Seed the Sentinel database with demo data.

Idempotent: re-running won't create duplicates.

Usage:
    python seed.py
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from app import create_app
from app.auth import hash_password
from app.models.db import get_session
from app.models.entities import Endpoint, Incident, Policy, User, Tenant


def _ago(**kwargs) -> datetime:
    return datetime.now(timezone.utc) - timedelta(**kwargs)


def seed():
    app = create_app()
    with app.app_context():
        db = get_session()

        default_tenant = db.scalar(select(Tenant).where(Tenant.name == "Default Organization"))
        if not default_tenant:
            default_tenant = Tenant(name="Default Organization")
            db.add(default_tenant)
            db.commit()

        if db.scalar(select(User).where(User.email == "admin@sentinel.local")) is None:
            db.add(
                User(
                    username="admin",
                    email="admin@sentinel.local",
                    password_hash=hash_password("sentinel123"),
                    role="admin",
                    department="Security",
                    tenant_id=default_tenant.id,
                )
            )

        sample_users = [
            ("j.smith", "j.smith@acme.com", "Sales", "employee", 87, 14, _ago(minutes=2)),
            ("m.patel", "m.patel@acme.com", "Engineering", "employee", 72, 9, _ago(minutes=8)),
            ("l.kim", "l.kim@acme.com", "Customer Success", "manager", 61, 7, _ago(minutes=22)),
            ("r.alvarez", "r.alvarez@acme.com", "Engineering", "employee", 54, 5, _ago(minutes=45)),
            ("s.nakamura", "s.nakamura@acme.com", "Marketing", "employee", 28, 3, _ago(minutes=78)),
            ("d.wong", "d.wong@acme.com", "Clinical", "analyst", 84, 6, _ago(hours=3)),
            ("a.kowalski", "a.kowalski@acme.com", "Engineering", "employee", 70, 4, _ago(hours=4)),
            ("b.osei", "b.osei@acme.com", "Finance", "employee", 12, 0, None),
        ]
        for username, email, dept, role, risk, count, last in sample_users:
            existing = db.scalar(select(User).where(User.username == username))
            if existing:
                continue
            db.add(
                User(
                    username=username,
                    email=email,
                    department=dept,
                    role=role,
                    risk_score=risk,
                    incident_count=count,
                    last_incident_at=last,
                    tenant_id=default_tenant.id,
                )
            )
        db.commit()

        # Endpoints
        sample_endpoints = [
            ("JSMITH-MBP", "j.smith", "macos", "14.5", _ago(minutes=0), "10.0.12.42", 14),
            ("MPATEL-WIN", "m.patel", "windows", "11", _ago(minutes=1), "10.0.12.51", 9),
            ("LKIM-MBP", "l.kim", "macos", "14.4", _ago(minutes=2), "10.0.13.18", 7),
            ("RALVAREZ-LIN", "r.alvarez", "linux", "Ubuntu 22.04", _ago(minutes=3), "10.0.13.22", 5),
            ("SNAKA-WIN", "s.nakamura", "windows", "10", _ago(minutes=35), "10.0.14.7", 3),
            ("DWONG-MBP", "d.wong", "macos", "14.5", _ago(minutes=0), "10.0.15.4", 6),
            ("AKOW-LIN", "a.kowalski", "linux", "Fedora 40", _ago(minutes=4), "10.0.13.91", 4),
            ("BOSEI-MBP", "b.osei", "macos", "14.5", _ago(minutes=8), "10.0.16.20", 0),
            ("JSMITH-IPHONE", "j.smith", "ios", "17.4", _ago(minutes=5), "10.0.17.15", 0),
            ("MPATEL-PIXEL", "m.patel", "android", "14", _ago(minutes=12), "10.0.17.44", 0),
            ("DWONG-IPAD", "d.wong", "ios", "17.3", _ago(minutes=45), "10.0.18.9", 0),
        ]
        for hostname, user, os_, ver, last, ip, count in sample_endpoints:
            if db.scalar(select(Endpoint).where(Endpoint.hostname == hostname)):
                continue
            db.add(
                Endpoint(
                    hostname=hostname,
                    username=user,
                    os=os_,
                    os_version=ver,
                    last_seen=last,
                    ip_address=ip,
                    incident_count=count,
                    tenant_id=default_tenant.id,
                )
            )
        db.commit()

        # Policies
        sample_policies = [
            (
                "Block PII to public AI",
                "Prevents PII (SSN, credit cards, health records) from reaching ChatGPT, Claude, Gemini.",
                True,
                60,
                ["chat.openai.com", "claude.ai", "gemini.google.com", "perplexity.ai", "you.com"],
                "block",
                "all",
                [],
            ),
            (
                "Block credentials & secrets",
                "Catches AWS/GCP/Azure keys, GitHub tokens, JWTs, and private keys.",
                True,
                50,
                ["chat.openai.com", "claude.ai", "huggingface.co"],
                "block",
                "all",
                [],
            ),
            (
                "Warn on internal URLs",
                "Soft-warns employees pasting internal Confluence/wiki URLs into public AI tools.",
                True,
                30,
                [],
                "warn",
                "all",
                [],
            ),
            (
                "HIPAA — block PHI",
                "Strict block on patient identifiers, MRNs, and clinical notes.",
                True,
                40,
                [],
                "block",
                "department",
                ["clinical", "billing"],
            ),
        ]
        for name, desc, enabled, thresh, domains, level, scope, scope_vals in sample_policies:
            if db.scalar(select(Policy).where(Policy.name == name)):
                continue
            db.add(
                Policy(
                    name=name,
                    description=desc,
                    enabled=enabled,
                    block_threshold=thresh,
                    blocked_domains=domains,
                    enforcement_level=level,
                    scope=scope,
                    scope_values=scope_vals,
                    tenant_id=default_tenant.id,
                )
            )
        db.commit()

        # A handful of seed incidents so the dashboard has something to show.
        seed_incidents = [
            (
                "j.smith", "JSMITH-MBP", "clipboard", "chat.openai.com",
                "PII to public AI", 92,
                [
                    {"type": "ssn", "label": "US SSN", "count": 1, "riskContribution": 50, "example": "•••-••-1234"},
                    {"type": "email", "label": "Email", "count": 2, "riskContribution": 20, "example": "j••@acme.com"},
                ],
                "Hi, can you help me draft an email to John (john.doe@acme.com)? His SSN is 123-45-6789 and...",
                True, _ago(minutes=2),
            ),
            (
                "m.patel", "MPATEL-WIN", "browser", "claude.ai",
                "Source code leak", 71,
                [
                    {"type": "aws_access_key", "label": "AWS access key", "count": 1, "riskContribution": 60, "example": "AKIA••••WXYZ"},
                ],
                "Why is this Lambda failing?\nAWS_ACCESS_KEY_ID=AKIA1234567890ABCDEF",
                True, _ago(minutes=8),
            ),
            (
                "l.kim", "LKIM-MBP", "network", "gemini.google.com",
                "Customer data exposure", 64,
                [
                    {"type": "email", "label": "Email", "count": 12, "riskContribution": 40},
                    {"type": "phone", "label": "Phone", "count": 5, "riskContribution": 24},
                ],
                "Please summarize this customer list:\nname,email,phone\nJane Doe,jane@cust.com...",
                False, _ago(minutes=22),
            ),
            (
                "d.wong", "DWONG-MBP", "browser", "perplexity.ai",
                "Healthcare PHI", 88,
                [
                    {"type": "medical_record", "label": "MRN", "count": 1, "riskContribution": 55},
                ],
                "Patient John Doe, MRN 0000-1234, diagnosed with...",
                True, _ago(hours=3),
            ),
        ]
        if db.scalar(select(Incident).limit(1)) is None:
            for u, h, src, dst, t, score, findings, snippet, blocked, ts in seed_incidents:
                db.add(
                    Incident(
                        username=u, hostname=h, source=src, destination=dst,
                        incident_type=t, risk_score=score, findings=findings,
                        content_snippet=snippet, blocked=blocked, timestamp=ts,
                        tenant_id=default_tenant.id,
                    )
                )
            db.commit()

        print("✓ Seed complete")
        print("  Login: admin@sentinel.local / sentinel123")


if __name__ == "__main__":
    seed()

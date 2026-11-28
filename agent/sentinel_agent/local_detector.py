"""Bundled mini-detector used when the backend package isn't importable.

This is a reduced version of `backend/app/detection/engine.py` — the patterns
catalog is identical to keep agent / server detection consistent. If the
backend is in PYTHONPATH the agent imports the canonical version instead.
"""
from __future__ import annotations

import re
import time
from dataclasses import dataclass, field
from typing import Any

from .network import AI_APPS, AI_DOMAINS


@dataclass
class Finding:
    type: str
    label: str
    count: int
    risk_contribution: int
    example: str | None = None


@dataclass
class ScanResult:
    risk_score: int
    findings: list[Finding] = field(default_factory=list)
    duration_ms: float = 0.0

    def should_block(self, threshold: int) -> bool:
        return self.risk_score >= threshold


_PATTERNS: list[tuple[str, str, re.Pattern, int]] = [
    ("ssn", "US Social Security Number",
     re.compile(r"\b(?!000|666|9\d{2})\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b"), 50),
    ("email", "Email address",
     re.compile(r"\b[\w._%+-]+@[\w.-]+\.[A-Za-z]{2,}\b"), 10),
    ("aws_access_key", "AWS access key id",
     re.compile(r"\bAKIA[0-9A-Z]{16}\b"), 60),
    ("github_token", "GitHub PAT",
     re.compile(r"\bghp_[A-Za-z0-9]{36}\b"), 55),
    ("private_key", "Private key (PEM)",
     re.compile(r"-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----"), 70),
    ("jwt", "JWT token",
     re.compile(r"\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b"), 30),
    ("db_connection", "Database connection string",
     re.compile(r"\b(?:postgres|mysql|mongodb|redis)(?:\+[a-z]+)?://[^\s'\"]+", re.I), 55),
]


def contains_shadow_ai_reference(text: str, domains=None, apps=None) -> bool:
    """Match known Shadow AI URLs and desktop app titles without hostname spoofing."""
    if not text:
        return False
    lowered = text.lower()
    domain_set = AI_DOMAINS | {str(d).lower().rstrip(".") for d in (domains or [])}
    app_set = AI_APPS | {str(a).lower() for a in (apps or [])}
    for domain in domain_set:
        if re.search(r"(?<![a-z0-9.-])(?:[a-z0-9-]+\.)*" + re.escape(domain) + r"(?![a-z0-9.-])", lowered):
            return True
    without_urls = re.sub(r"https?://\S+", " ", lowered)
    return any(app and app in without_urls for app in app_set)


def _mask(value: str) -> str:
    v = value.strip()
    return v if len(v) <= 4 else "•" * (len(v) - 4) + v[-4:]


class DetectionEngine:
    def scan(self, content: str, destination: str = "") -> ScanResult:
        start = time.perf_counter()
        findings: list[Finding] = []
        if not content:
            return ScanResult(0)
        for type_, label, regex, base in _PATTERNS:
            matches = regex.findall(content)
            if not matches:
                continue
            count = len(matches)
            findings.append(
                Finding(
                    type=type_,
                    label=label,
                    count=count,
                    risk_contribution=min(base + (count - 1) * 5, 100),
                    example=_mask(matches[0] if isinstance(matches[0], str) else ""),
                )
            )
        if findings:
            sorted_c = sorted((f.risk_contribution for f in findings), reverse=True)
            base = sorted_c[0] + sum(sorted_c[1:]) * 0.30
        else:
            base = 0
        return ScanResult(
            risk_score=int(min(round(base), 100)),
            findings=findings,
            duration_ms=(time.perf_counter() - start) * 1000,
        )

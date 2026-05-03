"""PII / secret pattern catalog.

Each pattern carries a base risk score (0-100) and a human-readable label.
Risk scores reflect *single-occurrence* severity. The engine boosts on volume.

Patterns are deliberately tight to keep the false-positive rate low. For
broader fuzzy detection (free-text PHI etc.) a downstream NER layer would slot
into DetectionEngine.scan() — out of scope for the MVP.
"""
from __future__ import annotations

import re
from dataclasses import dataclass


@dataclass(frozen=True)
class Pattern:
    type: str
    label: str
    regex: re.Pattern
    base_risk: int
    validator: str | None = None  # name of an optional Luhn-style check


def _luhn(number: str) -> bool:
    digits = [int(c) for c in number if c.isdigit()]
    if len(digits) < 13 or len(digits) > 19:
        return False
    total = 0
    parity = len(digits) % 2
    for i, d in enumerate(digits):
        if i % 2 == parity:
            d *= 2
            if d > 9:
                d -= 9
        total += d
    return total % 10 == 0


VALIDATORS = {"luhn": _luhn}


PATTERNS: list[Pattern] = [
    Pattern(
        type="ssn",
        label="US Social Security Number",
        regex=re.compile(r"\b(?!000|666|9\d{2})\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b"),
        base_risk=50,
    ),
    Pattern(
        type="credit_card",
        label="Credit card number",
        regex=re.compile(r"\b(?:\d[ -]?){13,19}\b"),
        base_risk=45,
        validator="luhn",
    ),
    Pattern(
        type="email",
        label="Email address",
        regex=re.compile(r"\b[\w._%+-]+@[\w.-]+\.[A-Za-z]{2,}\b"),
        base_risk=10,
    ),
    Pattern(
        type="phone",
        label="Phone number",
        regex=re.compile(r"\b(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b"),
        base_risk=12,
    ),
    Pattern(
        type="aws_access_key",
        label="AWS access key id",
        regex=re.compile(r"\bAKIA[0-9A-Z]{16}\b"),
        base_risk=60,
    ),
    Pattern(
        type="aws_secret_key",
        label="AWS secret key",
        regex=re.compile(r"(?i)aws[_-]?secret[_-]?access[_-]?key.{0,5}['\"]([A-Za-z0-9/+=]{40})['\"]"),
        base_risk=70,
    ),
    Pattern(
        type="github_token",
        label="GitHub personal access token",
        regex=re.compile(r"\bghp_[A-Za-z0-9]{36}\b"),
        base_risk=55,
    ),
    Pattern(
        type="github_oauth",
        label="GitHub OAuth token",
        regex=re.compile(r"\bgho_[A-Za-z0-9]{36}\b"),
        base_risk=55,
    ),
    Pattern(
        type="slack_token",
        label="Slack token",
        regex=re.compile(r"\bxox[baprs]-[A-Za-z0-9-]{10,48}\b"),
        base_risk=50,
    ),
    Pattern(
        type="generic_api_key",
        label="Generic API key (high entropy)",
        regex=re.compile(r"(?i)\b(?:api[_-]?key|secret|token)\s*[:=]\s*['\"]([A-Za-z0-9_\-]{24,})['\"]"),
        base_risk=40,
    ),
    Pattern(
        type="private_key",
        label="Private key (PEM)",
        regex=re.compile(r"-----BEGIN (?:RSA |EC |DSA |OPENSSH |ENCRYPTED )?PRIVATE KEY-----"),
        base_risk=70,
    ),
    Pattern(
        type="jwt",
        label="JWT token",
        regex=re.compile(r"\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b"),
        base_risk=30,
    ),
    Pattern(
        type="db_connection",
        label="Database connection string",
        regex=re.compile(
            r"\b(?:postgres|mysql|mongodb|redis|mariadb)(?:\+[a-z]+)?://[^\s'\"]+",
            re.IGNORECASE,
        ),
        base_risk=55,
    ),
    Pattern(
        type="ip_address",
        label="IP address",
        regex=re.compile(r"\b(?:\d{1,3}\.){3}\d{1,3}\b"),
        base_risk=8,
    ),
    Pattern(
        type="iban",
        label="IBAN bank account",
        regex=re.compile(r"\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b"),
        base_risk=40,
    ),
    Pattern(
        type="passport",
        label="Passport number",
        regex=re.compile(r"\bpassport[\s:#]*([A-Z0-9]{6,9})\b", re.IGNORECASE),
        base_risk=45,
    ),
    Pattern(
        type="medical_record",
        label="Medical record number",
        regex=re.compile(r"\b(?:MRN|patient\s*id)[\s:#]*[A-Z0-9-]{4,12}\b", re.IGNORECASE),
        base_risk=55,
    ),
    Pattern(
        type="internal_url",
        label="Internal URL",
        regex=re.compile(
            r"https?://[a-zA-Z0-9-]+\.(?:internal|local|corp|intranet)(?:\.[a-zA-Z]{2,})?/\S*"
        ),
        base_risk=21,
    ),
]


PATTERNS_BY_TYPE: dict[str, Pattern] = {p.type: p for p in PATTERNS}

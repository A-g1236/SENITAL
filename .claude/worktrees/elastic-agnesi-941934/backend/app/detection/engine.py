"""DetectionEngine — the core PII / secret detector.

Usage:
    engine = DetectionEngine()
    result = engine.scan("text content here", destination="chat.openai.com")
    if result.should_block(threshold=60):
        ...

Performance: regex precompiled. ~5-15ms on 100 KB content (single core).
"""
from __future__ import annotations

import time
from dataclasses import dataclass, field, asdict
from typing import Any

from .patterns import PATTERNS, VALIDATORS


@dataclass
class Finding:
    type: str
    label: str
    count: int
    risk_contribution: int
    example: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "type": self.type,
            "label": self.label,
            "count": self.count,
            "riskContribution": self.risk_contribution,
            "example": self.example,
        }


@dataclass
class ScanResult:
    risk_score: int
    findings: list[Finding] = field(default_factory=list)
    duration_ms: float = 0.0

    def should_block(self, threshold: int) -> bool:
        return self.risk_score >= threshold

    def to_dict(self) -> dict[str, Any]:
        return {
            "riskScore": self.risk_score,
            "findings": [f.to_dict() for f in self.findings],
            "durationMs": round(self.duration_ms, 2),
        }


# Risk-bucket multipliers when the destination is a known public AI provider.
PUBLIC_AI_DOMAINS = {
    "chat.openai.com",
    "openai.com",
    "claude.ai",
    "anthropic.com",
    "gemini.google.com",
    "bard.google.com",
    "perplexity.ai",
    "you.com",
    "huggingface.co",
    "poe.com",
    "character.ai",
    "copilot.microsoft.com",
}


class DetectionEngine:
    """Scan content and emit a risk-scored result.

    The engine is stateless and thread-safe. Construct once and reuse.
    """

    def __init__(self, patterns=PATTERNS):
        self.patterns = patterns

    @staticmethod
    def _mask(value: str) -> str:
        """Return a redacted preview for the audit log: keep last 4 chars."""
        v = value.strip()
        if len(v) <= 4:
            return "•" * len(v)
        return "•" * (len(v) - 4) + v[-4:]

    def scan(self, content: str, destination: str = "") -> ScanResult:
        start = time.perf_counter()
        findings: list[Finding] = []
        if not content:
            return ScanResult(risk_score=0, findings=[], duration_ms=0.0)

        for pattern in self.patterns:
            matches = pattern.regex.findall(content)
            if not matches:
                continue

            # findall returns groups when present; flatten to strings
            flat = []
            for m in matches:
                if isinstance(m, tuple):
                    flat.append(next((s for s in m if s), ""))
                else:
                    flat.append(m)

            if pattern.validator:
                validator = VALIDATORS.get(pattern.validator)
                if validator:
                    flat = [m for m in flat if validator(m)]
                    if not flat:
                        continue

            count = len(flat)
            # Volume scaling: each additional hit adds 5pts up to a cap of 100
            risk_contribution = min(pattern.base_risk + (count - 1) * 5, 100)

            findings.append(
                Finding(
                    type=pattern.type,
                    label=pattern.label,
                    count=count,
                    risk_contribution=risk_contribution,
                    example=self._mask(flat[0]) if flat else None,
                )
            )

        # Aggregate risk: highest single contributor + 30% of the rest, capped 100.
        if findings:
            sorted_contribs = sorted((f.risk_contribution for f in findings), reverse=True)
            primary = sorted_contribs[0]
            secondary = sum(sorted_contribs[1:]) * 0.30
            base = primary + secondary
        else:
            base = 0

        # Public-AI destination bumps the score by 15%.
        dest_lc = (destination or "").lower()
        if any(d in dest_lc for d in PUBLIC_AI_DOMAINS):
            base *= 1.15

        risk_score = int(min(round(base), 100))
        duration_ms = (time.perf_counter() - start) * 1000

        return ScanResult(risk_score=risk_score, findings=findings, duration_ms=duration_ms)

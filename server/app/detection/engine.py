import re
from typing import Any, Dict, List, Optional

PATTERNS = [
    {"id": "credit_card", "type": "credit_card", "name": "Credit Card Number", "label": "Credit Card", "category": "Financial", "regex": r"\b(?:4[0-9]{12}(?:[0-9]{3})?|5[1-5][0-9]{14}|3[47][0-9]{13})\b", "risk": 85, "risk_contribution": 85},
    {"id": "ssn", "type": "ssn", "name": "Social Security Number", "label": "SSN", "category": "PII", "regex": r"\b\d{3}-\d{2}-\d{4}\b", "risk": 90, "risk_contribution": 90},
    {"id": "aws_key", "type": "aws_access_key", "name": "AWS Access Key ID", "label": "AWS Access Key", "category": "Credentials", "regex": r"\bAKIA[0-9A-Z]{16}\b", "risk": 95, "risk_contribution": 95},
    {"id": "aws_secret", "type": "aws_secret_key", "name": "AWS Secret Access Key", "label": "AWS Secret Key", "category": "Credentials", "regex": r"\b(?=[A-Za-z0-9/+]{40}\b)(?=.*[A-Z])(?=.*[a-z])(?=.*[0-9])[A-Za-z0-9/+]{40}\b", "risk": 90, "risk_contribution": 90},
    {"id": "jwt_token", "type": "jwt_token", "name": "JSON Web Token", "label": "JWT Token", "category": "Credentials", "regex": r"\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.?[A-Za-z0-9_.+/=-]*\b", "risk": 80, "risk_contribution": 80},
    {"id": "github_pat", "type": "github_token", "name": "GitHub Personal Access Token", "label": "GitHub Token", "category": "Credentials", "regex": r"\bgh[pousr]_[a-zA-Z0-9]{36,}\b", "risk": 90, "risk_contribution": 90},
    {"id": "slack_token", "type": "slack_token", "name": "Slack API Token", "label": "Slack Token", "category": "Credentials", "regex": r"xox[baprs]-[0-9a-zA-Z-]{10,48}", "risk": 85, "risk_contribution": 85},
    {"id": "private_key", "type": "private_key", "name": "RSA/PEM Private Key", "label": "Private Key", "category": "Secrets", "regex": r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----", "risk": 100, "risk_contribution": 100},
    {"id": "generic_api_key", "type": "api_key", "name": "Generic API Key", "label": "Generic API Key", "category": "Credentials", "regex": r"(?i)(api[_-]?key|secret[_-]?key)\s*[:=]\s*['\"]?[a-zA-Z0-9_-]{20,}['\"]?", "risk": 75, "risk_contribution": 75},
    {"id": "email", "type": "email", "name": "Email Address", "label": "Email", "category": "PII", "regex": r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b", "risk": 30, "risk_contribution": 30},
    {"id": "phone_us", "type": "phone", "name": "Phone Number", "label": "Phone Number", "category": "PII", "regex": r"\b(?:\+?1[-.]?)?\(?([0-9]{3})\)?[-.]?([0-9]{3})[-.]?([0-9]{4})\b", "risk": 35, "risk_contribution": 35},
    {"id": "ip_address", "type": "ip_address", "name": "IPv4 Address", "label": "IP Address", "category": "Infrastructure", "regex": r"\b(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\b", "risk": 20, "risk_contribution": 20},
    {"id": "iban", "type": "iban", "name": "IBAN Bank Account", "label": "IBAN", "category": "Financial", "regex": r"\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b", "risk": 80, "risk_contribution": 80},
    {"id": "bearer_token", "type": "bearer_token", "name": "Bearer Auth Header", "label": "Bearer Token", "category": "Credentials", "regex": r"(?i)Bearer\s+[a-zA-Z0-9\-\._~\+\/]{16,}=*", "risk": 75, "risk_contribution": 75},
    {"id": "stripe_key", "type": "stripe_key", "name": "Stripe API Key", "label": "Stripe Key", "category": "Financial", "regex": r"\b[rs]k_live_[0-9a-zA-Z]{24,}\b", "risk": 90, "risk_contribution": 90},
    {"id": "openai_key", "type": "openai_key", "name": "OpenAI / Anthropic API Key", "label": "OpenAI Key", "category": "Credentials", "regex": r"\bsk-(?:proj-|ant-)?[a-zA-Z0-9_-]{20,}\b", "risk": 95, "risk_contribution": 95},
    {"id": "password_in_url", "type": "password_in_url", "name": "Password in URL", "label": "Password in URL", "category": "Credentials", "regex": r"https?://[^:\s]+:[^@\s]+@[^/\s]+", "risk": 85, "risk_contribution": 85},
    {"id": "db_connection_str", "type": "db_connection_str", "name": "Database Connection String", "label": "DB Connection String", "category": "Credentials", "regex": r"(postgres|postgresql|mysql|mongodb(?:\+srv)?|redis)://[^:\s]+:[^@\s]+@", "risk": 95, "risk_contribution": 95},
]

PUBLIC_AI_DOMAINS = [
    "openai.com",
    "chatgpt.com",
    "anthropic.com",
    "claude.ai",
    "gemini.google.com",
    "generativelanguage.googleapis.com",
    "bard.google.com",
    "perplexity.ai",
    "deepseek.com",
    "grok.com",
    "x.ai",
    "copilot.microsoft.com",
    "poe.com",
    "character.ai",
    "mistral.ai",
    "huggingface.co",
    "cohere.com",
    "you.com",
    "phind.com",
    "bolt.new",
    "v0.dev",
    "lovable.dev",
]


def luhn_check(card_num: str) -> bool:
    digits = [int(c) for c in card_num if c.isdigit()]
    if not digits:
        return False
    checksum = 0
    reverse_digits = digits[::-1]
    for i, digit in enumerate(reverse_digits):
        if i % 2 == 1:
            doubled = digit * 2
            checksum += doubled - 9 if doubled > 9 else doubled
        else:
            checksum += digit
    return checksum % 10 == 0


def mask_value(val: str) -> str:
    if len(val) <= 8:
        return "***"
    return val[:4] + "..." + val[-4:]


def scan_text(
    text: str,
    destination: str = "",
    custom_policies: Optional[List[Dict[str, Any]]] = None,
    extra_ai_domains: Optional[List[str]] = None,
) -> Dict[str, Any]:
    findings: List[Dict[str, Any]] = []
    highest_risk = 0
    secondary_risks: List[int] = []

    for pat in PATTERNS:
        for match in re.finditer(pat["regex"], text):
            matched_str = match.group(0)
            if pat["id"] == "credit_card":
                clean_num = re.sub(r"\D", "", matched_str)
                if not luhn_check(clean_num):
                    continue

            risk = pat["risk"]
            findings.append({
                "patternId": pat["id"],
                "type": pat.get("type", pat["id"]),
                "label": pat["name"],
                "patternName": pat["name"],
                "category": pat["category"],
                "risk": risk,
                "riskContribution": risk,
                "count": 1,
                "snippet": mask_value(matched_str),
                "start": match.start(),
                "end": match.end(),
            })

            if risk > highest_risk:
                if highest_risk > 0:
                    secondary_risks.append(highest_risk)
                highest_risk = risk
            else:
                secondary_risks.append(risk)

    # Custom organization DLP patterns
    for cp in custom_policies or []:
        if not cp.get("enabled", True):
            continue
        phrase = str(cp.get("pattern", "")).strip()
        if not phrase:
            continue
        label = str(cp.get("label", "CUSTOM_DLP")).strip() or "CUSTOM_DLP"
        for match in re.finditer(re.escape(phrase), text, flags=re.IGNORECASE):
            risk = 80
            findings.append({
                "patternId": f"custom_{cp.get('id', 'rule')}",
                "type": label.lower(),
                "label": f"Custom Policy: {label}",
                "patternName": label,
                "category": label,
                "risk": risk,
                "riskContribution": risk,
                "count": 1,
                "snippet": mask_value(match.group(0)),
                "start": match.start(),
                "end": match.end(),
            })
            if risk > highest_risk:
                if highest_risk > 0:
                    secondary_risks.append(highest_risk)
                highest_risk = risk
            else:
                secondary_risks.append(risk)

    all_ai_domains = set(PUBLIC_AI_DOMAINS)
    for d in extra_ai_domains or []:
        if d:
            all_ai_domains.add(d.lower().strip())

    dest_lower = (destination or "").lower()
    is_shadow_ai = any(domain in dest_lower for domain in all_ai_domains)
    domain_multiplier = 1.15 if is_shadow_ai else 1.0

    # Pure Shadow AI access without payload secrets still carries policy risk
    if is_shadow_ai and highest_risk == 0:
        highest_risk = 65
        findings.append({
            "patternId": "shadow_ai_destination",
            "type": "shadow_ai",
            "label": "Shadow AI Destination",
            "patternName": "Shadow AI Destination",
            "category": "ShadowAI",
            "risk": 65,
            "riskContribution": 65,
            "count": 1,
            "snippet": destination[:64],
            "start": 0,
            "end": 0,
        })

    base_score = highest_risk + (sum(secondary_risks) * 0.3)
    final_score = min(100, int(round(base_score * domain_multiplier)))

    severity = "low"
    if final_score >= 80:
        severity = "critical"
    elif final_score >= 60:
        severity = "high"
    elif final_score >= 40:
        severity = "medium"

    return {
        "findings": findings,
        "riskScore": final_score,
        "severity": severity,
        "matchCount": len(findings),
        "shadowAiDetected": is_shadow_ai,
    }


def redact_text(text: str, findings: List[Dict[str, Any]]) -> str:
    redacted = text
    spans = [f for f in findings if isinstance(f.get("start"), int) and isinstance(f.get("end"), int) and f["end"] > f["start"]]
    for match in sorted(spans, key=lambda x: x["start"], reverse=True):
        start, end = match["start"], match["end"]
        cat = str(match.get("category", "SECRET")).upper().replace(" ", "_")
        redacted = redacted[:start] + f"[REDACTED_{cat}]" + redacted[end:]
    return redacted

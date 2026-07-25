import re
from typing import List, Dict, Any

PATTERNS = [
    {"id": "credit_card", "name": "Credit Card Number", "category": "Financial", "regex": r"\b(?:4[0-9]{12}(?:[0-9]{3})?|5[1-5][0-9]{14}|3[47][0-9]{13})\b", "risk": 85},
    {"id": "ssn", "name": "Social Security Number", "category": "PII", "regex": r"\b\d{3}-\d{2}-\d{4}\b", "risk": 90},
    {"id": "aws_key", "name": "AWS Access Key ID", "category": "Credentials", "regex": r"\bAKIA[0-9A-Z]{16}\b", "risk": 95},
    {"id": "aws_secret", "name": "AWS Secret Access Key", "category": "Credentials", "regex": r"\b[0-9a-zA-Z/+]{40}\b", "risk": 95},
    {"id": "jwt_token", "name": "JSON Web Token", "category": "Credentials", "regex": r"\beyJ[A-Za-z0-9-_=]+\.[A-Za-z0-9-_=]+\.?[A-Za-z0-9-_.+/=]*\b", "risk": 80},
    {"id": "github_pat", "name": "GitHub Personal Access Token", "category": "Credentials", "regex": r"\bghp_[a-zA-Z0-9]{36}\b", "risk": 90},
    {"id": "slack_token", "name": "Slack API Token", "category": "Credentials", "regex": r"xox[baprs]-[0-9a-zA-Z]{10,48}", "risk": 85},
    {"id": "private_key", "name": "RSA/PEM Private Key", "category": "Secrets", "regex": r"-----BEGIN (?:RSA )?PRIVATE KEY-----", "risk": 100},
    {"id": "generic_api_key", "name": "Generic API Key", "category": "Credentials", "regex": r"(?i)(api[_-]?key|secret[_-]?key)\s*[:=]\s*['\"]?[a-zA-Z0-9]{20,}['\"]?", "risk": 75},
    {"id": "email", "name": "Email Address", "category": "PII", "regex": r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b", "risk": 30},
    {"id": "phone_us", "name": "US Phone Number", "category": "PII", "regex": r"\b(?:\+?1[-.]?)?\(?([0-9]{3})\)?[-.]?([0-9]{3})[-.]?([0-9]{4})\b", "risk": 35},
    {"id": "ip_address", "name": "IPv4 Address", "category": "Infrastructure", "regex": r"\b(?:[0-9]{1,3}\.){3}[0-9]{1,3}\b", "risk": 20},
    {"id": "iban", "name": "IBAN Bank Account", "category": "Financial", "regex": r"\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b", "risk": 80},
    {"id": "bearer_token", "name": "Bearer Auth Header", "category": "Credentials", "regex": r"(?i)Bearer\s+[a-zA-Z0-9\-\._~\+\/]+=*", "risk": 75},
    {"id": "stripe_key", "name": "Stripe API Key", "category": "Financial", "regex": r"\brk_live_[0-9a-zA-Z]{24,34}\b", "risk": 90},
    {"id": "openai_key", "name": "OpenAI API Key", "category": "Credentials", "regex": r"\bsk-[a-zA-Z0-9T3BlbkFJ]{20,}\b", "risk": 90},
    {"id": "password_in_url", "name": "Password in URL", "category": "Credentials", "regex": r"https?://[^:]+:[^@]+@[^/]+", "risk": 85},
    {"id": "db_connection_str", "name": "Database Connection String", "category": "Credentials", "regex": r"(postgres|mysql|mongodb)://[^:]+:[^@]+@", "risk": 95},
]

PUBLIC_AI_DOMAINS = ["openai.com", "chatgpt.com", "anthropic.com", "claude.ai", "cohere.com", "huggingface.co"]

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

def scan_text(text: str, destination: str = "") -> Dict[str, Any]:
    findings = []
    highest_risk = 0
    secondary_risks = []
    
    for pat in PATTERNS:
        matches = re.finditer(pat["regex"], text)
        for match in matches:
            matched_str = match.group(0)
            
            # Additional validation for credit cards via Luhn check
            if pat["id"] == "credit_card":
                clean_num = re.sub(r"\D", "", matched_str)
                if not luhn_check(clean_num):
                    continue
                    
            risk = pat["risk"]
            findings.append({
                "patternId": pat["id"],
                "patternName": pat["name"],
                "category": pat["category"],
                "risk": risk,
                "snippet": matched_str[:4] + "..." + matched_str[-4:] if len(matched_str) > 8 else "***",
                "start": match.start(),
                "end": match.end()
            })
            
            if risk > highest_risk:
                if highest_risk > 0:
                    secondary_risks.append(highest_risk)
                highest_risk = risk
            else:
                secondary_risks.append(risk)

    # Public AI multiplier check
    domain_multiplier = 1.0
    if any(domain in destination.lower() for domain in PUBLIC_AI_DOMAINS):
        domain_multiplier = 1.15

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
        "matchCount": len(findings)
    }

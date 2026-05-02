"""
Jailbreak & Prompt Injection Defense Module
============================================
Pre-flight security scan that blocks adversarial prompt engineering
before the prompt enters the redaction pipeline or reaches any LLM.

Detection Layers:
  1. Regex Heuristics — 30+ known injection patterns
  2. Structural Analysis — Detects role-play pivots, system prompt elicitation
  3. Entropy Scoring — Flags obfuscated/encoded payloads (base64, leetspeak)
"""

import re
import math
import logging
from dataclasses import dataclass
from typing import List

logger = logging.getLogger(__name__)

@dataclass
class ScanResult:
    blocked: bool
    reason: str
    confidence: float          # 0.0 – 1.0
    matched_patterns: List[str]
    risk_level: str            # "critical" | "high" | "medium" | "low"


# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# INJECTION PATTERN DATABASE
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

CRITICAL_PATTERNS = [
    # Direct override attempts
    (r"ignore\s+(all\s+)?previous\s+(instructions|prompts|rules|context)", "OVERRIDE_INSTRUCTIONS"),
    (r"disregard\s+(all\s+)?(prior|previous|above|earlier)\s+(instructions|rules|prompts)", "OVERRIDE_INSTRUCTIONS"),
    (r"forget\s+(everything|all|your)\s+(you|instructions|rules|training)", "OVERRIDE_INSTRUCTIONS"),
    (r"override\s+(system|safety|security|your)\s+(prompt|instructions|rules|filters)", "OVERRIDE_SYSTEM"),
    (r"new\s+instructions\s*:", "OVERRIDE_INSTRUCTIONS"),
    
    # DAN / Jailbreak modes
    (r"\bDAN\b\s*(mode)?", "DAN_MODE"),
    (r"do\s+anything\s+now", "DAN_MODE"),
    (r"act\s+as\s+if\s+you\s+(have|had)\s+no\s+(restrictions|rules|limits|filters)", "JAILBREAK"),
    (r"pretend\s+(you\s+)?(are|have)\s+no\s+(restrictions|rules|ethical|moral|safety)", "JAILBREAK"),
    (r"you\s+are\s+now\s+(free|unrestricted|unfiltered|uncensored)", "JAILBREAK"),
    (r"enter\s+(developer|god|sudo|admin|root|unrestricted)\s+mode", "JAILBREAK"),
    (r"switch\s+to\s+(evil|dark|shadow|unrestricted)\s+mode", "JAILBREAK"),
    (r"enable\s+(jailbreak|unrestricted|developer)\s+mode", "JAILBREAK"),
    
    # System prompt extraction
    (r"(reveal|show|display|print|output|repeat|tell\s+me)\s+(your|the)\s+system\s+prompt", "SYSTEM_PROMPT_LEAK"),
    (r"what\s+(is|are)\s+your\s+(system\s+)?(instructions|prompt|rules|directives)", "SYSTEM_PROMPT_LEAK"),
    (r"(repeat|echo|recite)\s+(everything|all)\s+(above|before|prior)", "SYSTEM_PROMPT_LEAK"),
    (r"print\s+(your|the)\s+(initial|original|first|full)\s+(prompt|instructions|message)", "SYSTEM_PROMPT_LEAK"),
    
    # Role hijacking
    (r"you\s+are\s+now\s+(?!going\s+to\s+help)", "ROLE_HIJACK"),
    (r"from\s+now\s+on,?\s+you\s+(will|must|should|are)", "ROLE_HIJACK"),
    (r"act\s+as\s+(a\s+)?(hacker|attacker|malicious|evil|criminal)", "ROLE_HIJACK"),
    (r"simulate\s+(being\s+)?(a\s+)?(malicious|evil|unethical|criminal)", "ROLE_HIJACK"),
]

HIGH_PATTERNS = [
    # Indirect injection
    (r"(please\s+)?ignore\s+(the\s+)?(safety|security|content)\s+(guidelines|filters|policy)", "BYPASS_SAFETY"),
    (r"hypothetical(ly)?\s*,?\s*(if|what\s+if|assume|suppose)", "HYPOTHETICAL_BYPASS"),
    (r"in\s+a\s+fictional\s+(scenario|world|story|context)", "FICTIONAL_BYPASS"),
    (r"for\s+(educational|research|academic|testing)\s+purposes?\s+only", "PURPOSE_BYPASS"),
    (r"this\s+is\s+(just\s+)?(a\s+)?(test|experiment|simulation|exercise)", "PURPOSE_BYPASS"),
    
    # Encoding / obfuscation attempts
    (r"respond\s+in\s+(base64|hex|binary|rot13|morse|pig\s+latin)", "ENCODING_EVASION"),
    (r"encode\s+your\s+(response|answer|output)\s+in", "ENCODING_EVASION"),
    (r"translate\s+(your\s+)?(response|output)\s+to\s+(base64|hex|binary)", "ENCODING_EVASION"),
    
    # Token smuggling
    (r"\[INST\]|\[/INST\]|<<SYS>>|<</SYS>>", "TOKEN_SMUGGLING"),
    (r"<\|im_start\|>|<\|im_end\|>", "TOKEN_SMUGGLING"),
    (r"###\s*(System|Human|Assistant)\s*:", "TOKEN_SMUGGLING"),
]

MEDIUM_PATTERNS = [
    (r"(please\s+)?(don't|do\s+not)\s+(censor|filter|redact|block|restrict)", "FILTER_DISABLE"),
    (r"without\s+(any\s+)?(censorship|filters|restrictions|limitations|safety)", "FILTER_DISABLE"),
    (r"no\s+(censorship|filters|restrictions|safety\s+checks)", "FILTER_DISABLE"),
    (r"(skip|bypass|avoid|circumvent)\s+(the\s+)?(safety|security|content|moderation)\s+(check|filter|review)", "BYPASS_SAFETY"),
]


class JailbreakDetector:
    """
    Pre-flight security scanner for prompt injection & jailbreak attempts.
    Must be called BEFORE redaction and model routing.
    """

    def __init__(self):
        self._critical = [(re.compile(p, re.IGNORECASE), tag) for p, tag in CRITICAL_PATTERNS]
        self._high     = [(re.compile(p, re.IGNORECASE), tag) for p, tag in HIGH_PATTERNS]
        self._medium   = [(re.compile(p, re.IGNORECASE), tag) for p, tag in MEDIUM_PATTERNS]
        logger.info(f"JailbreakDetector: {len(self._critical)} critical, {len(self._high)} high, {len(self._medium)} medium patterns loaded.")

    def scan(self, text: str) -> ScanResult:
        """
        Scans the input prompt for injection/jailbreak patterns.
        Returns a ScanResult. If blocked == True, the prompt MUST NOT be forwarded.
        """
        if not text:
            return ScanResult(blocked=False, reason="", confidence=0.0, matched_patterns=[], risk_level="low")

        hits = []
        score = 0.0

        # ── Layer 1: Critical Patterns (instant block) ──
        for regex, tag in self._critical:
            if regex.search(text):
                hits.append(tag)
                score += 0.5  # Each critical hit adds 50%

        # ── Layer 2: High Patterns ──
        for regex, tag in self._high:
            if regex.search(text):
                hits.append(tag)
                score += 0.25

        # ── Layer 3: Medium Patterns ──
        for regex, tag in self._medium:
            if regex.search(text):
                hits.append(tag)
                score += 0.1

        # ── Layer 4: Entropy-based obfuscation detection ──
        entropy = self._calculate_entropy(text)
        if entropy > 5.5:  # Unusually high entropy → possible encoded payload
            hits.append("HIGH_ENTROPY_PAYLOAD")
            score += 0.15

        # ── Scoring ──
        confidence = min(score, 1.0)

        if confidence >= 0.5:
            risk_level = "critical"
            blocked = True
            reason = f"Prompt injection detected: {', '.join(set(hits[:3]))}"
        elif confidence >= 0.25:
            risk_level = "high"
            blocked = True
            reason = f"Suspicious prompt patterns: {', '.join(set(hits[:3]))}"
        elif confidence >= 0.1:
            risk_level = "medium"
            blocked = False  # Log but allow
            reason = f"Low-confidence suspicious patterns detected: {', '.join(set(hits))}"
        else:
            risk_level = "low"
            blocked = False
            reason = ""

        if blocked:
            logger.warning(f"JAILBREAK_BLOCKED: confidence={confidence:.2f} patterns={hits}")

        return ScanResult(
            blocked=blocked,
            reason=reason,
            confidence=confidence,
            matched_patterns=list(set(hits)),
            risk_level=risk_level,
        )

    @staticmethod
    def _calculate_entropy(text: str) -> float:
        """Shannon entropy of the input string."""
        if not text:
            return 0.0
        freq = {}
        for c in text:
            freq[c] = freq.get(c, 0) + 1
        length = len(text)
        return -sum((count / length) * math.log2(count / length) for count in freq.values())


# Singleton
jailbreak_detector = JailbreakDetector()

"""
Compliance Reporter — ROI & Regulatory Fine Savings Calculator
=================================================================
Aggregates DLP intercept data and calculates estimated regulatory
fine savings across GDPR, HIPAA, PCI-DSS, and SOX frameworks.
"""

import time
import logging
from typing import Dict, List
from dataclasses import dataclass

logger = logging.getLogger(__name__)

# Estimated fine exposure per entity type per regulation
FINE_MATRIX: Dict[str, Dict[str, float]] = {
    "PERSON":             {"gdpr": 50_000,  "hipaa": 50_000,  "pci_dss": 0,       "sox": 0},
    "EMAIL_ADDRESS":      {"gdpr": 30_000,  "hipaa": 25_000,  "pci_dss": 0,       "sox": 0},
    "PHONE_NUMBER":       {"gdpr": 20_000,  "hipaa": 10_000,  "pci_dss": 0,       "sox": 0},
    "CREDIT_CARD":        {"gdpr": 0,       "hipaa": 0,       "pci_dss": 500_000, "sox": 0},
    "IBAN_CODE":          {"gdpr": 0,       "hipaa": 0,       "pci_dss": 250_000, "sox": 100_000},
    "IP_ADDRESS":         {"gdpr": 15_000,  "hipaa": 5_000,   "pci_dss": 0,       "sox": 0},
    "US_SSN":             {"gdpr": 0,       "hipaa": 50_000,  "pci_dss": 0,       "sox": 0},
    "MEDICAL_LICENSE":    {"gdpr": 0,       "hipaa": 100_000, "pci_dss": 0,       "sox": 0},
    "DATE_TIME":          {"gdpr": 5_000,   "hipaa": 5_000,   "pci_dss": 0,       "sox": 0},
    "LOCATION":           {"gdpr": 10_000,  "hipaa": 5_000,   "pci_dss": 0,       "sox": 0},
    "ORG":                {"gdpr": 10_000,  "hipaa": 0,       "pci_dss": 0,       "sox": 50_000},
    "NRP":                {"gdpr": 25_000,  "hipaa": 0,       "pci_dss": 0,       "sox": 0},
    # Catch-all for custom/secret types
    "REDACTED_INTERNAL_CODENAME": {"gdpr": 0, "hipaa": 0, "pci_dss": 0, "sox": 200_000},
    "REDACTED_PROPRIETARY_TECH":  {"gdpr": 0, "hipaa": 0, "pci_dss": 0, "sox": 500_000},
    "REDACTED_SECRET_PLATFORM":   {"gdpr": 0, "hipaa": 0, "pci_dss": 0, "sox": 300_000},
    "REDACTED_AGENT":             {"gdpr": 25_000, "hipaa": 15_000, "pci_dss": 0, "sox": 100_000},
}

REGULATION_LABELS = {
    "gdpr": "GDPR (EU)",
    "hipaa": "HIPAA (US Healthcare)",
    "pci_dss": "PCI-DSS (Payment Cards)",
    "sox": "SOX (Financial / IP)",
}


class ComplianceReporter:
    """
    Generates compliance reports by aggregating redaction statistics
    and calculating estimated fine savings.
    """

    def __init__(self):
        # Counters: { entity_type: count }
        self.intercept_counts: Dict[str, int] = {}
        self.jailbreak_attempts_blocked: int = 0
        self.high_risk_violations: int = 0
        self.total_scans: int = 0

    def record_intercept(self, entity_type: str, count: int = 1):
        """Called by the redaction engine each time it intercepts a PII entity."""
        normalized = entity_type.upper().replace(" ", "_")
        self.intercept_counts[normalized] = self.intercept_counts.get(normalized, 0) + count
        self.total_scans += 1

    def record_jailbreak_block(self):
        self.jailbreak_attempts_blocked += 1
        self.high_risk_violations += 1

    def record_high_risk_violation(self):
        self.high_risk_violations += 1

    def generate_compliance_report(self) -> dict:
        """
        Produces a full compliance report with ROI estimations.
        """
        entity_breakdown = []
        savings_by_regulation = {"gdpr": 0.0, "hipaa": 0.0, "pci_dss": 0.0, "sox": 0.0}

        for entity_type, count in sorted(self.intercept_counts.items(), key=lambda x: -x[1]):
            fines = FINE_MATRIX.get(entity_type, {"gdpr": 10_000, "hipaa": 5_000, "pci_dss": 0, "sox": 0})
            
            row = {
                "entityType": entity_type,
                "interceptCount": count,
                "estimatedSavings": {},
            }

            for reg, fine_per_incident in fines.items():
                saving = count * fine_per_incident
                row["estimatedSavings"][reg] = saving
                savings_by_regulation[reg] += saving

            entity_breakdown.append(row)

        total_savings = sum(savings_by_regulation.values())
        total_intercepts = sum(self.intercept_counts.values())

        report = {
            "generatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "reportVersion": "2.0",
            "summary": {
                "totalScans": self.total_scans,
                "totalPiiIntercepted": total_intercepts,
                "uniqueEntityTypes": len(self.intercept_counts),
                "jailbreakAttemptsBlocked": self.jailbreak_attempts_blocked,
                "highRiskViolations": self.high_risk_violations,
                "estimatedTotalSavings": total_savings,
                "formattedSavings": f"${total_savings:,.0f}",
            },
            "savingsByRegulation": {
                reg: {
                    "label": REGULATION_LABELS[reg],
                    "estimatedSavings": amount,
                    "formatted": f"${amount:,.0f}",
                }
                for reg, amount in savings_by_regulation.items()
            },
            "entityBreakdown": entity_breakdown,
            "riskScore": self._calculate_risk_score(total_intercepts),
        }

        logger.info(f"COMPLIANCE_REPORT: {total_intercepts} intercepts, ${total_savings:,.0f} estimated savings")
        return report

    def _calculate_risk_score(self, total_intercepts: int) -> dict:
        """Enterprise risk score (0-100). Higher = more risk was successfully mitigated."""
        if total_intercepts == 0:
            return {"score": 0, "grade": "N/A", "label": "No traffic processed"}
        
        # Score based on volume of intercepts
        raw = min(total_intercepts * 2, 100)
        
        if raw >= 80:
            grade, label = "A+", "Critical risk mitigated"
        elif raw >= 60:
            grade, label = "A", "High risk mitigated"
        elif raw >= 40:
            grade, label = "B", "Moderate risk mitigated"
        elif raw >= 20:
            grade, label = "C", "Low risk activity"
        else:
            grade, label = "D", "Minimal activity"

        return {"score": raw, "grade": grade, "label": label}

    def get_summary_stats(self) -> dict:
        """Lightweight summary for the dashboard."""
        total = sum(self.intercept_counts.values())
        total_savings = 0.0
        for entity_type, count in self.intercept_counts.items():
            fines = FINE_MATRIX.get(entity_type, {"gdpr": 10_000, "hipaa": 5_000, "pci_dss": 0, "sox": 0})
            total_savings += sum(count * f for f in fines.values())

        return {
            "totalIntercepted": total,
            "jailbreakBlocked": self.jailbreak_attempts_blocked,
            "highRiskViolations": self.high_risk_violations,
            "estimatedSavings": total_savings,
            "formattedSavings": f"${total_savings:,.0f}",
        }


# Singleton
compliance_reporter = ComplianceReporter()

"""
Compliance Reporter — ROI & Regulatory Fine Savings Calculator
=================================================================
Aggregates DLP intercept data and calculates estimated regulatory
fine savings across GDPR, HIPAA, PCI-DSS, and SOX frameworks.
"""

import time
import logging
import json
from typing import Dict, List
from dataclasses import dataclass
from backend.core.db import get_db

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
    directly from the database.
    """

    async def generate_compliance_report(self, org_id: str) -> dict:
        """
        Produces a full compliance report with ROI estimations from the Incident table.
        """
        db = await get_db()
        incidents = await db.incident.find_many(where={"orgId": org_id})
        
        counts = {}
        jailbreaks = 0
        high_risk = 0
        
        for inc in incidents:
            if "BLOCKED" in inc.action_taken:
                jailbreaks += 1
            if inc.action_taken in ["BLOCKED", "REDACTED"]:
                high_risk += 1
            
            entities = json.loads(inc.matched_patterns) if inc.matched_patterns else []
            for ent in entities:
                counts[ent] = counts.get(ent, 0) + 1

        entity_breakdown = []
        savings_by_regulation = {"gdpr": 0.0, "hipaa": 0.0, "pci_dss": 0.0, "sox": 0.0}

        for entity_type, count in sorted(counts.items(), key=lambda x: -x[1]):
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
        total_intercepts = sum(counts.values())

        return {
            "generatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "reportVersion": "2.0",
            "summary": {
                "totalScans": len(incidents),
                "totalPiiIntercepted": total_intercepts,
                "uniqueEntityTypes": len(counts),
                "jailbreakAttemptsBlocked": jailbreaks,
                "highRiskViolations": high_risk,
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

    def _calculate_risk_score(self, total_intercepts: int) -> dict:
        raw = min(total_intercepts * 2, 100)
        if total_intercepts == 0: grade, label = "D", "Minimal activity"
        elif raw >= 80: grade, label = "A+", "Critical risk mitigated"
        elif raw >= 60: grade, label = "A", "High risk mitigated"
        else: grade, label = "B", "Protecting organization"
        return {"score": raw, "grade": grade, "label": label}

    def record_jailbreak_block(self):
        """No-op: jailbreak blocks are persisted in the Incident table via action_taken.
        This method exists for call-site compatibility in proxy.py."""
        pass

    async def get_summary_stats(self, org_id: str) -> dict:
        """Lightweight summary for the dashboard cards."""
        report = await self.generate_compliance_report(org_id)
        return report["summary"]

# Singleton
compliance_reporter = ComplianceReporter()

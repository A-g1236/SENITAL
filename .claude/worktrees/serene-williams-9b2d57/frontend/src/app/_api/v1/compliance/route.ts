import { NextResponse } from "next/server";

// Compliance & ROI API — Aggregates redaction statistics
// For MVP, maintains in-memory counters. In production, query the backend.

const FINE_MATRIX: Record<string, Record<string, number>> = {
  PERSON:             { gdpr: 50000, hipaa: 50000, pci_dss: 0,      sox: 0 },
  EMAIL_ADDRESS:      { gdpr: 30000, hipaa: 25000, pci_dss: 0,      sox: 0 },
  PHONE_NUMBER:       { gdpr: 20000, hipaa: 10000, pci_dss: 0,      sox: 0 },
  CREDIT_CARD:        { gdpr: 0,     hipaa: 0,     pci_dss: 500000, sox: 0 },
  IP_ADDRESS:         { gdpr: 15000, hipaa: 5000,  pci_dss: 0,      sox: 0 },
  US_SSN:             { gdpr: 0,     hipaa: 50000, pci_dss: 0,      sox: 0 },
  ORG:                { gdpr: 10000, hipaa: 0,     pci_dss: 0,      sox: 50000 },
  PII_ENTITY:         { gdpr: 25000, hipaa: 15000, pci_dss: 0,      sox: 10000 },
  REDACTED_AGENT:     { gdpr: 25000, hipaa: 15000, pci_dss: 0,      sox: 100000 },
  TRADE_SECRET:       { gdpr: 0,     hipaa: 0,     pci_dss: 0,      sox: 500000 },
};

const REG_LABELS: Record<string, string> = {
  gdpr: "GDPR (EU)", hipaa: "HIPAA (US Healthcare)", pci_dss: "PCI-DSS (Payment Cards)", sox: "SOX (Financial / IP)",
};

// In-memory counters — in production these come from the Python backend
const intercepts: Record<string, number> = {};
let jailbreakBlocked = 0;
let highRiskViolations = 0;
let totalScans = 0;

export async function GET() {
  const entityBreakdown: any[] = [];
  const savingsByRegulation: Record<string, number> = { gdpr: 0, hipaa: 0, pci_dss: 0, sox: 0 };

  for (const [entityType, count] of Object.entries(intercepts).sort((a, b) => b[1] - a[1])) {
    const fines = FINE_MATRIX[entityType] || { gdpr: 10000, hipaa: 5000, pci_dss: 0, sox: 0 };
    const row: any = { entityType, interceptCount: count, estimatedSavings: {} };
    for (const [reg, fine] of Object.entries(fines)) {
      const saving = count * fine;
      row.estimatedSavings[reg] = saving;
      savingsByRegulation[reg] += saving;
    }
    entityBreakdown.push(row);
  }

  const totalSavings = Object.values(savingsByRegulation).reduce((s, v) => s + v, 0);
  const totalIntercepted = Object.values(intercepts).reduce((s, v) => s + v, 0);

  // Risk score
  const raw = Math.min(totalIntercepted * 2, 100);
  let grade = "N/A", label = "No traffic processed";
  if (raw >= 80) { grade = "A+"; label = "Critical risk mitigated"; }
  else if (raw >= 60) { grade = "A"; label = "High risk mitigated"; }
  else if (raw >= 40) { grade = "B"; label = "Moderate risk mitigated"; }
  else if (raw >= 20) { grade = "C"; label = "Low risk activity"; }
  else if (raw > 0) { grade = "D"; label = "Minimal activity"; }

  return NextResponse.json({
    generatedAt: new Date().toISOString(),
    reportVersion: "2.0",
    summary: {
      totalScans, totalPiiIntercepted: totalIntercepted,
      uniqueEntityTypes: Object.keys(intercepts).length,
      jailbreakAttemptsBlocked: jailbreakBlocked,
      highRiskViolations, estimatedTotalSavings: totalSavings,
      formattedSavings: `$${totalSavings.toLocaleString()}`,
    },
    savingsByRegulation: Object.fromEntries(
      Object.entries(savingsByRegulation).map(([reg, amount]) => [
        reg, { label: REG_LABELS[reg] || reg, estimatedSavings: amount, formatted: `$${amount.toLocaleString()}` },
      ])
    ),
    entityBreakdown,
    riskScore: { score: raw, grade, label },
  });
}

import { NextResponse } from "next/server";

// Production: Returns real incidents from the audit log.
// Starts EMPTY — events are only created when the redaction engine intercepts PII.

interface SecurityEvent {
  id: string;
  timestamp: string;
  userId: string;
  riskLevel: "critical" | "high" | "medium" | "low";
  action: string;
  originalEntity: string;
  model: string;
}

// In-memory store. In production, replace with database/Redis.
const incidents: SecurityEvent[] = [];

export async function GET() {
  return NextResponse.json({ incidents, total: incidents.length });
}

// POST — called internally by the redaction engine when a violation is intercepted
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const event: SecurityEvent = {
      id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      userId: body.userId || "system",
      riskLevel: body.riskLevel || "medium",
      action: body.action || "PII Redacted",
      originalEntity: body.originalEntity || "Unknown",
      model: body.model || "Unknown",
    };
    incidents.unshift(event);
    if (incidents.length > 500) incidents.pop();
    return NextResponse.json({ event }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}

import { NextResponse } from "next/server";
import { incidents, genId } from "../../_mock/data";
import type { Incident } from "@/lib/types";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const limit = parseInt(url.searchParams.get("limit") ?? "50");
  return NextResponse.json({
    incidents: incidents.slice(0, Math.min(limit, incidents.length)),
    total: incidents.length,
  });
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Partial<Incident> | null;
  if (!body) return NextResponse.json({ detail: "Invalid body" }, { status: 400 });
  const newIncident: Incident = {
    id: genId("inc"),
    timestamp: new Date().toISOString(),
    username: body.username ?? "unknown",
    hostname: body.hostname ?? "unknown",
    source: body.source ?? "clipboard",
    destination: body.destination ?? "—",
    incidentType: body.incidentType ?? "Unspecified",
    riskScore: body.riskScore ?? 0,
    findings: body.findings ?? [],
    contentSnippet: body.contentSnippet ?? "",
    blocked: body.blocked ?? false,
    resolved: false,
    notes: body.notes,
  };
  incidents.unshift(newIncident);
  return NextResponse.json({ incident: newIncident }, { status: 201 });
}

import { NextResponse } from "next/server";
import { incidents } from "../../../_mock/data";
import type { Incident } from "@/lib/types";

const VALID = ["destination", "username", "hostname", "incidentType"] as const;
type Key = (typeof VALID)[number];

export async function GET(req: Request) {
  const url = new URL(req.url);
  const by = (url.searchParams.get("by") ?? "destination") as Key;
  if (!VALID.includes(by)) return NextResponse.json({ detail: "invalid 'by' parameter" }, { status: 400 });

  const grouped = new Map<string, Incident[]>();
  for (const i of incidents) {
    const k = (i[by] as string) || "—";
    grouped.set(k, [...(grouped.get(k) ?? []), i]);
  }
  const clusters = [...grouped.entries()]
    .map(([key, v]) => ({
      key,
      count: v.length,
      totalRisk: v.reduce((a, i) => a + i.riskScore, 0),
      avgRisk: v.reduce((a, i) => a + i.riskScore, 0) / v.length,
      blocked: v.filter((i) => i.blocked).length,
      incidentIds: v.slice(0, 10).map((i) => i.id),
    }))
    .sort((a, b) => b.totalRisk - a.totalRisk);

  return NextResponse.json({ by, windowDays: 30, clusters });
}

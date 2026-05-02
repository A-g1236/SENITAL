import { NextResponse } from "next/server";
import { auditEvents } from "../../_mock/data";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const action = url.searchParams.get("action");
  const filtered = action ? auditEvents.filter((e) => e.action === action) : auditEvents;
  return NextResponse.json({ events: filtered });
}

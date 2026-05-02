import { NextResponse } from "next/server";
import { policies, genId } from "../../_mock/data";
import type { Policy } from "@/lib/types";

export async function GET() {
  return NextResponse.json({ policies });
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Partial<Policy> | null;
  if (!body || !body.name) {
    return NextResponse.json({ detail: "Name required" }, { status: 400 });
  }
  const now = new Date().toISOString();
  const policy: Policy = {
    id: genId("pol"),
    name: body.name,
    description: body.description ?? "",
    enabled: body.enabled ?? true,
    blockThreshold: body.blockThreshold ?? 60,
    blockedDomains: body.blockedDomains ?? [],
    enforcementLevel: body.enforcementLevel ?? "warn",
    scope: body.scope ?? "all",
    scopeValues: body.scopeValues ?? [],
    createdAt: now,
    updatedAt: now,
    createdBy: "admin",
  };
  policies.unshift(policy);
  return NextResponse.json({ policy }, { status: 201 });
}

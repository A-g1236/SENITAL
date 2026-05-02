import { NextResponse } from "next/server";
import { apiKeys, genId } from "../../_mock/data";
import type { ApiKey } from "@/lib/types";

export async function GET() {
  return NextResponse.json({ keys: apiKeys });
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { label?: string } | null;
  const label = body?.label?.trim();
  if (!label) return NextResponse.json({ detail: "label required" }, { status: 400 });
  const id = genId("ak");
  const plaintext = "sk_sentinel_" + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  const key: ApiKey = {
    id,
    label,
    maskedKey: `${plaintext.slice(0, 18)}…${id.slice(-4)}`,
    status: "active",
    revoked: false,
    createdAt: new Date().toISOString(),
    createdBy: "admin",
    lastUsedAt: null,
    requestCount: 0,
    plaintextKey: plaintext,
  };
  apiKeys.unshift(key);
  return NextResponse.json({ key }, { status: 201 });
}

import { NextResponse } from "next/server";
import { apiKeys } from "../../../_mock/data";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const idx = apiKeys.findIndex((k) => k.id === id);
  if (idx === -1) return NextResponse.json({ detail: "Not found" }, { status: 404 });
  const body = (await req.json().catch(() => ({}))) as { action?: string };
  if (body.action === "revoke") {
    apiKeys[idx] = { ...apiKeys[idx], revoked: true, status: "revoked" };
  }
  return NextResponse.json({ key: apiKeys[idx] });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const idx = apiKeys.findIndex((k) => k.id === id);
  if (idx === -1) return NextResponse.json({ detail: "Not found" }, { status: 404 });
  apiKeys.splice(idx, 1);
  return NextResponse.json({ ok: true });
}

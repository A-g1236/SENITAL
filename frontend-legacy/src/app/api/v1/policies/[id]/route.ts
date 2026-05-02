import { NextResponse } from "next/server";
import { policies } from "../../../_mock/data";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const idx = policies.findIndex((p) => p.id === id);
  if (idx === -1) return NextResponse.json({ detail: "Not found" }, { status: 404 });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  policies[idx] = { ...policies[idx], ...body, updatedAt: new Date().toISOString() };
  return NextResponse.json({ policy: policies[idx] });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const idx = policies.findIndex((p) => p.id === id);
  if (idx === -1) return NextResponse.json({ detail: "Not found" }, { status: 404 });
  policies.splice(idx, 1);
  return NextResponse.json({ ok: true });
}

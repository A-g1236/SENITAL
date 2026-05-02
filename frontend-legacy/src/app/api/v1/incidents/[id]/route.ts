import { NextResponse } from "next/server";
import { incidents } from "../../../_mock/data";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const inc = incidents.find((i) => i.id === id);
  if (!inc) return NextResponse.json({ detail: "Not found" }, { status: 404 });
  return NextResponse.json({ incident: inc });
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const idx = incidents.findIndex((i) => i.id === id);
  if (idx === -1) return NextResponse.json({ detail: "Not found" }, { status: 404 });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  incidents[idx] = { ...incidents[idx], ...body };
  return NextResponse.json({ incident: incidents[idx] });
}

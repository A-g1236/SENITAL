import { NextResponse } from "next/server";
import { incidents, users } from "../../../../../_mock/data";

export async function GET(_req: Request, ctx: { params: Promise<{ username: string }> }) {
  const { username } = await ctx.params;
  const user = users.find((u) => u.username === username);
  if (!user) return NextResponse.json({ detail: "User not found" }, { status: 404 });

  const timeline = incidents.filter((i) => i.username === username);
  const findingTotals = new Map<string, number>();
  const destTotals = new Map<string, number>();
  for (const i of timeline) {
    for (const f of i.findings) findingTotals.set(f.type, (findingTotals.get(f.type) ?? 0) + f.count);
    if (i.destination) destTotals.set(i.destination, (destTotals.get(i.destination) ?? 0) + 1);
  }
  return NextResponse.json({
    user,
    timeline,
    summary: {
      totalIncidents: timeline.length,
      blocked: timeline.filter((i) => i.blocked).length,
      topFindings: [...findingTotals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5),
      topDestinations: [...destTotals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5),
    },
  });
}

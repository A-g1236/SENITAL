import { NextRequest, NextResponse } from "next/server";

// Cost Analytics API — Proxies to backend /v1/cost
// For MVP, provides in-memory tracking on the frontend side

interface CostRecord {
  id: string; userId: string; department: string; model: string;
  inputTokens: number; outputTokens: number; totalTokens: number;
  costUsd: number; timestamp: string;
}

const records: CostRecord[] = [];

// Default model pricing table (admin-configurable)
const modelCosts: Record<string, number> = {
  "gpt-4o": 0.005, "gpt-4o-mini": 0.00015, "gpt-4-turbo": 0.01,
  "gpt-3.5-turbo": 0.0005, "claude-3-5-sonnet": 0.003, "claude-3-opus": 0.015,
  "claude-3-haiku": 0.00025, "gemini-1.5-pro": 0.00125, "gemini-1.5-flash": 0.000075,
  "gemini-2.0-flash": 0.0001, "deepseek-v3": 0.00014, "deepseek-r1": 0.00055,
  "mistral-large": 0.002, "mistral-small": 0.0002, "llama-3-70b": 0.0, "llama-3-8b": 0.0,
};

function aggregate(key: "userId" | "department" | "model") {
  const map: Record<string, { tokens: number; cost: number; requests: number }> = {};
  for (const r of records) {
    const k = r[key] || "unassigned";
    if (!map[k]) map[k] = { tokens: 0, cost: 0, requests: 0 };
    map[k].tokens += r.totalTokens;
    map[k].cost = +(map[k].cost + r.costUsd).toFixed(6);
    map[k].requests++;
  }
  return map;
}

export async function GET() {
  return NextResponse.json({
    totalSpend: +records.reduce((s, r) => s + r.costUsd, 0).toFixed(4),
    totalTokens: records.reduce((s, r) => s + r.totalTokens, 0),
    byModel: aggregate("model"),
    byDepartment: aggregate("department"),
    byUser: aggregate("userId"),
    modelCosts,
    recentRecords: records.slice(-50).reverse(),
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { model, costPer1k } = body;
    if (!model || costPer1k === undefined) return NextResponse.json({ error: "Missing model or costPer1k" }, { status: 400 });
    modelCosts[model] = costPer1k;
    return NextResponse.json({ message: `Cost for ${model} set to $${costPer1k}/1k tokens`, modelCosts });
  } catch { return NextResponse.json({ error: "Invalid request" }, { status: 400 }); }
}

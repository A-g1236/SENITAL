import { NextRequest, NextResponse } from "next/server";

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

// In-memory model registry for frontend-added models
interface ModelEntry {
  id: string;
  name: string;
  provider: string;
  type: "cloud" | "local";
  endpoint: string;
  status: "active" | "killed";
  latency: number;
  requests24h: number;
  costPer1k: number;
  color: string;
  addedAt: string;
}

const localModels: ModelEntry[] = [];

// GET — Fetch models from backend, fall back to local list
export async function GET(request: NextRequest) {
  try {
    const cookie = request.headers.get("cookie") || "";
    const res = await fetch(`${BACKEND_URL}/api/v1/models`, {
      headers: { cookie },
      cache: "no-store",
    });
    if (res.ok) {
      const data = await res.json();
      // Merge backend models with any locally-added ones
      const merged = [...(data.models || []), ...localModels];
      return NextResponse.json({ models: merged });
    }
  } catch {
    // fall through to local list
  }
  return NextResponse.json({ models: localModels });
}

// POST — Add a new model to the local registry
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name, provider, type, endpoint, costPer1k, color } = body;

    if (!name || !provider) {
      return NextResponse.json({ error: "Missing required fields: name, provider" }, { status: 400 });
    }

    const model: ModelEntry = {
      id: `mdl-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name,
      provider,
      type: type || "cloud",
      endpoint: endpoint || "",
      status: "active",
      latency: 0,
      requests24h: 0,
      costPer1k: costPer1k || 0,
      color: color || "#71717a",
      addedAt: new Date().toISOString(),
    };

    localModels.push(model);
    return NextResponse.json({ model, message: `${name} added to gateway` }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}

// PATCH — Toggle kill switch
export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { id } = body;
    const model = localModels.find(m => m.id === id);
    if (!model) return NextResponse.json({ error: "Model not found" }, { status: 404 });

    model.status = model.status === "active" ? "killed" : "active";
    return NextResponse.json({ model, message: `${model.name} ${model.status === "active" ? "activated" : "killed"}` });
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}

// DELETE — Remove a model
export async function DELETE(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing model ID" }, { status: 400 });

  const index = localModels.findIndex(m => m.id === id);
  if (index === -1) return NextResponse.json({ error: "Model not found" }, { status: 404 });

  const removed = localModels.splice(index, 1)[0];
  return NextResponse.json({ message: `${removed.name} removed from gateway` });
}

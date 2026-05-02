import { NextRequest, NextResponse } from "next/server";

// Private/Local LLM Registry
// Supports all major self-hosted inference engines for on-premise PII redaction.

interface PrivateLLM {
  id: string;
  name: string;
  engine: string;       // Ollama, vLLM, LM Studio, llama.cpp, LocalAI, etc.
  endpoint: string;     // e.g. http://localhost:11434
  model: string;        // e.g. llama3.2:8b, mistral:7b
  purpose: "redaction" | "classification" | "embedding" | "general";
  status: "connected" | "disconnected" | "testing";
  maxTokens: number;
  contextWindow: number;
  gpuLayers: number;
  addedAt: string;
  lastPing: string | null;
  latencyMs: number | null;
}

const privateLLMs: PrivateLLM[] = [];

export async function GET() {
  return NextResponse.json({ llms: privateLLMs });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name, engine, endpoint, model, purpose, maxTokens, contextWindow, gpuLayers } = body;

    if (!name || !engine || !endpoint || !model) {
      return NextResponse.json(
        { error: "Missing required fields: name, engine, endpoint, model" },
        { status: 400 }
      );
    }

    const llm: PrivateLLM = {
      id: `llm-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name,
      engine,
      endpoint,
      model,
      purpose: purpose || "redaction",
      status: "testing",
      maxTokens: maxTokens || 4096,
      contextWindow: contextWindow || 8192,
      gpuLayers: gpuLayers || 0,
      addedAt: new Date().toISOString(),
      lastPing: null,
      latencyMs: null,
    };

    privateLLMs.push(llm);
    return NextResponse.json({ llm, message: `${name} registered. Testing connection...` }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}

// PATCH — test connection or update status
export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, action } = body;

    const llm = privateLLMs.find(l => l.id === id);
    if (!llm) return NextResponse.json({ error: "LLM not found" }, { status: 404 });

    if (action === "test") {
      // In production: actually ping the endpoint
      // For now: simulate a connection test
      try {
        const startTime = Date.now();
        const testRes = await fetch(`${llm.endpoint}/api/tags`, {
          signal: AbortSignal.timeout(5000),
        }).catch(() => null);

        if (testRes && testRes.ok) {
          llm.status = "connected";
          llm.latencyMs = Date.now() - startTime;
          llm.lastPing = new Date().toISOString();
          return NextResponse.json({ llm, message: `Connected to ${llm.name} (${llm.latencyMs}ms)` });
        } else {
          llm.status = "disconnected";
          llm.lastPing = new Date().toISOString();
          return NextResponse.json({ llm, message: `Failed to connect to ${llm.name}` });
        }
      } catch {
        llm.status = "disconnected";
        llm.lastPing = new Date().toISOString();
        return NextResponse.json({ llm, message: `Connection timeout for ${llm.name}` });
      }
    }

    if (action === "disconnect") {
      llm.status = "disconnected";
      return NextResponse.json({ llm, message: `${llm.name} disconnected` });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing LLM ID" }, { status: 400 });

  const index = privateLLMs.findIndex(l => l.id === id);
  if (index === -1) return NextResponse.json({ error: "LLM not found" }, { status: 404 });

  const removed = privateLLMs.splice(index, 1)[0];
  return NextResponse.json({ message: `${removed.name} removed` });
}

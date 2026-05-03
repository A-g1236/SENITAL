import { NextRequest, NextResponse } from "next/server";
import { encryptKey, EncryptedData } from "../../../../lib/encryption";

// Production API Key Vault — starts EMPTY.
// Keys are added by the admin, encrypted using AES-256-GCM, and masked immediately.

type Provider = string;

interface StoredKey {
  id: string;
  provider: Provider;
  maskedKey: string;
  label: string;
  status: "active" | "revoked";
  createdAt: string;
  lastUsed: string | null;
  requestCount: number;
  encryptedData?: EncryptedData; // Server-side only
}

const keys: StoredKey[] = [];

// Omit the encrypted payload before sending to frontend
const sanitizeKeyForClient = (k: StoredKey) => {
  const { encryptedData, ...safeKey } = k;
  return safeKey;
};

export async function GET() {
  return NextResponse.json({ keys: keys.map(sanitizeKeyForClient) });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { provider, key, label } = body;

    if (!provider || !key || !label) {
      return NextResponse.json({ error: "Missing required fields: provider, key, label" }, { status: 400 });
    }

    const lastFour = key.slice(-4);
    const maskedKey = "••••••••" + lastFour;
    
    // Encrypt the actual private API key before storing
    const encryptedData = encryptKey(key);

    const newKey: StoredKey = {
      id: `k-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      provider,
      maskedKey,
      label,
      status: "active",
      createdAt: new Date().toISOString(),
      lastUsed: null,
      requestCount: 0,
      encryptedData,
    };

    keys.unshift(newKey);
    return NextResponse.json({ key: sanitizeKeyForClient(newKey), message: "Key registered successfully" }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing key ID" }, { status: 400 });

  const index = keys.findIndex(k => k.id === id);
  if (index === -1) return NextResponse.json({ error: "Key not found" }, { status: 404 });

  keys.splice(index, 1);
  return NextResponse.json({ message: "Key deleted" });
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, action } = body;
    const key = keys.find(k => k.id === id);
    if (!key) return NextResponse.json({ error: "Key not found" }, { status: 404 });

    if (action === "revoke") {
      key.status = "revoked";
      return NextResponse.json({ key: sanitizeKeyForClient(key), message: "Key revoked" });
    }
    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}

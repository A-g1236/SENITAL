import { NextRequest, NextResponse } from "next/server";

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export async function GET(request: NextRequest) {
  try {
    const cookie = request.headers.get("cookie") || "";
    const res = await fetch(`${BACKEND_URL}/api/v1/stats`, {
      headers: { cookie },
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Backend returned ${res.status}`);
    const data = await res.json();
    return NextResponse.json(data);
  } catch {
    // Fallback to zeros if backend is unavailable
    return NextResponse.json({
      scanned: 0,
      violations: 0,
      spend: 0,
      avgLatency: 0,
      bertLatency: 0,
      sparkline: [],
    });
  }
}

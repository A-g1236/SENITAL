import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { session } from "../../_mock/data";

export async function GET() {
  const c = await cookies();
  if (!c.get("sentinel_session")) {
    return NextResponse.json({ detail: "Not authenticated" }, { status: 401 });
  }
  return NextResponse.json(session);
}

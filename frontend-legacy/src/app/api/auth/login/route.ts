import { NextResponse } from "next/server";
import { session } from "../../_mock/data";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { email?: string; password?: string };
  if (!body.email || !body.password) {
    return NextResponse.json({ detail: "Email and password required" }, { status: 400 });
  }
  // Demo credentials. Real auth lives in the Python backend.
  if (body.password.length < 6) {
    return NextResponse.json({ detail: "Invalid credentials" }, { status: 401 });
  }
  const res = NextResponse.json({ ...session, email: body.email });
  res.cookies.set("sentinel_session", session.id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 8,
  });
  return res;
}

import { NextResponse } from "next/server";
import { users } from "../../_mock/data";

export async function GET() {
  return NextResponse.json({ users });
}

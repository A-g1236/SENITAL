import { NextResponse } from "next/server";
import { endpoints } from "../../_mock/data";

export async function GET() {
  return NextResponse.json({ endpoints });
}

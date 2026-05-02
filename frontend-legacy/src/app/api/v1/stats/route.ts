import { NextResponse } from "next/server";
import { buildStats } from "../../_mock/data";

export async function GET() {
  return NextResponse.json(buildStats());
}

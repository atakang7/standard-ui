import { NextResponse } from "next/server";
import { listModels } from "../_lib/openrouter";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    return NextResponse.json({ models: await listModels() });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to load models." }, { status: 502 });
  }
}

import { NextResponse } from "next/server";
import { getChatGptBridgeStatus } from "../../_lib/chatgpt-bridge";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json(await getChatGptBridgeStatus());
}

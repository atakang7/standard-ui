import { NextResponse } from "next/server";
import { orchestratorSessions } from "../../_lib/orchestrator-sessions";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ sessions: await orchestratorSessions.list() });
  const session = await orchestratorSessions.get(id);
  return session ? NextResponse.json({ session }) : NextResponse.json({ error: "Session not found." }, { status: 404 });
}

export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get("id") || "";
  await orchestratorSessions.remove(id);
  return NextResponse.json({ ok: true });
}

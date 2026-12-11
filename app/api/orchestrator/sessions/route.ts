import { NextResponse } from "next/server";
import { deleteOrchestratorSession, getOrchestratorSession, listOrchestratorSessions } from "../../_lib/orchestrator-sessions";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ sessions: await listOrchestratorSessions() });
  const session = await getOrchestratorSession(id);
  return session ? NextResponse.json({ session }) : NextResponse.json({ error: "Session not found." }, { status: 404 });
}

export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get("id") || "";
  await deleteOrchestratorSession(id);
  return NextResponse.json({ ok: true });
}

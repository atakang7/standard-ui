import { NextResponse } from "next/server";
import { chatSessions } from "../../_lib/chat-sessions";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ sessions: await chatSessions.list() });
  const session = await chatSessions.get(id);
  return session ? NextResponse.json({ session }) : NextResponse.json({ error: "Chat not found." }, { status: 404 });
}

export async function DELETE(request: Request) {
  await chatSessions.remove(new URL(request.url).searchParams.get("id") || "");
  return NextResponse.json({ ok: true });
}

import { NextResponse } from "next/server";
import { getChatStore } from "../../_lib/chat-sessions";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const store = getChatStore(params.get("backend"));
  const id = params.get("id");
  try {
    if (!id) return NextResponse.json({ sessions: await store.list() });
    const session = await store.get(id);
    return session ? NextResponse.json({ session }) : NextResponse.json({ error: "Chat not found." }, { status: 404 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Failed to load chats." }, { status: 502 });
  }
}

export async function DELETE(request: Request) {
  const params = new URL(request.url).searchParams;
  const store = getChatStore(params.get("backend"));
  try {
    await store.remove(params.get("id") || "");
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Failed to delete chat." }, { status: 502 });
  }
}

import { NextResponse } from "next/server";
import {
  createOrchestratorSession,
  deleteOrchestratorSession,
  endOrchestratorSession,
  getOrchestratorSession,
  listOrchestratorSessions,
} from "../../_lib/orchestrator-sessions";
import { getActiveBridgeLock, validateChatGptSessionTab } from "../../_lib/chatgpt-bridge";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id")?.trim();
  const validate = searchParams.get("validate") === "1";

  if (id) {
    const session = await getOrchestratorSession(id);
    if (!session) {
      return NextResponse.json({ error: "Session not found." }, { status: 404 });
    }
    let validation: { valid: boolean; reason: string } | undefined;
    if (validate && session.driver === "chatgpt-chrome" && session.status === "active") {
      const check = await validateChatGptSessionTab({
        tabId: session.tabId,
        expectedUrl: session.chatgptUrl,
        expectedHash: session.transcriptHash,
      });
      validation = { valid: check.valid, reason: check.reason };
    }
    return NextResponse.json({ session, validation, activeBridge: getActiveBridgeLock() });
  }

  const sessions = await listOrchestratorSessions();
  return NextResponse.json({ sessions, activeBridge: getActiveBridgeLock() });
}

export async function POST(request: Request) {
  let body: {
    action?: "create" | "end" | "delete";
    id?: string;
    title?: string;
    driver?: "chatgpt-chrome" | "api";
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const action = body.action || "create";

  if (action === "create") {
    const lock = getActiveBridgeLock();
    if (body.driver !== "api" && lock) {
      return NextResponse.json(
        { error: `Another ChatGPT bridge run is currently active (${lock.sessionId}). Wait for it to finish first.` },
        { status: 409 }
      );
    }
    const session = await createOrchestratorSession({
      title: body.title,
      driver: body.driver,
    });
    return NextResponse.json({ session });
  }

  if (action === "end") {
    const id = String(body.id || "").trim();
    if (!id) return NextResponse.json({ error: "Session id is required." }, { status: 400 });
    const result = await endOrchestratorSession(id);
    if (!result.session) return NextResponse.json({ error: "Session not found." }, { status: 404 });
    return NextResponse.json(result);
  }

  if (action === "delete") {
    const id = String(body.id || "").trim();
    if (!id) return NextResponse.json({ error: "Session id is required." }, { status: 400 });
    const result = await deleteOrchestratorSession(id);
    return NextResponse.json(result);
  }

  return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 });
}

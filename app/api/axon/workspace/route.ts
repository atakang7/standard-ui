import { readFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { NextResponse } from "next/server";
import { hasProjectAgent } from "../../_lib/axon-agents";
import { getAxonProject } from "../../_lib/axon-projects";
import { getAxonUiVersion } from "../../_lib/axon-ui-updater";
import { getAxonWorkspaceRuntime } from "../../_lib/axon-workspace";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Changes with every deploy, so pages opened before it know to reload. Empty in development. */
const BUILD = (() => {
  try {
    return readFileSync(path.join(process.cwd(), ".next", "BUILD_ID"), "utf8").trim();
  } catch {
    return "";
  }
})();

async function resolveRuntime(projectId: string, agentId = "main") {
  const project = await getAxonProject(projectId);
  if (!project) throw new Error("Axon project not found.");
  if (!hasProjectAgent(project.id, agentId)) throw new Error("That thread was closed.");
  return getAxonWorkspaceRuntime(project.id, project.path, agentId);
}

/** A full snapshot is hundreds of KB of JSON; gzipped it is a fifth. */
function reply(request: Request, payload: unknown) {
  const body = JSON.stringify(payload);
  if (body.length > 4096 && /\bgzip\b/.test(request.headers.get("accept-encoding") || "")) {
    return new NextResponse(gzipSync(body), { headers: { "Content-Type": "application/json", "Content-Encoding": "gzip", Vary: "Accept-Encoding" } });
  }
  return new NextResponse(body, { headers: { "Content-Type": "application/json" } });
}

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const projectId = params.get("projectId")?.trim() || "";
    const runtime = await resolveRuntime(projectId, params.get("agentId")?.trim() || "main");
    // Warm the real Axon binary in the background with backoff so pod rollouts never trigger a spawn storm.
    runtime.warm();
    const since = Number(params.get("since") ?? -1);
    const have = Number(params.get("have") ?? 0);
    // Pages poll only while visible, so whoever asks is looking at this chat.
    runtime.markSeen();
    return reply(request, { ...runtime.snapshot(since, have, params.get("key") || ""), uiVersion: getAxonUiVersion(), build: BUILD });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to start Axon." }, { status: 400 });
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { projectId?: string; agentId?: string; message?: unknown; since?: number; have?: number; key?: string };
    const runtime = await resolveRuntime(body.projectId?.trim() || "", body.agentId?.trim() || "main");
    const hostMessages = await runtime.receive(body.message || {});
    return reply(request, { ...runtime.snapshot(body.since ?? -1, body.have ?? 0, body.key || ""), hostMessages, uiVersion: getAxonUiVersion(), build: BUILD });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Axon command failed." }, { status: 400 });
  }
}

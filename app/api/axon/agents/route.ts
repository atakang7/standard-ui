import { NextResponse } from "next/server";
import { getAxonProject } from "../../_lib/axon-projects";
import { listProjectAgents, spawnProjectAgent, stopProjectAgent, agentStatus } from "../../_lib/axon-agents";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function resolveId(url: URL) {
  const projectId = url.searchParams.get("projectId")?.trim() || "";
  const agentId = url.searchParams.get("agentId")?.trim() || "";
  if (!projectId) throw new Error("Axon project not found.");
  return { projectId, agentId };
}

export async function GET(request: Request) {
  try {
    const { projectId } = resolveId(new URL(request.url));
    const project = await getAxonProject(projectId);
    if (!project) throw new Error("Axon project not found.");
    return NextResponse.json({ agents: await listProjectAgents(project.id, project.path) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to list Axon agents." }, { status: 400 });
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { projectId?: string };
    const projectId = body.projectId?.trim() || "";
    const project = await getAxonProject(projectId);
    if (!project) throw new Error("Axon project not found.");
    const result = (await spawnProjectAgent(project.id, project.path)) as { agentId?: string; agents?: unknown };
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to start Axon agent." }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  try {
    const { projectId, agentId } = resolveId(new URL(request.url));
    if (!agentId) throw new Error("Agent not specified.");
    const project = await getAxonProject(projectId);
    if (!project) throw new Error("Axon project not found.");
    const stopped = await stopProjectAgent(project.id, agentId);
    if (!stopped) throw new Error("That agent is not running.");
    return NextResponse.json({ agents: await listProjectAgents(project.id, project.path) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to stop Axon agent." }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as { projectId?: string; agentId?: string };
    const projectId = body.projectId?.trim() || "";
    const agentId = body.agentId?.trim() || "";
    if (!projectId || !agentId) throw new Error("Agent not specified.");
    const project = await getAxonProject(projectId);
    if (!project) throw new Error("Axon project not found.");
    return NextResponse.json({ status: agentStatus(project.id, agentId) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to check Axon agent." }, { status: 400 });
  }
}

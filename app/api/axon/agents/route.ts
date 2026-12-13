import { NextResponse } from "next/server";
import { getAxonProject, listAxonProjects } from "../../_lib/axon-projects";
import { listProjectAgents, openProjectThread, stopProjectAgent, agentStatus } from "../../_lib/axon-agents";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function resolveId(url: URL) {
  const projectId = url.searchParams.get("projectId")?.trim() || "";
  const agentId = url.searchParams.get("agentId")?.trim() || "";
  if (!projectId) throw new Error("Axon project not found.");
  return { projectId, agentId };
}

/** One project's agents, or without a projectId every project's, for the sidebar. */
export async function GET(request: Request) {
  try {
    if (!new URL(request.url).searchParams.has("projectId")) {
      const projects = await listAxonProjects();
      return NextResponse.json({ threads: Object.fromEntries(projects.map((project) => [project.id, listProjectAgents(project.id, project.path)])) });
    }
    const { projectId } = resolveId(new URL(request.url));
    const project = await getAxonProject(projectId);
    if (!project) throw new Error("Axon project not found.");
    return NextResponse.json({ agents: listProjectAgents(project.id, project.path) });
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
    return NextResponse.json(openProjectThread(project.id, project.path));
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
    const stopped = stopProjectAgent(project.id, agentId);
    if (!stopped) throw new Error("That agent is not running.");
    return NextResponse.json({ agents: listProjectAgents(project.id, project.path) });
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

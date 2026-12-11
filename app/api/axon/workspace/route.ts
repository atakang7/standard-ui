import { NextResponse } from "next/server";
import { getAxonProject } from "../../_lib/axon-projects";
import { getAxonUiVersion } from "../../_lib/axon-ui-updater";
import { getAxonWorkspaceRuntime } from "../../_lib/axon-workspace";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function resolveRuntime(projectId: string, agentId = "main") {
  const project = await getAxonProject(projectId);
  if (!project) throw new Error("Axon project not found.");
  return getAxonWorkspaceRuntime(project.id, project.path, agentId);
}

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const projectId = params.get("projectId")?.trim() || "";
    const runtime = await resolveRuntime(projectId, params.get("agentId")?.trim() || "main");
    return NextResponse.json({ ...runtime.snapshot(), uiVersion: getAxonUiVersion() });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to start Axon." }, { status: 400 });
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { projectId?: string; agentId?: string; message?: unknown };
    const runtime = await resolveRuntime(body.projectId?.trim() || "", body.agentId?.trim() || "main");
    const hostMessages = await runtime.receive(body.message || {});
    return NextResponse.json({ ...runtime.snapshot(), hostMessages, uiVersion: getAxonUiVersion() });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Axon command failed." }, { status: 400 });
  }
}

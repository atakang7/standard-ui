import { NextResponse } from "next/server";
import { addAxonProject, listAxonProjects, removeAxonProject } from "../../_lib/axon-projects";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({ projects: await listAxonProjects() });
}

export async function POST(request: Request) {
  let body: { path?: string; name?: string };
  try {
    body = (await request.json()) as { path?: string; name?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  if (!body.path?.trim()) {
    return NextResponse.json({ error: "Project path is required." }, { status: 400 });
  }
  try {
    return NextResponse.json({ project: await addAxonProject(body.path, body.name) }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to add project." },
      { status: 400 }
    );
  }
}

export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get("id")?.trim() || "";
  if (!id) return NextResponse.json({ error: "Project ID is required." }, { status: 400 });
  const removed = await removeAxonProject(id);
  return removed
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ error: "Project not found or managed by AXON_WORKDIR." }, { status: 404 });
}

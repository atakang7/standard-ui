import { createReadStream, statSync } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { inlineType } from "../../_lib/axon-files";
import { getAxonProject } from "../../_lib/axon-projects";
import { getAxonWorkspaceRuntime } from "../../_lib/axon-workspace";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Serves a file the chat shows as a card or picture, and nothing else on the disk. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const project = await getAxonProject(params.get("projectId")?.trim() || "").catch(() => null);
  const file = params.get("path") || "";
  if (!project || !getAxonWorkspaceRuntime(project.id, project.path, params.get("agentId")?.trim() || "main").shows(file)) {
    return NextResponse.json({ error: "That file is not part of this chat." }, { status: 404 });
  }
  let size: number;
  try {
    size = statSync(file).size;
  } catch {
    return NextResponse.json({ error: "That file is no longer on disk." }, { status: 404 });
  }
  const type = params.get("open") ? inlineType(file) : "";
  return new NextResponse(Readable.toWeb(createReadStream(file)) as ReadableStream, {
    headers: {
      "Content-Type": type || "application/octet-stream",
      "Content-Length": String(size),
      "Content-Disposition": `${type ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(path.basename(file))}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
}

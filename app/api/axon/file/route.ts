import { createReadStream, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { inlineType, isImage } from "../../_lib/axon-files";
import { getAxonProject } from "../../_lib/axon-projects";
import { getAxonWorkspaceRuntime } from "../../_lib/axon-workspace";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ROOT = path.resolve(process.env.STANDARD_UI_DATA_DIR || path.join(process.cwd(), ".standard-ui"));

function isInside(parent: string, child: string): boolean {
  const rel = path.relative(path.resolve(parent), path.resolve(child));
  return rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel);
}

/** Serves a file the chat shows as a card or picture, and nothing else on the disk. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const project = await getAxonProject(params.get("projectId")?.trim() || "").catch(() => null);
  const file = params.get("path") || "";
  if (!project || !file) {
    return NextResponse.json({ error: "That file is not part of this chat." }, { status: 404 });
  }
  const rt = getAxonWorkspaceRuntime(project.id, project.path, params.get("agentId")?.trim() || "main");
  const resolved = path.resolve(file);
  const allowedImage = isImage(resolved) && (isInside(project.path, resolved) || isInside(ROOT, resolved) || isInside(tmpdir(), resolved));
  if (!rt.shows(file) && !allowedImage) {
    return NextResponse.json({ error: "That file is not part of this chat." }, { status: 404 });
  }
  let size: number;
  try {
    size = statSync(resolved).size;
  } catch {
    return NextResponse.json({ error: "That file is no longer on disk." }, { status: 404 });
  }
  const type = params.get("open") ? inlineType(resolved) : "";
  const cacheControl = isImage(resolved) ? "private, max-age=300" : "no-store";
  return new NextResponse(Readable.toWeb(createReadStream(resolved)) as ReadableStream, {
    headers: {
      "Content-Type": type || "application/octet-stream",
      "Content-Length": String(size),
      "Content-Disposition": `${type ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(path.basename(resolved))}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": cacheControl,
    },
  });
}

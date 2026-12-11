import { NextResponse } from "next/server";
import { deleteWorkflow, ensureScheduler, listWorkflows, runWorkflow, upsertWorkflow } from "../_lib/workflows";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  ensureScheduler();
  return NextResponse.json(listWorkflows());
}

export async function POST(req: Request) {
  ensureScheduler();
  const body = await req.json();
  if (body.action === "run") return NextResponse.json({ started: runWorkflow(body.id) });
  if (body.action === "delete") {
    deleteWorkflow(body.id);
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json(upsertWorkflow(body));
}

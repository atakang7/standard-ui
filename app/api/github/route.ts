import { NextResponse } from "next/server";
import { listRepos, openRepo } from "../_lib/github";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json({ repos: await listRepos() });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "GitHub unavailable." }, { status: 502 });
  }
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { fullName?: string };
  if (!body.fullName) return NextResponse.json({ error: "fullName is required." }, { status: 400 });
  try {
    return NextResponse.json({ project: await openRepo(body.fullName) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Clone failed." }, { status: 500 });
  }
}

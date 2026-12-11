import { NextResponse } from "next/server";
import {
  deleteConnector,
  listConnectors,
  upsertConnector,
  type Connector,
} from "../../_lib/connector-registry";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    return NextResponse.json({ connectors: await listConnectors() });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to load connectors." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Partial<Connector> & { name?: string };
    if (!body?.name?.trim()) {
      return NextResponse.json({ error: "Connector name is required." }, { status: 400 });
    }
    const saved = upsertConnector({ ...body, name: body.name.trim() });
    return NextResponse.json({ connector: saved, connectors: await listConnectors() });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to save connector." },
      { status: 400 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("id")?.trim() || "";
    if (!id) return NextResponse.json({ error: "Connector id is required." }, { status: 400 });
    const removed = deleteConnector(id);
    if (!removed) return NextResponse.json({ error: "Connector not found or built-in." }, { status: 404 });
    return NextResponse.json({ connectors: await listConnectors() });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to delete connector." },
      { status: 400 }
    );
  }
}

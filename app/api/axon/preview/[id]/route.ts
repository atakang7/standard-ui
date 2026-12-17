import { NextResponse } from "next/server";
import { readPreview } from "../../../_lib/axon-workspace";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: { id: string } }) {
  const file = readPreview(context.params?.id || "");
  if (!file) return NextResponse.json({ error: "Picture not found." }, { status: 404 });
  return new NextResponse(new Uint8Array(file.body), {
    status: 200,
    headers: { "Content-Type": file.mime, "Cache-Control": "private, max-age=31536000, immutable" },
  });
}

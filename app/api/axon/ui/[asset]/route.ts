import { NextResponse } from "next/server";
import { readAxonUiAsset } from "../../../_lib/axon-ui-updater";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: { asset: string } }
) {
  const asset = context.params?.asset || "";
  const file = readAxonUiAsset(asset);
  if (!file) {
    return NextResponse.json({ error: "Axon UI asset not found." }, { status: 404 });
  }
  return new NextResponse(new Uint8Array(file.content), {
    status: 200,
    headers: {
      "Content-Type": file.contentType,
      "Cache-Control": "no-store",
      "X-Axon-UI-Version": file.version,
    },
  });
}

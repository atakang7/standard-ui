import { NextResponse } from "next/server";
import {
  deletePromptFile,
  getPromptsDirectory,
  listPromptFiles,
  savePromptFile,
} from "../../_lib/orchestrator-prompts";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    return NextResponse.json({
      directory: getPromptsDirectory(),
      files: listPromptFiles(),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to load prompt files." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { filename?: string; content?: string };
    if (!body?.filename?.trim()) {
      return NextResponse.json({ error: "Filename is required." }, { status: 400 });
    }
    const saved = savePromptFile(body.filename, body.content ?? "");
    return NextResponse.json({
      file: saved,
      directory: getPromptsDirectory(),
      files: listPromptFiles(),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to save prompt file." },
      { status: 400 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const filename = new URL(request.url).searchParams.get("filename")?.trim() || "";
    if (!filename) {
      return NextResponse.json({ error: "Filename is required." }, { status: 400 });
    }
    const deleted = deletePromptFile(filename);
    if (!deleted) {
      return NextResponse.json({ error: "Prompt file not found." }, { status: 404 });
    }
    return NextResponse.json({
      directory: getPromptsDirectory(),
      files: listPromptFiles(),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to delete prompt file." },
      { status: 400 }
    );
  }
}

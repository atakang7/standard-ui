import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

export type OrchestratorToolStep = {
  id: string;
  name: string;
  args: Record<string, unknown>;
  status: "running" | "ok" | "error";
  data?: unknown;
  error?: string;
};

export type OrchestratorSessionMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  notes?: string[];
  tools?: OrchestratorToolStep[];
  error?: string;
  createdAt: string;
};

export type OrchestratorSession = {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: OrchestratorSessionMessage[];
};

export type OrchestratorSessionSummary = Omit<OrchestratorSession, "messages"> & { messageCount: number };

const DIR = path.join(process.cwd(), ".standard-ui", "orchestrator", "sessions");

function safeId(raw: string) {
  return String(raw || "").trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
}

function fileFor(id: string) {
  return path.join(DIR, `${safeId(id)}.json`);
}

export async function listOrchestratorSessions(): Promise<OrchestratorSessionSummary[]> {
  await mkdir(DIR, { recursive: true });
  const names = (await readdir(DIR)).filter((name) => name.endsWith(".json"));
  const items: OrchestratorSessionSummary[] = [];
  for (const name of names) {
    try {
      const { messages, ...rest } = JSON.parse(await readFile(path.join(DIR, name), "utf8")) as OrchestratorSession;
      if (rest.id) items.push({ ...rest, messageCount: Array.isArray(messages) ? messages.length : 0 });
    } catch {
      // skip unreadable file
    }
  }
  return items.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

export async function getOrchestratorSession(id: string): Promise<OrchestratorSession | null> {
  if (!safeId(id)) return null;
  try {
    const session = JSON.parse(await readFile(fileFor(id), "utf8")) as OrchestratorSession;
    session.messages = Array.isArray(session.messages) ? session.messages : [];
    return session;
  } catch {
    return null;
  }
}

export async function saveOrchestratorSession(session: OrchestratorSession) {
  await mkdir(DIR, { recursive: true });
  const next = { ...session, updatedAt: new Date().toISOString() };
  await writeFile(fileFor(session.id), `${JSON.stringify(next, null, 2)}\n`, "utf8");
  return next;
}

export async function createOrchestratorSession(title: string) {
  const now = new Date().toISOString();
  const id = `orch-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  return saveOrchestratorSession({ id, title, createdAt: now, updatedAt: now, messages: [] });
}

export async function deleteOrchestratorSession(id: string) {
  await rm(fileFor(id), { force: true });
}

export function deriveSessionTitle(prompt: string) {
  const clean = String(prompt || "").replace(/\s+/g, " ").trim();
  if (!clean) return "Orchestrator session";
  return clean.length > 52 ? `${clean.slice(0, 52).trimEnd()}…` : clean;
}

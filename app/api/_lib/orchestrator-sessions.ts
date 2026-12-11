import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { closeChatGptTab, closeOtherOrchestratorTabs } from "./chatgpt-bridge";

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
  status: "active" | "ended";
  driver: "chatgpt-chrome" | "api";
  createdAt: string;
  updatedAt: string;
  endedAt?: string;
  tabId?: number;
  chatgptUrl?: string;
  transcriptHash?: string;
  turnCount?: number;
  messages: OrchestratorSessionMessage[];
};

export type OrchestratorSessionSummary = Omit<OrchestratorSession, "messages"> & {
  messageCount: number;
};

function getSessionsDir(): string {
  return path.join(process.cwd(), ".standard-ui", "orchestrator", "sessions");
}

function sanitizeId(raw: string): string {
  return String(raw || "")
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, "")
    .slice(0, 64);
}

function getSessionPath(id: string): string {
  return path.join(getSessionsDir(), `${sanitizeId(id)}.json`);
}

async function ensureDir(): Promise<void> {
  await mkdir(getSessionsDir(), { recursive: true });
}

export async function listOrchestratorSessions(): Promise<OrchestratorSessionSummary[]> {
  await ensureDir();
  const entries = await readdir(getSessionsDir(), { withFileTypes: true }).catch(() => []);
  const items: OrchestratorSessionSummary[] = [];

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith(".json")) continue;
    try {
      const raw = await readFile(path.join(getSessionsDir(), entry.name), "utf8");
      const parsed = JSON.parse(raw) as OrchestratorSession;
      if (!parsed || !parsed.id) continue;
      const { messages, ...rest } = parsed;
      items.push({
        ...rest,
        messageCount: Array.isArray(messages) ? messages.length : 0,
      });
    } catch {
      // skip corrupt session file
    }
  }

  items.sort((a, b) => Date.parse(b.updatedAt || b.createdAt || "") - Date.parse(a.updatedAt || a.createdAt || ""));
  return items;
}

export async function getOrchestratorSession(id: string): Promise<OrchestratorSession | null> {
  const safeId = sanitizeId(id);
  if (!safeId) return null;
  try {
    const raw = await readFile(getSessionPath(safeId), "utf8");
    const parsed = JSON.parse(raw) as OrchestratorSession;
    if (!parsed || !parsed.id) return null;
    if (!Array.isArray(parsed.messages)) parsed.messages = [];
    return parsed;
  } catch {
    return null;
  }
}

export async function saveOrchestratorSession(session: OrchestratorSession): Promise<OrchestratorSession> {
  await ensureDir();
  const safeId = sanitizeId(session.id);
  if (!safeId) throw new Error("Invalid session id.");
  const next: OrchestratorSession = {
    ...session,
    id: safeId,
    updatedAt: new Date().toISOString(),
  };
  await writeFile(getSessionPath(safeId), `${JSON.stringify(next, null, 2)}\n`, "utf8");
  return next;
}

export async function createOrchestratorSession(options?: {
  title?: string;
  driver?: "chatgpt-chrome" | "api";
}): Promise<OrchestratorSession> {
  await ensureDir();
  const driver = options?.driver === "api" ? "api" : "chatgpt-chrome";

  // Enforce single active ChatGPT bridge orchestrator: end any previous active bridge sessions and close their tabs.
  if (driver === "chatgpt-chrome") {
    const existing = await listOrchestratorSessions();
    for (const item of existing) {
      if (item.status === "active" && item.driver === "chatgpt-chrome") {
        await endOrchestratorSession(item.id);
      }
    }
    await closeOtherOrchestratorTabs();
  }

  const now = new Date().toISOString();
  const id = `orch-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const session: OrchestratorSession = {
    id,
    title: options?.title?.trim() || "New Orchestrator session",
    status: "active",
    driver,
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
  return saveOrchestratorSession(session);
}

export async function endOrchestratorSession(id: string): Promise<{
  session: OrchestratorSession | null;
  tabClosed: boolean;
}> {
  const session = await getOrchestratorSession(id);
  if (!session) return { session: null, tabClosed: false };

  let tabClosed = false;
  if (session.tabId) {
    tabClosed = await closeChatGptTab(session.tabId);
  }

  const updated = await saveOrchestratorSession({
    ...session,
    status: "ended",
    endedAt: new Date().toISOString(),
    tabId: undefined,
  });
  return { session: updated, tabClosed };
}

export async function deleteOrchestratorSession(id: string): Promise<{ deleted: boolean; tabClosed: boolean }> {
  const session = await getOrchestratorSession(id);
  let tabClosed = false;
  if (session?.tabId) {
    tabClosed = await closeChatGptTab(session.tabId);
  }
  const safeId = sanitizeId(id);
  if (!safeId) return { deleted: false, tabClosed };
  try {
    await rm(getSessionPath(safeId), { force: true });
    return { deleted: true, tabClosed };
  } catch {
    return { deleted: false, tabClosed };
  }
}

export function deriveSessionTitle(firstPrompt: string): string {
  const clean = String(firstPrompt || "").replace(/\s+/g, " ").trim();
  if (!clean) return "Orchestrator session";
  return clean.length > 52 ? `${clean.slice(0, 52).trimEnd()}…` : clean;
}

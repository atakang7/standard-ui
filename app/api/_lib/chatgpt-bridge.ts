import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";

const HUB_PORT = Number(process.env.CORTEX_CHROME_HUB_PORT || 19335);
const HUB_URL = `http://127.0.0.1:${HUB_PORT}`;
export const ORCHESTRATOR_GROUP_KEY = "oai-orchestrator";
export const ORCHESTRATOR_GROUP_TITLE = "Cortex · OAI Orchestrator";

type BridgeLockState = {
  sessionId: string;
  startedAt: number;
  tabId?: number;
};

const globalBridge = globalThis as typeof globalThis & {
  __oaiChatGptBridgeLock?: BridgeLockState | null;
};

function resolveBridgePath(): string | null {
  const candidates = [
    process.env.AXON_MENTOR_BRIDGE?.trim(),
    path.resolve(process.cwd(), "..", "axon", "cmd", "axon", "mentor-bridge.cjs"),
    path.resolve(process.cwd(), ".standard-ui", "axon", "mentor-bridge.cjs"),
  ].filter(Boolean) as string[];

  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

export function getActiveBridgeLock(): BridgeLockState | null {
  return globalBridge.__oaiChatGptBridgeLock ?? null;
}

export function acquireBridgeLock(sessionId: string, tabId?: number): { ok: true } | { ok: false; active: BridgeLockState } {
  const existing = globalBridge.__oaiChatGptBridgeLock;
  if (existing && existing.sessionId !== sessionId) {
    // Auto-expire stale locks older than 10 minutes
    if (Date.now() - existing.startedAt < 10 * 60 * 1000) {
      return { ok: false, active: existing };
    }
  }
  globalBridge.__oaiChatGptBridgeLock = {
    sessionId,
    startedAt: Date.now(),
    tabId,
  };
  return { ok: true };
}

export function releaseBridgeLock(sessionId: string): void {
  if (globalBridge.__oaiChatGptBridgeLock?.sessionId === sessionId) {
    globalBridge.__oaiChatGptBridgeLock = null;
  }
}

export function cleanChatGptReply(raw: string): string {
  return String(raw || "")
    .replace(/^\s*ChatGPT said:\s*/i, "")
    .trim();
}

export function hashChatGptTurns(turns: string[]): string {
  const normalized = turns
    .map((t) => cleanChatGptReply(t).replace(/\s+/g, " ").trim())
    .filter(Boolean);
  if (!normalized.length) return "";
  return createHash("sha256").update(normalized.join("\n---\n")).digest("hex").slice(0, 16);
}

async function callHub<T = any>(command: string, params: Record<string, unknown>, timeoutMs = 15000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${HUB_URL}/call`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ command, params }),
      cache: "no-store",
      signal: controller.signal,
    });
    const data = (await res.json()) as { ok?: boolean; result?: T; error?: string };
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || `Chrome hub ${command} failed (${res.status})`);
    }
    return data.result as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function getChatGptBridgeStatus(): Promise<{
  available: boolean;
  connected: boolean;
  version: string;
  busy: boolean;
  activeSessionId?: string;
  error?: string;
}> {
  const lock = getActiveBridgeLock();
  const bridgePath = resolveBridgePath();
  if (!bridgePath) {
    return {
      available: false,
      connected: false,
      version: "",
      busy: Boolean(lock),
      activeSessionId: lock?.sessionId,
      error: "mentor-bridge.cjs not found.",
    };
  }
  try {
    const res = await fetch(`${HUB_URL}/status`, { cache: "no-store" });
    if (!res.ok) {
      return {
        available: true,
        connected: false,
        version: "",
        busy: Boolean(lock),
        activeSessionId: lock?.sessionId,
        error: `Hub returned ${res.status}`,
      };
    }
    const data = (await res.json()) as { ok?: boolean; extensionConnected?: boolean; extensionVersion?: string };
    return {
      available: true,
      connected: Boolean(data?.ok && data?.extensionConnected),
      version: String(data?.extensionVersion || ""),
      busy: Boolean(lock),
      activeSessionId: lock?.sessionId,
    };
  } catch (error) {
    return {
      available: true,
      connected: false,
      version: "",
      busy: Boolean(lock),
      activeSessionId: lock?.sessionId,
      error: error instanceof Error ? error.message : "Chrome Hub not reachable",
    };
  }
}

export type ChatGptTabSnapshot = {
  alive: boolean;
  url: string;
  turns: string[];
  turnCount: number;
  transcriptHash: string;
};

export async function readChatGptTabState(tabId: number): Promise<ChatGptTabSnapshot> {
  if (!Number.isFinite(tabId) || tabId <= 0) {
    return { alive: false, url: "", turns: [], turnCount: 0, transcriptHash: "" };
  }
  try {
    const cdpRes = await callHub<{
      result?: {
        value?: { url?: string; turns?: string[] };
        result?: { value?: { url?: string; turns?: string[] } };
      };
    }>(
      "cdp",
      {
        tabId,
        method: "Runtime.evaluate",
        params: {
          returnByValue: true,
          expression: `(() => {
            const isStub = (s) => !s || (s.length < 48 && /^(?:thinking|thought for\\b|searching|pondering|analyzing|reasoning|looking up)/i.test(s));
            const root = document.querySelector("main, [role='main']") || document.body;
            const full = (root.innerText || "").replace(/\\r/g, "");
            const parts = full.split(/(?:^|\\n)\\s*ChatGPT said:\\s*/i);
            const turns = [];
            for (let i = 1; i < parts.length; i++) {
              let chunk = parts[i];
              chunk = chunk.split(/(?:^|\\n)\\s*You said:/i)[0];
              chunk = chunk.replace(/\\n?\\s*ChatGPT can make mistakes[\\s\\S]*$/i, "").trim();
              if (!isStub(chunk)) turns.push(chunk);
            }
            return { url: location.href || "", turns };
          })()`,
        },
      },
      10000
    );
    const val = cdpRes?.result?.result?.value ?? cdpRes?.result?.value;
    if (!val || !val.url || !val.url.includes("chatgpt.com")) {
      return { alive: false, url: val?.url || "", turns: [], turnCount: 0, transcriptHash: "" };
    }
    const turns = Array.isArray(val.turns) ? val.turns.filter(Boolean) : [];
    return {
      alive: true,
      url: val.url,
      turns,
      turnCount: turns.length,
      transcriptHash: hashChatGptTurns(turns),
    };
  } catch {
    return { alive: false, url: "", turns: [], turnCount: 0, transcriptHash: "" };
  }
}

export async function closeChatGptTab(tabId?: number): Promise<boolean> {
  if (!tabId || !Number.isFinite(tabId) || tabId <= 0) return false;
  try {
    await callHub(
      "close_page",
      {
        groupKey: ORCHESTRATOR_GROUP_KEY,
        pageId: tabId,
      },
      10000
    );
    return true;
  } catch {
    return false;
  }
}

export async function listOrchestratorTabIds(): Promise<number[]> {
  try {
    const res = await callHub<{ text?: string }>("list_pages", { groupKey: ORCHESTRATOR_GROUP_KEY }, 8000);
    const text = String(res?.text || "");
    const ids: number[] = [];
    const re = /pageId=(\d+)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      const id = Number(m[1]);
      if (Number.isFinite(id) && id > 0) ids.push(id);
    }
    return ids;
  } catch {
    return [];
  }
}

export async function closeOtherOrchestratorTabs(keepTabId?: number): Promise<number> {
  const ids = await listOrchestratorTabIds();
  let closed = 0;
  for (const id of ids) {
    if (keepTabId && id === keepTabId) continue;
    const ok = await closeChatGptTab(id);
    if (ok) closed += 1;
  }
  return closed;
}

export async function validateChatGptSessionTab(options: {
  tabId?: number;
  expectedUrl?: string;
  expectedHash?: string;
}): Promise<{
  valid: boolean;
  reason: string;
  snapshot?: ChatGptTabSnapshot;
}> {
  if (!options.tabId) {
    return { valid: false, reason: "no-tab" };
  }
  const snapshot = await readChatGptTabState(options.tabId);
  if (!snapshot.alive) {
    return { valid: false, reason: "tab-closed" };
  }
  if (options.expectedUrl && options.expectedUrl.includes("/c/")) {
    const expectedId = options.expectedUrl.split("/c/")[1]?.split(/[?#]/)[0];
    if (expectedId && !snapshot.url.includes(expectedId)) {
      return { valid: false, reason: "thread-url-mismatch", snapshot };
    }
  }
  if (options.expectedHash) {
    if (!snapshot.transcriptHash || snapshot.transcriptHash !== options.expectedHash) {
      return { valid: false, reason: "message-hash-mismatch", snapshot };
    }
  }
  return { valid: true, reason: "ok", snapshot };
}

export type AskChatGptResult = {
  reply: string;
  tabId?: number;
  threadUrl?: string;
  transcriptHash: string;
  turnCount: number;
};

export async function askChatGptViaChrome(options: {
  prompt: string;
  sessionKey: string;
  continueThread: boolean;
  timeoutMs?: number;
}): Promise<AskChatGptResult> {
  const bridgePath = resolveBridgePath();
  if (!bridgePath) {
    throw new Error("Cortex Chrome bridge (mentor-bridge.cjs) not found.");
  }

  const runner = `
const bridge = require(${JSON.stringify(bridgePath)});
let raw = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (c) => (raw += c));
process.stdin.on("end", async () => {
  try {
    const input = JSON.parse(raw);
    const st = await bridge.ensureHubRunning();
    if (!st || !st.ok || !st.extensionConnected) {
      throw new Error("Chrome bridge extension is not connected (127.0.0.1:${HUB_PORT}).");
    }
    const res = await bridge.sendPromptViaExtension("chatgpt", input.prompt, input.sessionKey, {
      continueThread: Boolean(input.continueThread),
      brother: false,
      skipTierLock: true,
      timeoutMs: input.timeoutMs || 120000,
      reloadAfterEmptyMs: 15000,
      groupKey: ${JSON.stringify(ORCHESTRATOR_GROUP_KEY)},
      groupTitle: ${JSON.stringify(ORCHESTRATOR_GROUP_TITLE)},
      groupColor: "blue",
    });
    if (!res || !res.ok || !res.reply || !res.reply.trim()) {
      throw new Error((res && res.error) || ("ChatGPT bridge failed (" + ((res && res.status) || "unknown") + ")"));
    }
    process.stdout.write(JSON.stringify({
      ok: true,
      reply: res.reply.trim(),
      tabId: res.tabId || null,
      threadUrl: res.threadUrl || "",
    }));
  } catch (err) {
    process.stdout.write(JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }));
    process.exitCode = 1;
  }
});
`;

  const rawResult = await new Promise<{ reply: string; tabId?: number; threadUrl?: string }>((resolve, reject) => {
    const child = spawn(process.execPath, ["-e", runner], {
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
      env: {
        ...process.env,
        CORTEX_CHROME_HUB_PORT: String(HUB_PORT),
        CORTEX_SESSION_KEY: options.sessionKey,
      },
    });

    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => (stdout += chunk));
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk: string) => (stderr += chunk));

    child.once("error", (err) => reject(err));
    child.once("close", () => {
      try {
        const parsed = JSON.parse(stdout.trim()) as {
          ok?: boolean;
          reply?: string;
          tabId?: number | null;
          threadUrl?: string;
          error?: string;
        };
        if (parsed.ok && typeof parsed.reply === "string") {
          resolve({
            reply: cleanChatGptReply(parsed.reply),
            tabId: typeof parsed.tabId === "number" ? parsed.tabId : undefined,
            threadUrl: parsed.threadUrl || undefined,
          });
          return;
        }
        reject(new Error(parsed.error || stderr.trim() || "ChatGPT Chrome bridge failed."));
      } catch {
        reject(new Error(stderr.trim() || stdout.trim() || "Invalid response from ChatGPT Chrome bridge."));
      }
    });

    child.stdin.end(JSON.stringify(options));
  });

  let transcriptHash = "";
  let turnCount = 1;
  let threadUrl = rawResult.threadUrl;

  if (rawResult.tabId) {
    const snap = await readChatGptTabState(rawResult.tabId);
    if (snap.alive) {
      transcriptHash = snap.transcriptHash;
      turnCount = snap.turnCount || 1;
      if (snap.url) threadUrl = snap.url;
    }
  }
  if (!transcriptHash) {
    transcriptHash = hashChatGptTurns([rawResult.reply]);
  }

  return {
    reply: rawResult.reply,
    tabId: rawResult.tabId,
    threadUrl,
    transcriptHash,
    turnCount,
  };
}

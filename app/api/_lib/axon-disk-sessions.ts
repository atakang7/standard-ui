// Chats stored on disk: scanning the session folders (with a short-lived
// cache), naming each agent's files, remembering which chat an agent has
// open, and a bounded cache of loaded session histories.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { ROOT } from "./axon-runtime-env";

export type DiskSessionMeta = {
  id: string;
  path: string;
  title: string;
  cwd: string;
  updatedAt: string;
  mtimeMs: number;
  messageCount: number;
};

const diskSessionCache = new Map<string, { mtimeMs: number; meta: DiskSessionMeta }>();
export const DISK_SCAN_TTL_MS = 5000;
let diskScanAt = 0;
let diskScanResult: DiskSessionMeta[] = [];
const MAX_SESSION_HISTORY_CACHE = 16;

export function invalidateDiskSessions() {
  diskScanAt = 0;
}

export function extractFirstUserText(messages: any[]): string {
  for (const item of messages) {
    if (item?.role !== "user") continue;
    const raw = typeof item.content === "string"
      ? item.content
      : Array.isArray(item.content)
        ? item.content.map((p: any) => (typeof p === "string" ? p : p?.text || "")).join(" ")
        : item.content?.text || "";
    const trimmed = String(raw || "").replace(/\s+/g, " ").trim();
    if (trimmed) return trimmed.slice(0, 72);
  }
  return "";
}

export function scanDiskSessions(force = false): DiskSessionMeta[] {
  const now = Date.now();
  if (!force && diskScanAt && now - diskScanAt < DISK_SCAN_TTL_MS) {
    return diskScanResult;
  }
  // The runtime pulls every machine's chats into <AXON_DATA_DIR>/sessions; scan there, not only ROOT.
  const dataDir = process.env.AXON_DATA_DIR || ROOT;
  const dirs = Array.from(new Set([path.join(ROOT, "workbench"), path.join(ROOT, "sessions"), path.join(dataDir, "sessions")].map((d) => path.resolve(d))));
  // A chat synced back from the shared database keeps its file name: list each name once, the newest copy.
  const byName = new Map<string, DiskSessionMeta>();
  const results = {
    push(meta: DiskSessionMeta) {
      const name = path.basename(meta.path).toLowerCase();
      const known = byName.get(name);
      if (!known || meta.mtimeMs > known.mtimeMs) byName.set(name, meta);
    },
  };

  const seenPaths = new Set<string>();
  for (const dir of dirs) {
    if (!existsSync(dir)) continue;
    let names: string[];
    try {
      names = readdirSync(dir);
    } catch {
      continue;
    }
    for (const name of names) {
      if (!name.endsWith(".json") || name.endsWith(".meta.json")) continue;
      const fullPath = path.resolve(dir, name);
      seenPaths.add(fullPath);
      let stat;
      try {
        stat = statSync(fullPath);
      } catch {
        continue;
      }
      if (!stat.isFile() || stat.size < 2) continue;

      const cached = diskSessionCache.get(fullPath);
      if (cached && cached.mtimeMs === stat.mtimeMs) {
        results.push(cached.meta);
        continue;
      }

      try {
        const parsed = JSON.parse(readFileSync(fullPath, "utf8")) as any;
        const msgs = Array.isArray(parsed?.messages) ? parsed.messages : [];
        const title =
          String(parsed?.title || "").trim() ||
          extractFirstUserText(msgs) ||
          "Untitled chat";
        const meta: DiskSessionMeta = {
          id: String(parsed?.id || fullPath),
          path: fullPath,
          title,
          cwd: String(parsed?.cwd || "").trim(),
          updatedAt: String(parsed?.updated_at || stat.mtime.toISOString()),
          mtimeMs: stat.mtimeMs,
          // A chat nobody wrote in still holds the system prompt, so only the user's messages count.
          messageCount: msgs.filter((item: any) => item?.role === "user").length,
        };
        diskSessionCache.set(fullPath, { mtimeMs: stat.mtimeMs, meta });
        results.push(meta);
      } catch {
        // ignore unreadable/corrupt json
      }
    }
  }

  for (const cachedPath of Array.from(diskSessionCache.keys())) {
    if (!seenPaths.has(cachedPath)) diskSessionCache.delete(cachedPath);
  }
  diskScanResult = Array.from(byName.values());
  diskScanAt = now;
  return diskScanResult;
}

/** Names an agent's files: the project's main Axon has its plain id, every other thread adds its own. */
export const fileBase = (projectId: string, agentId: string) => (agentId === "main" ? projectId : `${projectId}#${agentId}`);
export const sameFile = (a: string, b: string) => {
  const key = (file: string) => (process.platform === "win32" ? path.resolve(file).toLowerCase() : path.resolve(file));
  return Boolean(a && b) && key(a) === key(b);
};

/** Which chat an agent has open, kept on disk so a server restart (every update) returns to it. */
export const openFile = (base: string) => path.join(ROOT, "agents", `${base}.open`);
export function rememberOpen(base: string, sessionPath: string) {
  mkdirSync(path.join(ROOT, "agents"), { recursive: true });
  writeFileSync(openFile(base), sessionPath);
}

/** The chat the agent had open, else its own chat written to last. */
export function lastSession(base: string): string {
  try {
    const open = readFileSync(openFile(base), "utf8").trim();
    if (open && existsSync(open)) return open;
  } catch {
    // never switched chats
  }
  const folder = path.join(ROOT, "workbench");
  let last = path.join(folder, `${base}.json`);
  let newest = 0;
  const own = new RegExp(`^${base}(?:-[0-9a-f]{12})?\\.json$`);
  try {
    for (const name of readdirSync(folder)) {
      if (!own.test(name)) continue;
      const file = path.join(folder, name);
      const written = statSync(file).mtimeMs;
      if (written > newest) [last, newest] = [file, written];
    }
  } catch {
    // no chats yet
  }
  return last;
}

export const sessionHistoryCache = new Map<string, { mtimeMs: number; size: number; title?: string; messages: any[] }>();
export function putSessionHistoryCache(key: string, entry: { mtimeMs: number; size: number; title?: string; messages: any[] }) {
  sessionHistoryCache.delete(key);
  sessionHistoryCache.set(key, entry);
  while (sessionHistoryCache.size > MAX_SESSION_HISTORY_CACHE) {
    const oldest = sessionHistoryCache.keys().next().value;
    if (oldest) sessionHistoryCache.delete(oldest);
    else break;
  }
}

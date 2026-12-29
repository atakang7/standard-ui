import { createHash } from "node:crypto";
import { imagePreview, producedFiles, toolImage, type ToolImage } from "./axon-files";
import { openRouterKey } from "./openrouter";
import { axonSessionHistory } from "./axon-ui-updater";
import { execFile, spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";

type RuntimeMessage = Record<string, any>;
type Pending = { resolve: (value: RuntimeMessage) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> };

const ROOT = path.resolve(process.cwd(), ".standard-ui", "axon");
const IDLE_CLOSE_MS = 5 * 60_000;
const LOCAL_BINARY = path.join(ROOT, "bin", process.platform === "win32" ? "axon.exe" : "axon");

/** setup-axon's local build when present (dev), else `axon` on PATH (the Docker image installs it there). */
/** With no Axon config (e.g. a fresh container), start on OpenRouter; the picker switches models afterwards. */
function modelDefaults(): Record<string, string> {
  ensureAxonCredentials();
  const config = path.join(homedir(), ".config", "cortex", "config.yaml");
  if (process.env.LLM_MODEL || existsSync(config)) return {};
  return { LLM_PROVIDER: process.env.LLM_PROVIDER || "openrouter", LLM_MODEL: "deepseek/deepseek-v3.2" };
}

/**
 * Axon refuses to start without ~/.config/axon/.env and axon.yaml. In a fresh container (or a fresh
 * volume) write the key from the shared secret and seed the config from the image's example copy.
 */
function ensureAxonCredentials() {
  const dir = path.join(homedir(), ".config", "axon");
  mkdirSync(dir, { recursive: true });
  const envFile = path.join(dir, ".env");
  const key = openRouterKey();
  if (key && !existsSync(envFile)) writeFileSync(envFile, `OPENROUTER_API_KEY=${key}\n`, { mode: 0o600 });
  const yaml = path.join(dir, "axon.yaml");
  const example = process.env.AXON_EXAMPLE_CONFIG || "/app/axon.example.yaml";
  if (!existsSync(yaml) && existsSync(example)) writeFileSync(yaml, readFileSync(example));
}

function axonBinary() {
  return process.env.AXON_COMMAND?.trim() || (existsSync(LOCAL_BINARY) ? LOCAL_BINARY : "axon");
}

function isInside(parent: string, candidate: string) {
  const resolvedParent = path.resolve(parent);
  const resolvedCandidate = path.resolve(candidate);
  const relative = process.platform === "win32"
    ? path.relative(resolvedParent.toLowerCase(), resolvedCandidate.toLowerCase())
    : path.relative(resolvedParent, resolvedCandidate);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

function uid(prefix: string) {
  return `${prefix}-${Date.now()}-${randomBytes(3).toString("hex")}`;
}

function safeFileName(value: unknown) {
  return path.basename(String(value || "attachment")).replace(/[^a-zA-Z0-9._-]+/g, "-").slice(-120) || "attachment";
}

function launch(command: string, args: string[], cwd: string) {
  const child = spawn(command, args, { cwd, detached: true, stdio: "ignore", windowsHide: true });
  child.unref();
}

function tool(raw: any) {
  return {
    id: raw?.ID || raw?.id || uid("tool"),
    name: raw?.Name || raw?.name || "tool",
    args: raw?.Args ?? raw?.args ?? "",
    result: raw?.Result ?? raw?.result ?? "",
  };
}

/** Tools whose output only lists or quotes file names. */
const READ_ONLY = new Set(["read", "read_file", "search", "grep", "glob", "view_image", "todo_write", "explore", "brother", "council"]);

/** A call's arguments as plain text, so escaped quotes do not hide a path. */
function argText(args: unknown): string {
  try {
    const parsed = typeof args === "string" ? JSON.parse(args) : args;
    return Object.values((parsed as Record<string, unknown>) || {}).filter((value) => typeof value === "string").join("\n");
  } catch {
    return String(args || "");
  }
}

function toolPath(args: unknown): string {
  try {
    const parsed = (typeof args === "string" ? JSON.parse(args) : args) as { path?: unknown } | null;
    return String(parsed?.path || "");
  } catch {
    return "";
  }
}

function normalizeUsage(usage: any = {}) {
  return {
    prompt: usage.PromptTokens ?? usage.prompt_tokens ?? usage.prompt ?? 0,
    completion: usage.CompletionTokens ?? usage.completion_tokens ?? usage.completion ?? 0,
    cost: usage.Cost ?? usage.cost ?? 0,
    cached: usage.CachedTokens ?? usage.cached_tokens ?? usage.cached ?? 0,
  };
}

// An event carries one call's usage; the session total is their sum.
function addUsage(total: any = {}, event: any = {}) {
  const call = normalizeUsage(event);
  return {
    ...total,
    prompt: (total.prompt || 0) + call.prompt,
    completion: (total.completion || 0) + call.completion,
    cost: (total.cost || 0) + call.cost,
    cached: (total.cached || 0) + call.cached,
    requests: (total.requests || 0) + 1,
    lastPrompt: call.prompt,
    lastCompletion: call.completion,
  };
}

type DiskSessionMeta = {
  id: string;
  path: string;
  title: string;
  cwd: string;
  updatedAt: string;
  mtimeMs: number;
  messageCount: number;
};

const diskSessionCache = new Map<string, { mtimeMs: number; meta: DiskSessionMeta }>();
const DISK_SCAN_TTL_MS = 5000;
let diskScanAt = 0;
let diskScanResult: DiskSessionMeta[] = [];

const MAX_SESSION_HISTORY_CACHE = 16;
const MAX_PREVIEW_ENTRIES = 48;
const MAX_PREVIEW_BYTES = 32 * 1024 * 1024;
const MAX_EVENTS = 300;

function invalidateDiskSessions() {
  diskScanAt = 0;
}

function extractFirstUserText(messages: any[]): string {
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

function scanDiskSessions(force = false): DiskSessionMeta[] {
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
const fileBase = (projectId: string, agentId: string) => (agentId === "main" ? projectId : `${projectId}#${agentId}`);
const sameFile = (a: string, b: string) => {
  const key = (file: string) => (process.platform === "win32" ? path.resolve(file).toLowerCase() : path.resolve(file));
  return Boolean(a && b) && key(a) === key(b);
};

/** Which chat an agent has open, kept on disk so a server restart (every update) returns to it. */
const openFile = (base: string) => path.join(ROOT, "agents", `${base}.open`);
function rememberOpen(base: string, sessionPath: string) {
  mkdirSync(path.join(ROOT, "agents"), { recursive: true });
  writeFileSync(openFile(base), sessionPath);
}

/** The chat the agent had open, else its own chat written to last. */
function lastSession(base: string): string {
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

/** A chat of this agent nobody has written in yet, if there is one. */
function emptySession(base: string, cwd: string): string {
  const own = new RegExp(`^${base}(?:-[0-9a-f]{12})?\\.json$`);
  const folder = path.resolve(ROOT, "workbench");
  return scanDiskSessions().find((item) =>
    item.messageCount === 0 && path.dirname(item.path) === folder && own.test(path.basename(item.path)) && !agentShowing(item.path) && path.resolve(item.cwd || cwd) === path.resolve(cwd),
  )?.path || "";
}

const sessionHistoryCache = new Map<string, { mtimeMs: number; size: number; title?: string; messages: any[] }>();
function putSessionHistoryCache(key: string, entry: { mtimeMs: number; size: number; title?: string; messages: any[] }) {
  sessionHistoryCache.delete(key);
  sessionHistoryCache.set(key, entry);
  while (sessionHistoryCache.size > MAX_SESSION_HISTORY_CACHE) {
    const oldest = sessionHistoryCache.keys().next().value;
    if (oldest) sessionHistoryCache.delete(oldest);
    else break;
  }
}

/** Axon reports every message that changed files as a goal with one automatic "check". Only criteria someone recorded make it a goal that was set. */
function setGoal(goal: any) {
  return goal?.criteria?.some((c: any) => c?.id !== "check") ? goal : null;
}

class AxonWorkspaceRuntime {
  child: ChildProcessWithoutNullStreams | null = null;
  private ready = false;
  private starting: Promise<void> | null = null;
  private warmRetryAt = 0;
  private rl: ReturnType<typeof createInterface> | null = null;
  private resolveStart: (() => void) | null = null;
  private rejectStart: ((error: Error) => void) | null = null;
  private pending = new Map<string, Pending>();
  private sequence = 0;
  private activeAssistantId = "";
  private reply = 0;
  private mode: "default" | "agile" = "default";
  private runtimeState: any = {};
  private hasCompletedTurn = false;
  /** A turn ended and no visible page has asked for this chat since. */
  private unread = false;
  private stderr = "";
  private revision = 0;
  private messages: any[] = [];
  private events: any[] = [];
  private cachedSessions: any[] | null = null;
  private cachedSessionsAt = 0;
  private openedFiles = new Set<string>();
  private meta: any;
  private readonly base: string;
  private readonly idleTimer: ReturnType<typeof setInterval>;

  constructor(readonly projectId: string, private cwd: string, private readonly projectRoot = cwd, readonly agentId = "main") {
    this.base = fileBase(projectId, agentId);
    this.meta = { status: "Ready", cwd, sessions: [], providers: {}, edits: [], usage: {} };
    // Show the session the agent will resume before its process starts.
    this.meta.sessionPath = lastSession(this.base);
    try { this.loadSessionHistory(); } catch { this.messages = []; }
    // An agent idle for 5 minutes is closed; the next message starts it again.
    this.idleTimer = setInterval(() => {
      if (this.child && !this.runtimeState?.busy && Date.now() - this.lastActive > IDLE_CLOSE_MS) this.close();
    }, 30_000);
    this.idleTimer.unref?.();
  }

  get sessionPath(): string {
    return this.meta.sessionPath || "";
  }

  get isEmpty(): boolean {
    return !this.messages.length;
  }

  /** The chat's title, or its first words until Axon has named it. */
  get title(): string {
    const named = String(this.meta.sessionTitle || "").trim();
    if (named && named !== "New chat") return named;
    return extractFirstUserText(this.messages) || "New chat";
  }

  get isBusy(): boolean {
    return !!this.runtimeState?.busy;
  }

  get isAlive(): boolean {
    return Boolean(this.child && this.child.exitCode === null && !this.child.killed);
  }

  get status(): "idle" | "working" | "done" {
    if (this.runtimeState?.busy) return "working";
    if (this.hasCompletedTurn) return "done";
    return "idle";
  }

  /** The status as a notification: "done" only until someone has looked. */
  get notice(): "idle" | "working" | "done" {
    return this.status === "done" && !this.unread ? "idle" : this.status;
  }

  markSeen() {
    this.unread = false;
  }

  private projectSessions() {
    const seen = new Set<string>();
    const activePath = this.meta.sessionPath ? path.resolve(this.meta.sessionPath) : "";
    const activeKey = process.platform === "win32" ? activePath.toLowerCase() : activePath;
    const list: Array<{
      id: string;
      path: string;
      title: string;
      cwd: string;
      current: boolean;
      updatedAt: string;
      sortMs: number;
    }> = [];

    const addItem = (item: {
      id: string;
      path: string;
      title: string;
      cwd: string;
      updatedAt: string;
      sortMs: number;
      messageCount?: number;
      current?: boolean;
    }) => {
      // One row per file name: a synced copy of a chat shares its name, and the open chat keeps its own path.
      const name = path.basename(item.path).toLowerCase();
      const isCurrent = activeKey ? name === path.basename(activeKey).toLowerCase() : Boolean(item.current);
      const resolvedPath = isCurrent && activePath ? activePath : path.resolve(item.path);
      const key = name;
      if (!isCurrent && item.messageCount === 0) return;
      if (seen.has(key)) return;
      seen.add(key);
      list.push({
        id: item.id || resolvedPath,
        path: resolvedPath,
        title: item.title || "Untitled chat",
        cwd: item.cwd,
        current: isCurrent,
        updatedAt: item.updatedAt,
        sortMs: item.sortMs,
      });
    };

    for (const disk of scanDiskSessions()) {
      addItem({
        id: disk.id,
        path: disk.path,
        title: disk.title,
        cwd: disk.cwd,
        updatedAt: disk.updatedAt,
        sortMs: disk.mtimeMs,
        messageCount: disk.messageCount,
      });
    }

    for (const item of this.meta.sessions || []) {
      const rawPath = String(item?.path || "").trim();
      if (!rawPath || rawPath.endsWith(".meta.json")) continue;
      const updatedAt = String(item.updated_at || item.started_at || "");
      const parsedMs = updatedAt ? Date.parse(updatedAt) : 0;
      addItem({
        id: String(item.id || rawPath),
        path: rawPath,
        title: String(item.title || "").trim() || "Untitled chat",
        cwd: String(item.cwd || "").trim(),
        updatedAt,
        sortMs: Number.isFinite(parsedMs) ? parsedMs : 0,
        messageCount: typeof item.turn === "number" ? item.turn : undefined,
        current: Boolean(item.current),
      });
    }

    list.sort((a, b) => b.sortMs - a.sortMs);
    return list.map(({ sortMs: _sortMs, ...rest }) => rest);
  }

  /** Messages are only ever appended to or changed at the end, unless a chat is swapped in: this names that list. */
  get historyKey(): string {
    return `${this.meta.sessionPath || ""}|${this.messages[0]?.id || ""}`;
  }

  /**
   * What a page holding revision `since` and `have` messages of history `key` lacks:
   * nothing if it is current, else only the messages from its last one on.
   */
  snapshot(since = -1, have = 0, key = "") {
    if (since === this.revision) return { revision: this.revision };
    const incremental = Boolean(key && key === this.historyKey && have > 0 && have <= this.messages.length);
    const from = incremental ? have - 1 : 0;
    const activeId = this.activeAssistantId;
    const slim = (m: any) => (m && m.id === activeId ? slimMessage(m) : slimMessageCached(m));
    const messages = incremental ? this.messages.slice(from).map(slim) : this.messages.map(slim);
    const now = Date.now();
    // Reuse recent session list during active streaming instead of rebuilding 150 entries on every 150ms poll.
    if (!this.cachedSessions || (!this.runtimeState.busy && now - this.cachedSessionsAt > DISK_SCAN_TTL_MS)) {
      this.cachedSessions = this.projectSessions().slice(0, SESSION_LIST_LIMIT).map((s) => ({
        id: s.id,
        path: s.path,
        title: s.title,
        cwd: s.cwd,
        current: s.current,
        updated_at: s.updatedAt,
      }));
      this.cachedSessionsAt = now;
    }
    const mergedMeta = {
      ...this.meta,
      edits: (this.meta.edits || []).map((e: any) => ({ path: e?.Path || e?.path || "" })),
      sessions: this.cachedSessions,
    };
    const state: any = {
      messages,
      ...(incremental ? { messagesFrom: from } : {}),
      busy: Boolean(this.runtimeState.busy),
      meta: mergedMeta,
      events: this.events,
    };
    return { revision: this.revision, historyKey: this.historyKey, state };
  }

  private lastActive = Date.now();

  private changed() {
    this.revision += 1;
    this.lastActive = Date.now();
  }

  private applyState(state: any = {}) {
    this.runtimeState = state;
    const session = state.session || {};
    const sessions = [...(state.session_items || [])];
    if (session.path && !sessions.some((item: any) => item.path === session.path)) sessions.unshift({ ...session, current: true });
    this.meta = {
      ...this.meta,
      status: state.busy ? this.meta.status || "Working" : "Ready",
      provider: state.provider || "",
      model: state.model || "",
      prunerProvider: state.pruner_provider || "",
      pruner: state.pruner_model || "",
      explorerProvider: state.explorer_provider || "",
      explorer: state.explorer_model || "",
      explorerModels: state.explorer_models || [],
      pruneMode: state.prune_mode || "moderate",
      reasoningEffort: state.reasoning_effort || "",
      excludeReasoning: Boolean(state.exclude_reasoning),
      webSearch: Boolean(state.web_search),
      verbosity: state.verbosity || "",
      temperature: typeof state.temperature === "number" ? state.temperature : null,
      providerSort: state.provider_sort || "",
      providerZdr: Boolean(state.provider_zdr),
      middleOut: Boolean(state.middle_out),
      checkpointTokens: state.checkpoint_tokens || 0,
      contextLimit: typeof state.context_limit === "number" ? state.context_limit : 100000,
      checkpoints: state.checkpoints || 0,
      providers: state.providers || {},
      favorites: state.favorites || [],
      route: state.route || "",
      routeChosen: state.route_chosen === true,
      openrouter: Boolean(state.openrouter),
      vision: Boolean(state.vision),
      browser: Boolean(state.browser),
      browserAvailable: state.browser_available !== false,
      mentor: Boolean(state.mentor),
      mentorSite: state.mentor_site || "chatgpt",
      maximizer: Boolean(state.maximizer),
      mentorAvailable: state.mentor_available !== false,
      agile: this.mode === "agile",
      sessionId: session.id || "",
      sessionPath: session.path || "",
      sessionTitle: session.title || "New chat",
      cwd: session.cwd || this.cwd,
      turn: session.turn || 0,
      messageCount: session.messages || 0,
      edits: session.edits || [],
      task: session.task || null,
      sessions,
      usage: state.usage ? { ...(session.path === this.meta.sessionPath ? { lastPrompt: this.meta.usage?.lastPrompt || 0, lastCompletion: this.meta.usage?.lastCompletion || 0 } : {}), ...state.usage } : this.meta.usage || {},
      goal: setGoal(state.goal),
      error: "",
    };
    this.changed();
  }

  private loadSessionHistory() {
    const sessionPath = this.meta.sessionPath;
    if (!sessionPath || !existsSync(sessionPath)) { this.messages = []; return; }
    try {
      const st = statSync(sessionPath);
      const hit = sessionHistoryCache.get(sessionPath);
      if (hit && hit.mtimeMs === st.mtimeMs && hit.size === st.size) {
        if (hit.title) this.meta.sessionTitle = hit.title;
        this.messages = hit.messages;
        return;
      }
      const session = JSON.parse(readFileSync(sessionPath, "utf8"));
      if (session.title) this.meta.sessionTitle = session.title;
      const shared = axonSessionHistory();
      if (shared) {
        const msgs = shared.readSessionHistory(sessionPath).messages || [];
        this.messages = msgs;
        putSessionHistoryCache(sessionPath, { mtimeMs: st.mtimeMs, size: st.size, title: session.title, messages: msgs });
        return;
      }
      const text = (c: any): string => typeof c === "string"
        ? c
        : Array.isArray(c) ? c.map((part: any) => typeof part === "string" ? part : part?.text || "").join("") : c?.text || "";
      const since = Date.parse(session.started_at || "");
      const out: any[] = [];
      const calls = new Map<string, any>();
      let assistant: any;
      let reply = 0;
      (session.messages || []).forEach((item: any, index: number) => {
        if (item.role === "user") {
          out.push({ id: item.id || `history-${index}`, role: "user", content: text(item.content), events: [], status: "done", createdAt: session.started_at || "" });
          assistant = undefined;
          return;
        }
        if (item.role === "assistant") {
          // One block per turn: each model reply adds its text and tool calls to it.
          if (!assistant) {
            assistant = { id: item.id || `history-${index}`, role: "assistant", content: "", events: [], status: "done", createdAt: session.started_at || "" };
            out.push(assistant);
          }
          reply++;
          if (assistant.content) {
            assistant.events.push({ id: `text-${index}`, kind: "text", reply: reply - 1, text: assistant.content });
            assistant.content = "";
          }
          const content = text(item.content);
          const toolCalls = item.tool_calls || [];
          if (content && toolCalls.length) assistant.events.push({ id: `text-${index}-b`, kind: "text", reply, text: content });
          else if (content) assistant.content = content;
          toolCalls.forEach((call: any, i: number) => {
            const event = { id: call.id || `tool-${index}-${i}`, kind: "tool", reply, name: call.function?.name || call.name || "tool", args: call.function?.arguments || call.arguments || "", result: "", status: "done" };
            assistant.events.push(event);
            if (call.id) calls.set(call.id, event);
          });
          // The session log has no cards: show again what the answer names, if this session made it.
          const files = content && since ? producedFiles(content, this.cwd, since) : [];
          if (files.length) assistant.events.push({ id: `files-${index}`, kind: "text", reply, text: "", files });
          return;
        }
        if (item.role === "tool") {
          const event = calls.get(item.tool_call_id);
          if (event) {
            event.result = text(item.content);
            event.status = item.tool_failed ? "error" : "done";
          }
        }
      });
      this.messages = out;
    } catch {
      this.messages = [];
    }
  }

  /** Puts new files on a tool call, once each per answer. */
  private attach(assistant: any, item: any, text: string, since: number) {
    const known = new Set((assistant.events || []).flatMap((entry: any) => (entry.files || []).map((file: any) => file.path)));
    const added = producedFiles(text, this.meta.cwd || this.cwd, since).filter((file) => !known.has(file.path));
    if (added.length) item.files = [...(item.files || []), ...added];
  }

  private attachImage(item: any, file: string) {
    const image = toolImage(file, this.meta.cwd || this.cwd);
    if (!image || (item.images || []).some((known: ToolImage) => known.key === image.key)) return;
    item.images = [...(item.images || []), image];
  }

  /** True for a file this chat shows or explicitly opened; only those may be downloaded. */
  shows(file: string): boolean {
    if (this.openedFiles.has(path.resolve(file))) return true;
    // Pictures sync pulled from other machines: named by their hash, nothing else lives there.
    const synced = path.join(process.env.AXON_DATA_DIR || ROOT, "images") + path.sep;
    if (path.resolve(file).startsWith(synced) && /\.(?:jpe?g|png|webp)$/i.test(file)) return true;
    return this.messages.some((message) => (message.events || []).some((entry: any) =>
      [...(entry.files || []), ...(entry.images || [])].some((known: any) => known.path === file)) || (message.attachments || []).some((known: any) => known.path === file));
  }

  private handleEvent(event: any) {
    this.events.push(slimEvent(event));
    if (this.events.length > MAX_EVENTS) this.events = this.events.slice(-MAX_EVENTS);
    const assistant = this.messages.find((item) => item.id === this.activeAssistantId);
    if (assistant) slimMessageCache.delete(assistant);
    const kind = event.kind;
    if (kind === "token" && assistant) {
      assistant.content += event.text || "";
      this.meta.status = "Writing response";
    } else if (kind === "reasoning" && assistant) {
      const list = assistant.events || (assistant.events = []);
      let item = list.find((entry: any) => entry.kind === "thinking" && entry.reply === this.reply);
      if (!item) { item = { id: uid("thinking"), kind: "thinking", reply: this.reply, text: "" }; list.push(item); }
      item.text += event.text || "";
      this.meta.status = "Reasoning";
    } else if ((kind === "tool_call" || kind === "tool_result" || kind === "tool_error") && assistant) {
      const normalized = tool(event.tool);
      const list = assistant.events || (assistant.events = []);
      let item = list.find((entry: any) => entry.kind === "tool" && entry.id === normalized.id);
      if (!item) {
        if (assistant.content) {
          list.push({ id: uid("text"), kind: "text", reply: this.reply, text: assistant.content });
          assistant.content = "";
        }
        item = { ...normalized, kind: "tool", reply: this.reply, status: "running", startedAt: Date.now() };
        list.push(item);
      }
      if (kind !== "tool_call" && item.startedAt) item.ms = Date.now() - item.startedAt;
      if (normalized.name && normalized.name !== "tool") item.name = normalized.name;
      if (normalized.args) item.args = normalized.args;
      if (item.name === "view_image") this.attachImage(item, toolPath(item.args));
      if (kind === "tool_result") {
        item.status = "done";
        item.result = normalized.result;
        for (const match of Array.from(String(item.result).matchAll(/\[screenshot saved to ([^\]]+)\]/g))) this.attachImage(item, match[1].trim());
        if (!READ_ONLY.has(item.name)) this.attach(assistant, item, `${argText(item.args)}\n${item.result}`, (item.startedAt || Date.now()) - 1000);
      }
      if (kind === "tool_error") { item.status = "error"; item.result = event.error || normalized.result || "Tool failed"; }
      this.meta.status = kind === "tool_call" ? `Running ${item.name}` : `Finished ${item.name}`;
    } else if (kind === "tool_progress" && assistant) {
      const normalized = tool(event.tool);
      const item = assistant.events?.find((entry: any) => entry.kind === "tool" && entry.id === normalized.id);
      if (item && event.text) item.steps = [...(item.steps || []), event.text].slice(-200);
    } else if (kind === "assistant_end" && assistant) {
      if (event.text) assistant.content = event.text;
      assistant.status = "done";
    } else if (kind === "api_call") {
      this.reply += 1;
      this.meta.status = "Waiting for model";
    } else if (kind === "usage") {
      this.meta.usage = addUsage(this.meta.usage, event.usage || {});
    } else if (kind === "error") {
      // During a turn it belongs to that turn, otherwise to the chat.
      const text = event.error || event.err || event.text || "Something went wrong.";
      if (assistant) assistant.notice = text;
      else this.meta.error = text;
    } else if (kind === "turn_start") {
      this.meta.status = "Working";
    }
    this.changed();
  }

  private handleLine(line: string) {
    let message: RuntimeMessage;
    try { message = JSON.parse(line); } catch { return; }
    if (message.type === "ready") {
      this.ready = true;
      const pendingTurn = this.activeAssistantId ? this.messages.slice(-2) : null;
      this.applyState(message.state);
      this.loadSessionHistory();
      if (pendingTurn && pendingTurn.some((m) => m?.id === this.activeAssistantId)) {
        const ids = new Set(this.messages.map((m) => m?.id));
        for (const item of pendingTurn) {
          if (item && !ids.has(item.id)) this.messages.push(item);
        }
        this.runtimeState.busy = true;
      }
      this.changed();
      this.resolveStart?.();
      this.resolveStart = null;
      this.rejectStart = null;
      return;
    }
    if (message.type === "event") { this.handleEvent(message.event || {}); return; }
    if (message.type === "response") {
      if (message.state) this.applyState(message.state);
      const pending = this.pending.get(String(message.id));
      if (!pending) return;
      this.pending.delete(String(message.id));
      clearTimeout(pending.timer);
      message.ok === false ? pending.reject(new Error(message.error || "Axon command failed.")) : pending.resolve(message);
      return;
    }
    if (message.type === "turn_complete") {
      if (message.state) this.applyState(message.state);
      const assistant = this.messages.find((item) => item.id === this.activeAssistantId);
      if (assistant) {
        assistant.status = message.ok || message.interrupted ? "done" : "failed";
        const calls = (assistant.events || []).filter((entry: any) => entry.kind === "tool");
        // The answer names what it hands over; any file written in this turn counts.
        if (calls.length) this.attach(assistant, calls[calls.length - 1], assistant.content, Date.parse(assistant.createdAt) - 1000);
        if (message.error) assistant.notice = message.error;
        else if (message.ok) delete assistant.notice;
        if (message.interrupted) assistant.notice = "Stopped";
        slimMessageCache.delete(assistant);
      }
      this.activeAssistantId = "";
      this.runtimeState.busy = false;
      this.hasCompletedTurn = true;
      this.unread = true;
      this.meta.status = message.error ? "Failed" : "Ready";
      this.cachedSessions = null;
      invalidateDiskSessions();
      this.changed();
    }
  }

  /** Background warm on GET: respects backoff and avoids hammering lockfiles during pod rollouts. */
  warm() {
    if (this.isAlive || this.starting || Date.now() < this.warmRetryAt) return;
    void this.start().catch(() => undefined);
  }

  async start() {
    if (this.child && this.ready) return;
    if (this.starting) return this.starting;
    this.stderr = "";
    const command = axonBinary();
    if (!this.meta.axonVersion) {
      execFile(command, ["--version"], { windowsHide: true, timeout: 5000 }, (err, out) => {
        const v = !err && /\bv\d+\.\d+\.\d+\S*/.exec(String(out));
        if (v && this.meta.axonVersion !== v[0]) { this.meta.axonVersion = v[0]; this.changed(); }
      });
    }
    const isPathCommand = path.isAbsolute(command) || command.includes("/") || command.includes("\\");
    if (isPathCommand && !existsSync(command)) {
      const missing = new Error(`Axon isn't installed at ${command}.`);
      this.fail(missing);
      throw missing;
    }
    this.starting = new Promise<void>((resolve, reject) => { this.resolveStart = resolve; this.rejectStart = reject; });
    const sessionPath = this.meta.sessionPath || path.join(ROOT, "workbench", `${this.base}.json`);
    const args = ["-stdio", ...(this.mode === "agile" ? ["-mode", "agile"] : [])];
    const child = spawn(command, args, {
      cwd: this.cwd,
      env: { ...process.env, ...modelDefaults(), OPENROUTER_API_KEY: openRouterKey(), AXON_DATA_DIR: process.env.AXON_DATA_DIR || ROOT, AXON_SESSION_PATH: sessionPath },
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
    });
    this.child = child;
    this.ready = false;
    this.rl?.close();
    this.rl = createInterface({ input: child.stdout, crlfDelay: Infinity });
    this.rl.on("line", (line) => this.handleLine(line));
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk: string) => {
      this.stderr = `${this.stderr}${chunk}`.slice(-4000);
      for (const line of chunk.split(/\r?\n/)) {
        const match = line.trim().match(/^cortex:\s*trace:\s*(.+)$/);
        if (match) this.meta.tracePath = match[1].trim();
      }
    });
    child.once("error", (error) => { if (child === this.child) this.fail(error); });
    child.once("exit", (code) => { if (child === this.child) this.fail(new Error(`Axon stopped (${code ?? "unknown"}). ${this.stderr.trim()}`)); });
    const timeout = setTimeout(() => this.fail(new Error("Axon did not become ready within 30 seconds.")), 30000);
    try { await this.starting; this.warmRetryAt = 0; } finally { clearTimeout(timeout); this.starting = null; }
  }

  private fail(error: Error) {
    this.rl?.close();
    this.rl = null;
    this.ready = false;
    this.child = null;
    const isLock = /session is in use by another axon/i.test(error.message);
    this.warmRetryAt = Date.now() + (isLock ? 15_000 : 30_000);
    this.meta.error = isLock ? "Session lock held by previous rollout — retrying automatically…" : error.message;
    this.meta.status = isLock ? "Waiting for lock" : "Unavailable";
    this.rejectStart?.(error);
    this.resolveStart = null;
    this.rejectStart = null;
    for (const item of Array.from(this.pending.values())) { clearTimeout(item.timer); item.reject(error); }
    this.pending.clear();
    // Axon went away in the middle of an answer: end that turn, or it would look busy forever.
    const cut = this.messages.find((item) => item.id === this.activeAssistantId);
    if (cut && this.runtimeState.busy) {
      cut.status = "failed";
      cut.notice = error.message;
      slimMessageCache.delete(cut);
      this.activeAssistantId = "";
      this.runtimeState.busy = false;
    }
    this.changed();
  }

  private async command(type: string, payload: Record<string, unknown> = {}) {
    await this.start();
    const id = `cmd-${++this.sequence}`;
    return new Promise<RuntimeMessage>((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`Axon did not acknowledge ${type}.`)); }, 30000);
      this.pending.set(id, { resolve, reject, timer });
      this.child!.stdin.write(`${JSON.stringify({ id, type, ...payload })}\n`);
    });
  }

  private async restart() {
    this.child?.kill();
    this.child = null;
    this.ready = false;
    await this.start();
  }

  close() {
    this.rl?.close();
    this.rl = null;
    this.child?.kill();
    this.child = null;
    this.ready = false;
    this.events = [];
    this.cachedSessions = null;
    this.stderr = "";
  }

  /** Closes for good: the agent is removed, not only idle. */
  dispose() {
    clearInterval(this.idleTimer);
    this.close();
    rmSync(openFile(this.base), { force: true });
  }

  private resolveOpenablePath(target: unknown, message: string, allowedRoot?: string): string {
    const raw = String(target || "");
    const resolved = raw ? path.resolve(this.cwd, raw) : "";
    if (!raw || !existsSync(resolved)) throw new Error(message);
    if (allowedRoot && !isInside(allowedRoot, resolved)) throw new Error("That file is outside the selected project.");
    this.openedFiles.add(resolved);
    return resolved;
  }

  private openTerminal() {
    const command = axonBinary();
    if (process.platform === "win32") {
      const child = spawn("powershell.exe", ["-NoExit", "-Command", "& $args[0]", command], {
        cwd: this.cwd, detached: true, stdio: "ignore", windowsHide: false,
        env: { ...process.env, ...modelDefaults(), OPENROUTER_API_KEY: openRouterKey(), AXON_DATA_DIR: process.env.AXON_DATA_DIR || ROOT, AXON_SESSION_PATH: this.meta.sessionPath || "" },
      });
      child.unref();
      return;
    }
    const terminal = process.env.TERMINAL;
    if (!terminal) throw new Error("Set TERMINAL to open Axon in a terminal window.");
    launch(terminal, ["-e", command], this.cwd);
  }

  async receive(message: any) {
    this.lastActive = Date.now();
    const hostMessages: any[] = [];
    const type = String(message?.type || "");
    if (type === "ready") return hostMessages; // the agent starts on the first command, not on page open
    if (type === "ask") {
      const text = String(message.prompt || "").trim();
      const images = Array.isArray(message.images) ? message.images.map((item: unknown) => String(item || "")).filter(Boolean) : [];
      const files = Array.isArray(message.files) ? message.files.map((item: unknown) => String(item || "")).filter(Boolean) : [];
      if ((!text && !images.length && !files.length) || this.runtimeState.busy) return hostMessages;
      const attachments = [
        ...images.map((item: string) => ({ path: item, name: path.basename(item), kind: "image" })),
        ...files.map((item: string) => ({ path: item, name: path.basename(item), kind: "file" })),
      ];
      // Trying again takes the place of an attempt that got no answer.
      const [asked, failed] = this.messages.slice(-2);
      if (message.retry && failed?.status === "failed" && !failed.content && !failed.events?.length && asked?.role === "user" && asked.content === text) this.messages.splice(-2);
      const user = { id: uid("user"), role: "user", content: text, ...(attachments.length ? { attachments } : {}), createdAt: new Date().toISOString() };
      const assistant: any = { id: uid("assistant"), role: "assistant", content: "", events: [], status: "running", createdAt: new Date().toISOString() };
      this.messages.push(user, assistant);
      this.activeAssistantId = assistant.id;
      this.runtimeState.busy = true;
      this.meta.status = "Thinking";
      this.changed();
      // Dispatch to Axon asynchronously so POST returns in <2ms with the new turn already in snapshot.
      const payload = { text, ...(images.length ? { images } : {}), ...(files.length ? { files } : {}) };
      void this.start()
        .then(() => this.command("step", payload))
        .catch((err) => {
          const msg = err instanceof Error ? err.message : String(err);
          assistant.status = "failed";
          assistant.notice = msg;
          slimMessageCache.delete(assistant);
          if (this.activeAssistantId === assistant.id) this.activeAssistantId = "";
          this.runtimeState.busy = false;
          if (this.isAlive) this.meta.status = "Failed";
          this.changed();
        });
    } else if (type === "cancel") await this.command("cancel");
    else if (type === "undo") await this.command("undo", message.path ? { path: String(message.path) } : {});
    else if (type === "resetSession") { await this.command("reset"); this.messages = []; this.hasCompletedTurn = false; this.cachedSessions = null; invalidateDiskSessions(); this.changed(); hostMessages.push({ type: "sessionHistory", messages: this.messages }); }
    else if (type === "newChat") {
      // One empty chat per agent: stay in it, or go back to it, before making another.
      if (!this.messages.length && this.meta.sessionPath) {
        hostMessages.push({ type: "sessionHistory", messages: this.messages });
        return hostMessages;
      }
      const next = emptySession(this.base, this.cwd) || path.join(ROOT, "workbench", `${this.base}-${randomBytes(6).toString("hex")}.json`);
      await this.command("switch_session", { path: next }); this.messages = []; this.hasCompletedTurn = false; this.meta.sessionPath = next; rememberOpen(this.base, next); this.cachedSessions = null; invalidateDiskSessions(); this.changed();
      hostMessages.push({ type: "sessionHistory", messages: this.messages });
    } else if (type === "selectSession") {
      const sessionPath = path.resolve(String(message.path || ""));
      const dataDir = process.env.AXON_DATA_DIR || ROOT;
      if (!isInside(ROOT, sessionPath) && !isInside(dataDir, sessionPath)) throw new Error("That session is outside the Axon data directory.");
      // Two Axons writing one chat would overwrite each other: go to the one that has it open.
      const holder = agentShowing(sessionPath);
      if (holder && holder !== this) {
        hostMessages.push({ type: "openThread", projectId: holder.projectId, agentId: holder.agentId });
        return hostMessages;
      }
      await this.command("switch_session", { path: sessionPath }); this.loadSessionHistory(); rememberOpen(this.base, sessionPath); this.cachedSessions = null; invalidateDiskSessions(); this.changed();
      hostMessages.push({ type: "sessionHistory", messages: this.messages });
    }
    else if (type === "selectModel") await this.command("select_model", { provider: message.provider, model: message.model });
    else if (type === "selectPruner") await this.command("select_pruner", { provider: message.provider, model: message.model });
    else if (type === "selectExplorer") await this.command("select_explorer", { provider: message.provider, model: message.model });
    else if (type === "setPruneMode") await this.command("set_prune_mode", { mode: message.mode });
    else if (type === "setReasoningEffort") {
      const val = String(message.effort || "");
      await this.command("set_reasoning_effort", { reasoning_effort: val });
      this.meta.reasoningEffort = val;
      this.changed();
    }
    else if (type === "setOpenRouterOpts") {
      const payload: Record<string, unknown> = {};
      if (typeof message.webSearch === "boolean") { payload.web_search = message.webSearch; this.meta.webSearch = message.webSearch; }
      if (typeof message.excludeReasoning === "boolean") { payload.exclude_reasoning = message.excludeReasoning; this.meta.excludeReasoning = message.excludeReasoning; }
      if (typeof message.verbosity === "string") { payload.verbosity = message.verbosity; this.meta.verbosity = message.verbosity; }
      if (message.clearTemperature) { payload.clear_temperature = true; this.meta.temperature = null; }
      else if (typeof message.temperature === "number" && Number.isFinite(message.temperature)) { payload.temperature = message.temperature; this.meta.temperature = message.temperature; }
      if (typeof message.providerSort === "string") { payload.provider_sort = message.providerSort; this.meta.providerSort = message.providerSort; }
      if (typeof message.providerZdr === "boolean") { payload.provider_zdr = message.providerZdr; this.meta.providerZdr = message.providerZdr; }
      if (typeof message.middleOut === "boolean") { payload.middle_out = message.middleOut; this.meta.middleOut = message.middleOut; }
      await this.command("set_openrouter_opts", payload);
      this.changed();
    }
    else if (type === "setContextLimit") await this.command("set_context_limit", { tokens: message.tokens });
    else if (type === "selectRoute") await this.command("select_route", { route: message.route || "" });
    else if (type === "toggleFavorite") await this.command("favorite", { model: message.model, on: Boolean(message.on) });
    else if (type === "changeCwd") {
      const nextCwd = path.resolve(String(message.path || ""));
      if (!isInside(this.projectRoot, nextCwd)) throw new Error("Choose this project or one of its subdirectories.");
      await this.command("change_cwd", { path: nextCwd }); this.cwd = nextCwd;
    }
    else if (type === "setBrowser") { await this.command("set_browser", { on: Boolean(message.on) }); await this.restart(); }
    else if (type === "setMentor") { await this.command("set_mentor", { on: message.on, provider: message.provider, maximizer: message.maximizer }); await this.restart(); }
    else if (type === "toggleAgile") { this.mode = this.mode === "agile" ? "default" : "agile"; await this.restart(); }
    else if (type === "modelsSearch") {
      const response = await this.command("models", { provider: message.provider || this.meta.provider, query: String(message.query || ""), filter: message.filter === "free" ? "free" : "" });
      hostMessages.push({ type: "modelResults", data: response.data || {} });
    } else if (type === "loadEndpoints") {
      const response = await this.command("endpoints", { provider: message.provider || this.meta.provider, model: message.model || this.meta.model });
      hostMessages.push({ type: "endpointResults", data: response.data || null });
    } else if (type === "loadContext") {
      const response = await this.command("context"); hostMessages.push({ type: "contextResults", data: response.data || null, busy: false });
    } else if (type === "stageAttachment") {
      const raw = String(message.data || "");
      const bytes = Buffer.from(raw, "base64");
      if (!raw || bytes.byteLength > 8 * 1024 * 1024) throw new Error("Attachments must be 8 MB or smaller.");
      const directory = path.join(ROOT, "attachments", this.projectId);
      mkdirSync(directory, { recursive: true });
      const name = safeFileName(message.name);
      const target = path.join(directory, `${Date.now()}-${randomBytes(3).toString("hex")}-${name}`);
      writeFileSync(target, bytes);
      const mime = String(message.mime || "");
      const image = mime.startsWith("image/");
      hostMessages.push({ type: "attachmentsAdded", items: [{ path: target, name, kind: image ? "image" : "file", isImageFile: image, size: bytes.byteLength, preview: image ? `data:${mime};base64,${raw}` : "" }] });
    } else if (type === "openConfig") {
      const config = [path.join(this.cwd, "axon.yaml"), path.join(this.cwd, "cortex.yaml"), path.join(homedir(), ".config", "axon", "axon.yaml"), path.join(homedir(), ".config", "axon", "config.yaml"), path.join(homedir(), ".config", "cortex", "config.yaml")].find(existsSync);
      hostMessages.push({ type: "openFileUrl", path: this.resolveOpenablePath(config, "No Axon configuration file was found.") });
    } else if (type === "openSession") {
      hostMessages.push({ type: "openFileUrl", path: this.resolveOpenablePath(this.meta.sessionPath, "No Axon session is selected.", ROOT) });
    } else if (type === "openTrace" || type === "openEventLog") {
      hostMessages.push({ type: "openFileUrl", path: this.resolveOpenablePath(this.meta.tracePath, "No Axon trace is available yet.") });
    } else if (type === "openDiff") {
      hostMessages.push({ type: "openFileUrl", path: this.resolveOpenablePath(message.path, "That changed file no longer exists.", this.projectRoot) });
    } else if (type === "openToolPath") {
      const candidate = message.tool?.path || message.tool?.change?.path || message.tool?.args?.path;
      hostMessages.push({ type: "openFileUrl", path: this.resolveOpenablePath(candidate, "This tool event has no file to open.", this.projectRoot) });
    } else if (type === "openAttachment") {
      const resolved = path.resolve(String(message.path || ""));
      if (!isInside(ROOT, resolved) && !isInside(this.projectRoot, resolved) && !isInside(tmpdir(), resolved)) {
        throw new Error("That attachment is outside the allowed directories.");
      }
      hostMessages.push({ type: "openFileUrl", path: this.resolveOpenablePath(resolved, "That attachment no longer exists.") });
    } else if (type === "loadImage") {
      const file = String(message.path || "");
      hostMessages.push({ type: "image", key: message.key, preview: this.shows(file) ? imagePreview(file) : "" });
    } else if (type === "openTerminal") {
      this.openTerminal();
    } else if (type === "restart") await this.restart();
    else if (type === "stopRuntime") {
      if (this.runtimeState.busy) this.hasCompletedTurn = true;
      this.runtimeState.busy = false;
      this.child?.kill();
      this.meta.status = "Stopped";
      this.changed();
    }
    else if (type === "command") {
      const command = String(message.command || "").trim();
      if (command === "/new") return this.receive({ type: "newChat" });
      if (command === "/undo") return this.receive({ type: "undo" });
      if (command === "/agile") return this.receive({ type: "toggleAgile" });
      hostMessages.push({ type: "showControls", section: command.replace(/^\//, "") || "help" });
    } else if (["setupChromeExtension", "openMentorLogin"].includes(type)) {
      throw new Error(type === "setupChromeExtension" ? "Chrome extension setup is available from Axon's VS Code extension." : "Mentor login is available from Axon's VS Code extension.");
    }
    return hostMessages;
  }
}

type ManagedRuntime = { runtime: AxonWorkspaceRuntime };
const globalRuntime = globalThis as typeof globalThis & {
  __standardUiAxonWorkspaces?: Map<string, ManagedRuntime>;
  __standardUiAxonCleanupRegistered?: boolean;
};
const runtimes = globalRuntime.__standardUiAxonWorkspaces ?? new Map<string, ManagedRuntime>();
globalRuntime.__standardUiAxonWorkspaces = runtimes;

if (!globalRuntime.__standardUiAxonCleanupRegistered) {
  globalRuntime.__standardUiAxonCleanupRegistered = true;
  const shutdownAll = () => {
    for (const managed of Array.from(runtimes.values())) {
      managed.runtime.close();
    }
    runtimes.clear();
  };
  process.once("exit", shutdownAll);
  process.once("SIGTERM", () => { shutdownAll(); process.exit(0); });
  process.once("SIGINT", () => { shutdownAll(); process.exit(0); });
}

/** The agent that has this chat open, if any. */
function agentShowing(sessionPath: string): AxonWorkspaceRuntime | undefined {
  return Array.from(runtimes.values(), (managed) => managed.runtime).find((runtime) => sameFile(runtime.sessionPath, sessionPath));
}

export function getAxonWorkspaceRuntime(projectId: string, cwd: string, agentId = "main") {
  const key = fileBase(projectId, agentId);
  let managed = runtimes.get(key);
  if (!managed) {
    const runtime = new AxonWorkspaceRuntime(projectId, cwd, cwd, agentId);
    managed = { runtime };
    runtimes.set(key, managed);
  }
  return managed.runtime;
}

export function peekAxonWorkspaceRuntime(projectId: string, agentId = "main"): AxonWorkspaceRuntime | null {
  return runtimes.get(fileBase(projectId, agentId))?.runtime ?? null;
}

export function closeAxonWorkspaceRuntime(projectId: string, agentId = "main"): boolean {
  const key = fileBase(projectId, agentId);
  const managed = runtimes.get(key);
  if (!managed) return false;
  managed.runtime.dispose();
  runtimes.delete(key);
  return true;
}

const SESSION_LIST_LIMIT = 150;
const TOOL_TEXT_LIMIT = 1500;

// Tool arguments can hold whole files; a collapsed row needs only their start.
function clip(value: any): any {
  if (typeof value === "string") return value.length > TOOL_TEXT_LIMIT ? value.slice(0, TOOL_TEXT_LIMIT) + `… (${value.length - TOOL_TEXT_LIMIT} more chars)` : value;
  if (Array.isArray(value)) return value.map(clip);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, clip(v)]));
  return value;
}

function slimEvent(event: any): any {
  if (!event || event.kind !== "tool") return event;
  return { ...event, args: clip(event.args), result: clip(event.result) };
}

// Pasted pictures are served by URL, so a chat's text loads without them. Bounded LRU to prevent RAM leaks.
const previews = new Map<string, { mime: string; body: Buffer }>();
let previewBytes = 0;

export function readPreview(id: string) {
  const hit = previews.get(id);
  if (!hit) return null;
  previews.delete(id);
  previews.set(id, hit);
  return hit;
}

function previewUrl(value: any): any {
  const match = typeof value === "string" && value.length > 4096 ? /^data:([^;,]+);base64,([A-Za-z0-9+/=\s]*)$/.exec(value) : null;
  if (!match) return value;
  const body = Buffer.from(match[2], "base64");
  const id = createHash("sha256").update(body).digest("hex").slice(0, 32);
  if (!previews.has(id)) {
    previews.set(id, { mime: match[1], body });
    previewBytes += body.byteLength;
    while (previews.size > MAX_PREVIEW_ENTRIES || previewBytes > MAX_PREVIEW_BYTES) {
      const oldest = previews.keys().next().value;
      if (!oldest || oldest === id) break;
      const evicted = previews.get(oldest);
      if (evicted) previewBytes -= evicted.body.byteLength;
      previews.delete(oldest);
    }
  }
  return `/standard-ui/api/axon/preview/${id}`;
}

const slimMessageCache = new WeakMap<object, any>();

function slimMessageCached(message: any): any {
  if (!message || typeof message !== "object") return message;
  if (message.status !== "running") {
    const cached = slimMessageCache.get(message);
    if (cached) return cached;
    const out = slimMessage(message);
    slimMessageCache.set(message, out);
    return out;
  }
  return slimMessage(message);
}

function slimMessage(message: any): any {
  if (!message || typeof message !== "object") return message;
  const out = Array.isArray(message.events) ? { ...message, events: message.events.map(slimEvent) } : { ...message };
  if (Array.isArray(message.attachments)) out.attachments = message.attachments.map((a: any) => (a && a.preview ? { ...a, preview: previewUrl(a.preview) } : a));
  return out;
}

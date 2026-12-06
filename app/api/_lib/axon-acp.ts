import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createInterface } from "node:readline";

type ACPResponse = {
  id?: number;
  result?: unknown;
  error?: { code?: number; message?: string };
  method?: string;
  params?: {
    sessionId?: string;
    update?: ACPUpdate;
  };
};

type ACPUpdate = {
  sessionUpdate?: string;
  content?: { type?: string; text?: string };
  toolCallId?: string;
  title?: string;
  status?: string;
  rawInput?: unknown;
  rawOutput?: unknown;
};

type PendingRequest = {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
};

export type AxonAttachment = {
  id: string;
  name: string;
  mimeType: string;
  base64Data: string;
  textPreview?: string;
};

export type AxonStreamEvent =
  | { type: "message"; text: string }
  | { type: "thinking"; text: string }
  | { type: "done" };

type AxonSessionMetadata = {
  branch: string;
};

const RUNTIME_ROOT = path.resolve(process.cwd(), ".standard-ui", "axon");
const SESSION_ROOT = path.join(RUNTIME_ROOT, "sessions");
const ATTACHMENT_ROOT = path.join(RUNTIME_ROOT, "attachments");
const LOCAL_BINARY = path.join(
  RUNTIME_ROOT,
  "bin",
  process.platform === "win32" ? "axon.exe" : "axon"
);
const MAX_DIAGNOSTIC_CHARS = 12_000;
const MAX_TOOL_OUTPUT_CHARS = 8_000;
const CLIENT_IDLE_TIMEOUT_MS = 10 * 60 * 1000;

function stableDigest(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function sessionKeyHash(sessionKey: string) {
  return createHash("sha256").update(sessionKey).digest("hex").slice(0, 24);
}

function parseCommand() {
  const command = process.env.AXON_COMMAND?.trim() || (existsSync(LOCAL_BINARY) ? LOCAL_BINARY : "axon");
  const rawArgs = process.env.AXON_ARGS_JSON?.trim();
  if (!rawArgs) return { command, args: ["--acp"] };

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawArgs);
  } catch (error) {
    throw new Error(`AXON_ARGS_JSON must be a JSON array: ${String(error)}`);
  }
  if (!Array.isArray(parsed) || parsed.some((entry) => typeof entry !== "string")) {
    throw new Error("AXON_ARGS_JSON must be a JSON array of strings.");
  }
  return { command, args: parsed };
}

function formatUnknown(value: unknown) {
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function clip(value: string, maxChars = MAX_TOOL_OUTPUT_CHARS) {
  if (value.length <= maxChars) return value;
  return `${value.slice(0, maxChars)}\n… (${value.length - maxChars} more characters)`;
}

class AxonACPClient {
  private child: ChildProcessWithoutNullStreams | null = null;
  private nextId = 1;
  private pending = new Map<number, PendingRequest>();
  private sessionId = "";
  private diagnostics = "";
  private updateSink: ((update: ACPUpdate) => void) | null = null;
  private startPromise: Promise<void> | null = null;

  constructor(
    private readonly sessionPath: string,
    private readonly cwd: string
  ) {}

  async start() {
    if (this.child && this.sessionId) return;
    if (this.startPromise) return this.startPromise;
    this.startPromise = this.startInternal();
    try {
      await this.startPromise;
    } catch (error) {
      this.close();
      throw error;
    } finally {
      this.startPromise = null;
    }
  }

  private async startInternal() {
    await mkdir(path.dirname(this.sessionPath), { recursive: true });
    const { command, args } = parseCommand();
    const child = spawn(command, args, {
      cwd: this.cwd,
      env: {
        ...process.env,
        AXON_SESSION_PATH: this.sessionPath,
        AXON_DATA_DIR: process.env.AXON_DATA_DIR || RUNTIME_ROOT,
      },
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    this.child = child;

    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk: string) => {
      this.diagnostics = `${this.diagnostics}${chunk}`.slice(-MAX_DIAGNOSTIC_CHARS);
    });

    const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
    lines.on("line", (line) => this.handleLine(line));
    child.once("error", (error) => this.failAll(this.withDiagnostics(error.message)));
    child.once("exit", (code, signal) => {
      this.child = null;
      this.sessionId = "";
      this.failAll(
        this.withDiagnostics(`Axon exited unexpectedly (${signal ? `signal ${signal}` : `code ${code ?? "unknown"}`}).`)
      );
    });

    const initialized = (await this.request("initialize", {
      protocolVersion: 1,
      clientInfo: { name: "standard-ui", version: "0.1.1" },
    })) as { protocolVersion?: number };
    if (initialized?.protocolVersion !== 1) {
      throw new Error(`Axon returned unsupported ACP version ${String(initialized?.protocolVersion)}.`);
    }
    await this.request("authenticate", {});
    const created = (await this.request("session/new", { cwd: this.cwd, mcpServers: [] })) as {
      sessionId?: string;
    };
    if (!created?.sessionId) throw new Error("Axon did not return an ACP session ID.");
    this.sessionId = created.sessionId;
  }

  private withDiagnostics(message: string) {
    const details = this.diagnostics.trim();
    return new Error(details ? `${message}\n${details}` : message);
  }

  private handleLine(line: string) {
    let message: ACPResponse;
    try {
      message = JSON.parse(line) as ACPResponse;
    } catch {
      this.diagnostics = `${this.diagnostics}\nInvalid ACP output: ${line}`.slice(-MAX_DIAGNOSTIC_CHARS);
      return;
    }

    if (message.method === "session/update" && message.params?.sessionId === this.sessionId) {
      if (message.params.update) this.updateSink?.(message.params.update);
      return;
    }

    if (typeof message.id !== "number") return;
    const pending = this.pending.get(message.id);
    if (!pending) return;
    this.pending.delete(message.id);
    if (message.error) {
      pending.reject(this.withDiagnostics(message.error.message || "Axon ACP request failed."));
    } else {
      pending.resolve(message.result);
    }
  }

  private request(method: string, params: unknown) {
    if (!this.child?.stdin.writable) {
      return Promise.reject(this.withDiagnostics("Axon is not running."));
    }
    const id = this.nextId++;
    return new Promise<unknown>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.child!.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`, (error) => {
        if (!error) return;
        this.pending.delete(id);
        reject(this.withDiagnostics(error.message));
      });
    });
  }

  private notify(method: string, params: unknown) {
    if (!this.child?.stdin.writable) return;
    this.child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method, params })}\n`);
  }

  async prompt(
    text: string,
    signal: AbortSignal,
    onEvent: (event: AxonStreamEvent) => void
  ) {
    await this.start();
    if (signal.aborted) throw new Error("Axon turn was cancelled before it started.");
    if (this.updateSink) throw new Error("This Axon session already has an active turn.");

    const handleUpdate = (update: ACPUpdate) => {
      const textChunk = update.content?.type === "text" ? update.content.text || "" : "";
      switch (update.sessionUpdate) {
        case "agent_message_chunk":
          if (textChunk) onEvent({ type: "message", text: textChunk });
          break;
        case "agent_thought_chunk":
          if (textChunk) onEvent({ type: "thinking", text: textChunk });
          break;
        case "tool_call": {
          const input = update.rawInput == null ? "" : `\n${clip(formatUnknown(update.rawInput))}`;
          onEvent({ type: "thinking", text: `\n\n[tool] ${update.title || "tool"}${input}\n` });
          break;
        }
        case "tool_call_update": {
          const output = update.rawOutput == null ? "" : `\n${clip(formatUnknown(update.rawOutput))}`;
          onEvent({
            type: "thinking",
            text: `\n[tool ${update.status || "updated"}] ${update.toolCallId || ""}${output}\n`,
          });
          break;
        }
      }
    };

    const cancel = () => this.notify("session/cancel", { sessionId: this.sessionId });
    if (signal.aborted) cancel();
    else signal.addEventListener("abort", cancel, { once: true });

    this.updateSink = handleUpdate;
    try {
      await this.request("session/prompt", {
        sessionId: this.sessionId,
        prompt: [{ type: "text", text }],
      });
      onEvent({ type: "done" });
    } finally {
      this.updateSink = null;
      signal.removeEventListener("abort", cancel);
    }
  }

  close() {
    if (this.sessionId) {
      void this.request("session/close", { sessionId: this.sessionId }).catch(() => undefined);
    }
    this.child?.kill();
    this.child = null;
    this.sessionId = "";
  }

  private failAll(error: Error) {
    for (const pending of Array.from(this.pending.values())) pending.reject(error);
    this.pending.clear();
  }
}

type ManagedClient = {
  branch: string;
  client: AxonACPClient;
  idleTimer: ReturnType<typeof setTimeout> | null;
};

const globalState = globalThis as typeof globalThis & {
  __standardUiAxonClients?: Map<string, ManagedClient>;
};
const clients = globalState.__standardUiAxonClients ?? new Map<string, ManagedClient>();
globalState.__standardUiAxonClients = clients;

async function readMetadata(metadataPath: string): Promise<AxonSessionMetadata | null> {
  try {
    const parsed = JSON.parse(await readFile(metadataPath, "utf8")) as Partial<AxonSessionMetadata>;
    if (typeof parsed.branch === "string") {
      return { branch: parsed.branch };
    }
  } catch {
    // A missing or invalid sidecar starts a new branch without touching session data.
  }
  return null;
}

async function persistAttachments(sessionHash: string, attachments: AxonAttachment[]) {
  if (!attachments.length) return [];
  const directory = path.join(ATTACHMENT_ROOT, sessionHash);
  await mkdir(directory, { recursive: true });

  return Promise.all(
    attachments.map(async (attachment) => {
      const safeName = path
        .basename(attachment.name || "attachment")
        .replace(/[^a-zA-Z0-9._-]+/g, "-")
        .slice(0, 100) || "attachment";
      const filePath = path.join(directory, `${sessionKeyHash(attachment.id).slice(0, 12)}-${safeName}`);
      if (!existsSync(filePath)) {
        await writeFile(filePath, Buffer.from(attachment.base64Data, "base64"));
      }
      return {
        path: filePath,
        name: attachment.name,
        mimeType: attachment.mimeType,
        textPreview: attachment.textPreview,
      };
    })
  );
}

function transcriptText(messages: Array<{ role: string; content: string }>) {
  return messages
    .map((message) => `${message.role === "assistant" ? "Assistant" : "User"}: ${message.content}`)
    .join("\n\n");
}

export async function streamAxonChat(options: {
  sessionKey: string;
  sessionMode: "continue" | "fork";
  sessionBranch?: string;
  projectPath: string;
  messages: Array<{ role: "user" | "assistant"; content: string }>;
  attachments: AxonAttachment[];
  signal: AbortSignal;
  onEvent: (event: AxonStreamEvent) => void;
}) {
  const { sessionKey, sessionMode, sessionBranch, projectPath, messages, attachments, signal, onEvent } = options;
  const latestUserIndex = messages.findLastIndex((message) => message.role === "user");
  if (latestUserIndex < 0) throw new Error("Axon requires a user prompt.");

  await mkdir(SESSION_ROOT, { recursive: true });
  const keyHash = sessionKeyHash(`${sessionKey}\0${path.resolve(projectPath)}`);
  const prefix = messages.slice(0, latestUserIndex);
  const metadataPath = path.join(SESSION_ROOT, `${keyHash}.meta.json`);
  const metadata = await readMetadata(metadataPath);
  const branch = sessionMode === "fork"
    ? sessionKeyHash(sessionBranch || stableDigest(prefix))
    : metadata?.branch || "main";
  const sessionPath = path.join(SESSION_ROOT, `${keyHash}-${branch}.json`);

  const current = clients.get(keyHash);
  if (current && current.branch !== branch) {
    current.client.close();
    clients.delete(keyHash);
  }

  let managed = clients.get(keyHash);
  if (!managed) {
    managed = {
      branch,
      client: new AxonACPClient(sessionPath, path.resolve(projectPath)),
      idleTimer: null,
    };
    clients.set(keyHash, managed);
  }
  if (managed.idleTimer) {
    clearTimeout(managed.idleTimer);
    managed.idleTimer = null;
  }

  const savedAttachments = await persistAttachments(keyHash, attachments);
  const attachmentNote = savedAttachments.length
    ? `\n\nAttachments available on disk:\n${savedAttachments
        .map((attachment) => {
          const preview = attachment.textPreview?.trim()
            ? `\nText preview:\n${clip(attachment.textPreview, 6_000)}`
            : "";
          return `- ${attachment.name} (${attachment.mimeType}): ${attachment.path}${preview}`;
        })
        .join("\n")}`
    : "";

  const needsBootstrap = sessionMode === "fork" && prefix.length > 0;
  const latestPrompt = messages[latestUserIndex].content.trim();
  const prompt = needsBootstrap
    ? `The following is prior UI transcript for context. Treat it as history only; do not repeat completed actions. Continue by responding to the final user request.\n\n${transcriptText(prefix)}\n\nFinal user request:\n${latestPrompt}${attachmentNote}`
    : `${latestPrompt}${attachmentNote}`;

  try {
    await managed.client.prompt(prompt, signal, (event) => {
      onEvent(event);
    });
    await writeFile(
      metadataPath,
      JSON.stringify({ branch } satisfies AxonSessionMetadata, null, 2),
      "utf8"
    );
  } finally {
    managed.idleTimer = setTimeout(() => {
      const current = clients.get(keyHash);
      if (current !== managed) return;
      current.client.close();
      clients.delete(keyHash);
    }, CLIENT_IDLE_TIMEOUT_MS);
    managed.idleTimer.unref?.();
  }
}

export function axonRuntimeDescription() {
  const { command } = parseCommand();
  return existsSync(command) ? command : `${command} (ACP)`;
}

export function isAxonRuntimeConfigured() {
  return process.env.AXON_ENABLED === "true" || Boolean(process.env.AXON_COMMAND?.trim()) || existsSync(LOCAL_BINARY);
}

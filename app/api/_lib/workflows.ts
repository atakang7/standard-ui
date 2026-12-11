import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

// Timed axon workflows: each one runs `axon -prompt <prompt>` in its folder every N minutes.
export type Workflow = {
  id: string;
  name: string;
  cwd: string;
  prompt: string;
  everyMinutes: number;
  enabled: boolean;
  lastRun?: string;
  lastStatus?: "running" | "ok" | "failed";
  lastOutput?: string;
};

const DIR = join(homedir(), ".standard-ui");
const FILE = join(DIR, "workflows.json");
const AXON = process.env.AXON_COMMAND?.trim() || "axon";
const running = new Set<string>();

export function listWorkflows(): Workflow[] {
  try {
    return JSON.parse(readFileSync(FILE, "utf8"));
  } catch {
    return [];
  }
}

function save(all: Workflow[]) {
  mkdirSync(DIR, { recursive: true });
  writeFileSync(FILE, JSON.stringify(all, null, 2));
}

function patch(id: string, p: Partial<Workflow>) {
  save(listWorkflows().map((w) => (w.id === id ? { ...w, ...p } : w)));
}

export function upsertWorkflow(input: Partial<Workflow>): Workflow {
  const all = listWorkflows();
  const prev = all.find((w) => w.id === input.id);
  const w: Workflow = {
    id: prev?.id || randomUUID(),
    name: String(input.name ?? prev?.name ?? "workflow").trim(),
    cwd: String(input.cwd ?? prev?.cwd ?? homedir()).trim(),
    prompt: String(input.prompt ?? prev?.prompt ?? "").trim(),
    everyMinutes: Math.max(1, Number(input.everyMinutes ?? prev?.everyMinutes ?? 60)),
    enabled: input.enabled ?? prev?.enabled ?? true,
    lastRun: prev?.lastRun,
    lastStatus: prev?.lastStatus,
    lastOutput: prev?.lastOutput,
  };
  save(prev ? all.map((x) => (x.id === w.id ? w : x)) : [...all, w]);
  return w;
}

export function deleteWorkflow(id: string) {
  save(listWorkflows().filter((w) => w.id !== id));
}

export function runWorkflow(id: string): boolean {
  const w = listWorkflows().find((x) => x.id === id);
  if (!w || !w.prompt || running.has(id)) return false;
  running.add(id);
  patch(id, { lastRun: new Date().toISOString(), lastStatus: "running", lastOutput: "" });
  let out = "";
  const child = spawn(AXON, ["-prompt", w.prompt], { cwd: w.cwd, windowsHide: true, env: process.env });
  const keep = (b: Buffer) => (out = (out + b.toString()).slice(-8000));
  child.stdout.on("data", keep);
  child.stderr.on("data", keep);
  const done = (ok: boolean) => {
    running.delete(id);
    patch(id, { lastStatus: ok ? "ok" : "failed", lastOutput: out });
  };
  child.on("error", (e) => {
    out += String(e);
    done(false);
  });
  child.on("close", (code) => done(code === 0));
  return true;
}

function due(w: Workflow, now: number) {
  if (!w.enabled || running.has(w.id)) return false;
  return !w.lastRun || now - Date.parse(w.lastRun) >= w.everyMinutes * 60_000;
}

// One scheduler per server process, checked every 30 s.
const g = globalThis as { __workflowTimer?: NodeJS.Timeout };
export function ensureScheduler() {
  if (g.__workflowTimer) return;
  // A run cut off by a server restart is no longer running.
  save(listWorkflows().map((w) => (w.lastStatus === "running" ? { ...w, lastStatus: "failed" } : w)));
  g.__workflowTimer = setInterval(() => {
    const now = Date.now();
    for (const w of listWorkflows()) if (due(w, now)) runWorkflow(w.id);
  }, 30_000);
}

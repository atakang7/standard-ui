import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  closeAxonWorkspaceRuntime,
  getAxonWorkspaceRuntime,
  peekAxonWorkspaceRuntime,
} from "./axon-workspace";

const ROOT = path.resolve(process.cwd(), ".standard-ui", "axon");
const AGENTS_DIR = path.join(ROOT, "agents");

type AgentRecord = { id: string; pid: number | null; createdAt: string };

export type AgentStatus = "idle" | "working" | "done";
export type AgentInfo = { id: string; alive: boolean; busy: boolean; status: AgentStatus };

function globalStore() {
  const g = globalThis as typeof globalThis & { __standardUiAxonAgents?: Map<string, Map<string, AgentRecord>> };
  g.__standardUiAxonAgents ??= new Map();
  return g.__standardUiAxonAgents;
}

function agentsFile(projectId: string) {
  return path.join(AGENTS_DIR, `${projectId}.json`);
}

function readAgents(projectId: string): Map<string, AgentRecord> {
  const store = globalStore();
  if (!store.has(projectId)) {
    const map = new Map<string, AgentRecord>();
    try {
      for (const rec of JSON.parse(readFileSync(agentsFile(projectId), "utf8")) as AgentRecord[]) {
        if (rec?.id && rec.id !== "main") map.set(rec.id, rec);
      }
    } catch {
      /* first run */
    }
    store.set(projectId, map);
  }
  return store.get(projectId)!;
}

function writeAgents(projectId: string) {
  mkdirSync(AGENTS_DIR, { recursive: true });
  writeFileSync(agentsFile(projectId), JSON.stringify(Array.from(readAgents(projectId).values()), null, 2));
}

function isPidAlive(pid: number | null) {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function nextAgentIndex(agents: Map<string, AgentRecord>): number {
  let max = 0;
  for (const id of Array.from(agents.keys())) {
    const match = /^agent-(\d+)-/.exec(id);
    if (match) {
      const n = Number.parseInt(match[1], 10);
      if (Number.isFinite(n) && n > max) max = n;
    }
  }
  return max + 1;
}

export async function spawnProjectAgent(projectId: string, cwd: string) {
  const agents = readAgents(projectId);
  for (const [id, record] of Array.from(agents.entries())) {
    const runtime = peekAxonWorkspaceRuntime(projectId, id);
    if (!runtime?.isAlive && !isPidAlive(record.pid)) {
      agents.delete(id);
    }
  }

  const index = nextAgentIndex(agents);
  const agentId = `agent-${index}-${Date.now().toString(36)}`;

  const runtime = getAxonWorkspaceRuntime(projectId, cwd, agentId);
  await runtime.start();
  const pid = runtime.child?.pid ?? null;

  agents.set(agentId, { id: agentId, pid, createdAt: new Date().toISOString() });
  writeAgents(projectId);
  return { agentId, agents: await listProjectAgents(projectId) };
}

export async function stopProjectAgent(projectId: string, agentId: string) {
  if (!agentId || agentId === "main") return false;
  const agents = readAgents(projectId);
  const record = agents.get(agentId);
  const closedRuntime = closeAxonWorkspaceRuntime(projectId, agentId);
  if (record?.pid) {
    try {
      process.kill(record.pid);
    } catch {
      /* already gone */
    }
  }
  const existed = Boolean(record) || closedRuntime;
  if (record) {
    agents.delete(agentId);
    writeAgents(projectId);
  }
  return existed;
}

export async function listProjectAgents(projectId: string, _cwd?: string): Promise<AgentInfo[]> {
  const agents = readAgents(projectId);
  let mutated = false;
  for (const [id, record] of Array.from(agents.entries())) {
    const runtime = peekAxonWorkspaceRuntime(projectId, id);
    if (!runtime?.isAlive && !isPidAlive(record.pid)) {
      agents.delete(id);
      mutated = true;
    }
  }
  if (mutated) writeAgents(projectId);

  const mainRuntime = peekAxonWorkspaceRuntime(projectId, "main");
  const list: AgentInfo[] = [
    {
      id: "main",
      alive: mainRuntime?.isAlive ?? false,
      busy: mainRuntime?.isBusy ?? false,
      status: mainRuntime?.status ?? "idle",
    },
  ];

  for (const record of Array.from(agents.values())) {
    const runtime = peekAxonWorkspaceRuntime(projectId, record.id);
    list.push({
      id: record.id,
      alive: runtime?.isAlive ?? isPidAlive(record.pid),
      busy: runtime?.isBusy ?? false,
      status: runtime?.status ?? "idle",
    });
  }

  return list;
}

export function agentStatus(projectId: string, agentId: string): AgentStatus {
  const runtime = peekAxonWorkspaceRuntime(projectId, agentId);
  return runtime?.status ?? "idle";
}

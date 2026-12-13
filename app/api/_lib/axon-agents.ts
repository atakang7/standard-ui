import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { closeAxonWorkspaceRuntime, getAxonWorkspaceRuntime, peekAxonWorkspaceRuntime } from "./axon-workspace";

/**
 * One Axon runs one chat at a time, so parallel work in a project means more Axons: "main" plus any
 * number of threads, each its own process and chat in the same folder. A thread stays until it is
 * closed; its process comes and goes with use, also across server restarts.
 */
const THREADS_DIR = path.resolve(process.cwd(), ".standard-ui", "axon", "agents");

type ThreadRecord = { id: string; createdAt: string };

export type AgentStatus = "idle" | "working" | "done";
export type AgentInfo = { id: string; title: string; alive: boolean; busy: boolean; status: AgentStatus };

const threadsFile = (projectId: string) => path.join(THREADS_DIR, `${projectId}.json`);

function readThreads(projectId: string): ThreadRecord[] {
  try {
    const records = JSON.parse(readFileSync(threadsFile(projectId), "utf8")) as ThreadRecord[];
    return records.filter((record) => record?.id && record.id !== "main");
  } catch {
    return [];
  }
}

function writeThreads(projectId: string, records: ThreadRecord[]) {
  mkdirSync(THREADS_DIR, { recursive: true });
  writeFileSync(threadsFile(projectId), JSON.stringify(records, null, 2));
}

function info(projectId: string, cwd: string, id: string): AgentInfo {
  const runtime = getAxonWorkspaceRuntime(projectId, cwd, id);
  return { id, title: runtime.title, alive: runtime.isAlive, busy: runtime.isBusy, status: runtime.status };
}

export function listProjectAgents(projectId: string, cwd: string): AgentInfo[] {
  return ["main", ...readThreads(projectId).map((record) => record.id)].map((id) => info(projectId, cwd, id));
}

/** Adds a thread. Its Axon process starts with its first message. */
export function spawnProjectAgent(projectId: string, cwd: string) {
  const threads = readThreads(projectId);
  const index = Math.max(0, ...threads.map((record) => Number(/^agent-(\d+)-/.exec(record.id)?.[1]) || 0)) + 1;
  const agentId = `agent-${index}-${Date.now().toString(36)}`;
  writeThreads(projectId, [...threads, { id: agentId, createdAt: new Date().toISOString() }]);
  return { agentId, agents: listProjectAgents(projectId, cwd) };
}

/** The thread nobody has written in yet, or a new one: "+" pressed twice gives one empty thread. */
export function openProjectThread(projectId: string, cwd: string) {
  const agents = listProjectAgents(projectId, cwd);
  const empty = agents.find((agent) => getAxonWorkspaceRuntime(projectId, cwd, agent.id).isEmpty);
  return empty ? { agentId: empty.id, agents } : spawnProjectAgent(projectId, cwd);
}

/** Closes a thread and its process. The chat itself stays in Axon's history. */
export function stopProjectAgent(projectId: string, agentId: string) {
  if (!agentId || agentId === "main") return false;
  const threads = readThreads(projectId);
  const rest = threads.filter((record) => record.id !== agentId);
  const closed = closeAxonWorkspaceRuntime(projectId, agentId);
  if (rest.length !== threads.length) writeThreads(projectId, rest);
  return closed || rest.length !== threads.length;
}

export function hasProjectAgent(projectId: string, agentId: string) {
  return agentId === "main" || readThreads(projectId).some((record) => record.id === agentId);
}

export function agentStatus(projectId: string, agentId: string): AgentStatus {
  return peekAxonWorkspaceRuntime(projectId, agentId)?.status ?? "idle";
}

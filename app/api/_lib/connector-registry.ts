import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { listAxonProjects } from "./axon-projects";
import { listProjectAgents } from "./axon-agents";

export type ConnectorType = "builtin" | "http" | "cli" | "mcp";
export type ConnectorStatus = "connected" | "degraded" | "disconnected";
export type PolicyAction = "allow" | "confirm" | "deny";

export type ConnectorPolicy = {
  action: PolicyAction;
  rule: string;
};

export type ConnectorConfig = {
  endpoint?: string;
  command?: string;
  headers?: Record<string, string>;
};

export type Connector = {
  id: string;
  name: string;
  type: ConnectorType;
  status: ConnectorStatus;
  description: string;
  scopes: string[];
  policies: ConnectorPolicy[];
  config?: ConnectorConfig;
  discovered?: Array<{ label: string; value: string }>;
  builtin?: boolean;
  updatedAt: string;
};

const ROOT = path.resolve(process.cwd(), ".standard-ui", "orchestrator");
const CONNECTORS_FILE = path.join(ROOT, "connectors.json");

function readStoredConnectors(): Connector[] {
  try {
    if (!existsSync(CONNECTORS_FILE)) return [];
    const parsed = JSON.parse(readFileSync(CONNECTORS_FILE, "utf8"));
    return Array.isArray(parsed) ? (parsed as Connector[]) : [];
  } catch {
    return [];
  }
}

function writeStoredConnectors(entries: Connector[]) {
  mkdirSync(ROOT, { recursive: true });
  writeFileSync(CONNECTORS_FILE, JSON.stringify(entries, null, 2));
}

function discoverLocalRepos(): Array<{ name: string; path: string }> {
  const parentDir = path.dirname(process.cwd());
  const repos: Array<{ name: string; path: string }> = [];
  try {
    for (const dirent of readdirSync(parentDir, { withFileTypes: true })) {
      if (!dirent.isDirectory() || dirent.name.startsWith(".") || dirent.name.startsWith("_")) continue;
      const fullPath = path.join(parentDir, dirent.name);
      if (existsSync(path.join(fullPath, ".git")) || existsSync(path.join(fullPath, "package.json"))) {
        repos.push({ name: dirent.name, path: fullPath });
      }
    }
  } catch {
    // ignore unreadable parent
  }
  return repos.slice(0, 40);
}

export async function listConnectors(): Promise<Connector[]> {
  const projects = await listAxonProjects();
  const workspaceDetails = await Promise.all(
    projects.map(async (p) => ({
      ...p,
      agents: await listProjectAgents(p.id, p.path),
    }))
  );
  const discoveredRepos = discoverLocalRepos();
  const unaddedRepos = discoveredRepos.filter(
    (repo) => !projects.some((p) => path.resolve(p.path).toLowerCase() === path.resolve(repo.path).toLowerCase())
  );

  const builtinWorkspaces: Connector = {
    id: "workspaces",
    name: "Workspaces",
    type: "builtin",
    status: "connected",
    description: `Local repositories and Axon agent runtimes (${projects.length} active, ${unaddedRepos.length} discovered).`,
    scopes: ["repo:read", "repo:write", "agent:spawn", "agent:delegate", "agent:stop"],
    policies: [
      { action: "allow", rule: "Register local repos, spawn agents, delegate tasks, and inspect outputs" },
      { action: "confirm", rule: "Push to remote git branches or run destructive commands" },
      { action: "deny", rule: "Stop or delete the primary 'main' workspace agent" },
    ],
    discovered: [
      ...workspaceDetails.map((w) => ({
        label: `${w.name} (${w.agents.length} agent${w.agents.length === 1 ? "" : "s"})`,
        value: `${w.id} · ${w.path}`,
      })),
      ...unaddedRepos.slice(0, 15).map((r) => ({
        label: `discovered: ${r.name}`,
        value: r.path,
      })),
    ],
    builtin: true,
    updatedAt: new Date().toISOString(),
  };

  const custom = readStoredConnectors().filter((c) => c.id !== "workspaces");
  return [builtinWorkspaces, ...custom];
}

export function getStoredConnector(id: string): Connector | null {
  return readStoredConnectors().find((c) => c.id === id) ?? null;
}

export function upsertConnector(
  input: Partial<Connector> & { id?: string; name: string }
): Connector {
  const stored = readStoredConnectors();
  const id =
    (input.id || input.name)
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-|-$/g, "") || `conn-${Date.now().toString(36)}`;

  if (id === "workspaces") {
    throw new Error("The built-in Workspaces connector is managed automatically.");
  }

  const normalizedType: ConnectorType =
    input.type === "http" || input.type === "cli" || input.type === "mcp" ? input.type : "http";
  const normalizedStatus: ConnectorStatus =
    input.status === "connected" || input.status === "degraded" || input.status === "disconnected"
      ? input.status
      : input.config?.endpoint || input.config?.command
        ? "connected"
        : "disconnected";

  const policies: ConnectorPolicy[] = Array.isArray(input.policies)
    ? input.policies
        .filter((p) => p && typeof p.rule === "string" && p.rule.trim())
        .map((p) => ({
          action: p.action === "allow" || p.action === "confirm" || p.action === "deny" ? p.action : "confirm",
          rule: p.rule.trim(),
        }))
    : [];

  const next: Connector = {
    id,
    name: input.name.trim(),
    type: normalizedType,
    status: normalizedStatus,
    description: String(input.description || "").trim(),
    scopes: Array.isArray(input.scopes) ? input.scopes.map((s) => String(s).trim()).filter(Boolean) : [],
    policies,
    config: input.config
      ? {
          ...(input.config.endpoint?.trim() ? { endpoint: input.config.endpoint.trim() } : {}),
          ...(input.config.command?.trim() ? { command: input.config.command.trim() } : {}),
          ...(input.config.headers ? { headers: input.config.headers } : {}),
        }
      : undefined,
    updatedAt: new Date().toISOString(),
  };

  const idx = stored.findIndex((c) => c.id === id);
  if (idx >= 0) stored[idx] = next;
  else stored.push(next);

  writeStoredConnectors(stored);
  return next;
}

export function deleteConnector(id: string): boolean {
  if (!id || id === "workspaces") return false;
  const stored = readStoredConnectors();
  const next = stored.filter((c) => c.id !== id);
  if (next.length === stored.length) return false;
  writeStoredConnectors(next);
  return true;
}

export function formatConnectorsForPrompt(connectors: Connector[]): string {
  return connectors
    .map((c) => {
      const lines = [
        `### ${c.name} (id: "${c.id}", type: ${c.type}, status: ${c.status.toUpperCase()})`,
        c.description ? `Description: ${c.description}` : "",
        c.scopes.length ? `Scopes: ${c.scopes.join(", ")}` : "Scopes: none",
        c.policies.length
          ? `Policies:\n${c.policies.map((p) => `  - [${p.action.toUpperCase()}] ${p.rule}`).join("\n")}`
          : "Policies: none",
        c.config?.endpoint ? `Endpoint: ${c.config.endpoint}` : "",
        c.config?.command ? `Command: ${c.config.command}` : "",
        c.discovered?.length
          ? `Indexed resources:\n${c.discovered.map((d) => `  - ${d.label}: ${d.value}`).join("\n")}`
          : "",
      ].filter(Boolean);
      return lines.join("\n");
    })
    .join("\n\n");
}

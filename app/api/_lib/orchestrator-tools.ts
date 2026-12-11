import { addAxonProject, getAxonProject, listAxonProjects } from "./axon-projects";
import { listProjectAgents, spawnProjectAgent, stopProjectAgent } from "./axon-agents";
import { getAxonWorkspaceRuntime, peekAxonWorkspaceRuntime } from "./axon-workspace";
import {
  formatConnectorsForPrompt,
  getStoredConnector,
  listConnectors,
} from "./connector-registry";
import { compileUserPromptFiles, listPromptFiles, savePromptFile } from "./orchestrator-prompts";

export type OrchestratorToolCall = {
  name: string;
  args: Record<string, unknown>;
};

export type OrchestratorToolResult = {
  ok: boolean;
  data?: unknown;
  error?: string;
};

export async function buildOrchestratorSystemPrompt(): Promise<string> {
  const [connectors, userPromptDocs] = await Promise.all([
    listConnectors(),
    Promise.resolve(compileUserPromptFiles()),
  ]);
  const formatted = formatConnectorsForPrompt(connectors);

  return `## Tool Calling Protocol (REQUIRED)
To take ANY action or remember anything, emit one or more XML blocks in this exact format:
<tool_call>{"name":"TOOL_NAME","args":{...}}</tool_call>

Example (saving memory):
<tool_call>{"name":"save_prompt_file","args":{"filename":"03-memory.md","content":"- User prefers Vercel for deploys","append":true}}</tool_call>

NEVER say "I'll do/save X" without emitting the <tool_call> block in the same response. Emit <tool_call> immediately, then wait for <tool_result>.

Available tools:
1. list_connectors — Return all Connectors, Scopes, Policies, and indexed repos. Args: {}
2. invoke_connector — Call a connected HTTP connector. Args: { "connectorId": string, "action": string, "payload"?: object }
3. list_workspaces — List workspaces and live agents. Args: {}
4. register_workspace — Register a local repo directory as an active OAI workspace. Args: { "path": string, "name"?: string }
5. spawn_agent — Spawn a new isolated Axon agent in a workspace. Args: { "projectId": string }
6. stop_agent — Stop a spawned Axon agent (not "main"). Args: { "projectId": string, "agentId": string }
7. send_to_agent — Send a prompt to an agent (non-blocking). Args: { "projectId": string, "agentId": string, "prompt": string }
8. read_agent — Read an agent's status, messages, and edits. Args: { "projectId": string, "agentId": string, "waitForDone"?: boolean, "timeoutSec"?: number }
9. cancel_agent — Cancel a running agent turn. Args: { "projectId": string, "agentId": string }
10. read_prompt_files — Read all editable Markdown prompt & memory files. Args: {}
11. save_prompt_file — Save or append learned capabilities, preferences, workflows, or experiences to a Markdown file (e.g. "03-memory.md"). Args: { "filename": string, "content": string, "append"?: boolean }

## Continuous Learning
Whenever you learn a durable fact, capability, workflow, or preference from the user, immediately call \`save_prompt_file\` (with \`append: true\` on \`03-memory.md\` or a topic \`.md\` file) so you remember it next time.

${userPromptDocs ? `## User Instructions & Learned Memory\n${userPromptDocs}\n\n` : ""}## Live Connector & Policy Registry
${formatted}`;
}

async function resolveProject(projectId: string) {
  const id = String(projectId || "").trim();
  if (!id) throw new Error("projectId is required.");
  const project = await getAxonProject(id);
  if (!project) throw new Error(`Workspace not found: ${id}`);
  return project;
}

function summarizeSnapshot(snapshot: ReturnType<ReturnType<typeof getAxonWorkspaceRuntime>["snapshot"]>, maxMessages = 6) {
  const rawMessages = Array.isArray(snapshot.state?.messages) ? snapshot.state.messages : [];
  const tail = rawMessages.slice(-Math.max(1, Math.min(20, maxMessages))).map((msg: any) => ({
    role: msg.role,
    status: msg.status || "done",
    content: typeof msg.content === "string" ? msg.content.slice(-3000) : "",
    notice: msg.notice || undefined,
  }));
  const edits = Array.isArray(snapshot.state?.meta?.edits) ? snapshot.state.meta.edits : [];
  return {
    busy: Boolean(snapshot.state?.busy),
    sessionTitle: snapshot.state?.meta?.sessionTitle || "",
    messageCount: rawMessages.length,
    editsCount: edits.length,
    edits: edits.slice(-20),
    messages: tail,
  };
}

export async function executeOrchestratorTool(
  call: OrchestratorToolCall,
  signal?: AbortSignal
): Promise<OrchestratorToolResult> {
  try {
    const args = call.args || {};

    if (call.name === "read_prompt_files") {
      const files = listPromptFiles().map((f) => ({ filename: f.filename, content: f.content, updatedAt: f.updatedAt }));
      return { ok: true, data: { files } };
    }

    if (call.name === "save_prompt_file") {
      const filename = String(args.filename || "").trim();
      const content = String(args.content ?? "");
      const append = Boolean(args.append);
      if (!filename) throw new Error("filename is required.");
      const saved = savePromptFile(filename, content, append);
      return { ok: true, data: { filename: saved.filename, updatedAt: saved.updatedAt, append } };
    }

    if (call.name === "list_connectors") {
      const connectors = await listConnectors();
      return { ok: true, data: { connectors } };
    }

    if (call.name === "invoke_connector") {
      const connectorId = String(args.connectorId || "").trim();
      const action = String(args.action || "").trim();
      const payload = args.payload && typeof args.payload === "object" ? args.payload : {};
      if (!connectorId || !action) throw new Error("connectorId and action are required.");
      const connector = getStoredConnector(connectorId);
      if (!connector) throw new Error(`Connector not found: ${connectorId}`);
      if (connector.status === "disconnected") {
        throw new Error(`Connector "${connector.name}" is disconnected.`);
      }
      if (connector.type !== "http" || !connector.config?.endpoint) {
        throw new Error(`Connector "${connector.name}" (${connector.type}) has no callable HTTP endpoint.`);
      }
      const res = await fetch(connector.config.endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(connector.config.headers || {}),
        },
        body: JSON.stringify({ action, payload }),
        signal,
      });
      const text = await res.text();
      let parsed: unknown = text;
      try {
        parsed = JSON.parse(text);
      } catch {
        // plain text response
      }
      if (!res.ok) throw new Error(`Connector returned HTTP ${res.status}: ${text.slice(0, 300)}`);
      return { ok: true, data: { connectorId, action, response: parsed } };
    }

    if (call.name === "register_workspace") {
      const targetPath = String(args.path || "").trim();
      if (!targetPath) throw new Error("path is required.");
      const project = await addAxonProject(targetPath, typeof args.name === "string" ? args.name : undefined);
      return { ok: true, data: { project } };
    }

    if (call.name === "list_workspaces") {
      const projects = await listAxonProjects();
      const workspaces = await Promise.all(
        projects.map(async (project) => ({
          id: project.id,
          name: project.name,
          path: project.path,
          agents: await listProjectAgents(project.id, project.path),
        }))
      );
      return { ok: true, data: { workspaces } };
    }

    if (call.name === "spawn_agent") {
      const project = await resolveProject(String(args.projectId || ""));
      const result = await spawnProjectAgent(project.id, project.path);
      return { ok: true, data: { projectId: project.id, projectName: project.name, ...result } };
    }

    if (call.name === "stop_agent") {
      const project = await resolveProject(String(args.projectId || ""));
      const agentId = String(args.agentId || "").trim();
      if (!agentId) throw new Error("agentId is required.");
      const stopped = await stopProjectAgent(project.id, agentId);
      if (!stopped) throw new Error(`Agent ${agentId} is not running or cannot be stopped.`);
      return {
        ok: true,
        data: { projectId: project.id, agentId, stopped: true, agents: await listProjectAgents(project.id) },
      };
    }

    if (call.name === "send_to_agent") {
      const project = await resolveProject(String(args.projectId || ""));
      const agentId = String(args.agentId || "main").trim() || "main";
      const prompt = String(args.prompt || "").trim();
      if (!prompt) throw new Error("prompt is required.");
      const runtime = getAxonWorkspaceRuntime(project.id, project.path, agentId);
      await runtime.start();
      if (runtime.isBusy) {
        throw new Error(`Agent ${agentId} in ${project.name} is currently busy. Spawn another agent or wait.`);
      }
      await runtime.receive({ type: "ask", prompt });
      return {
        ok: true,
        data: { projectId: project.id, projectName: project.name, agentId, status: runtime.status },
      };
    }

    if (call.name === "read_agent") {
      const project = await resolveProject(String(args.projectId || ""));
      const agentId = String(args.agentId || "main").trim() || "main";
      const waitForDone = Boolean(args.waitForDone);
      const timeoutSec = Math.max(5, Math.min(300, Number(args.timeoutSec) || 90));
      const maxMessages = Number(args.maxMessages) || 6;

      let runtime = peekAxonWorkspaceRuntime(project.id, agentId);
      if (!runtime) {
        runtime = getAxonWorkspaceRuntime(project.id, project.path, agentId);
        await runtime.start();
      }

      if (waitForDone) {
        const deadline = Date.now() + timeoutSec * 1000;
        while (runtime.isBusy && Date.now() < deadline && !signal?.aborted) {
          await new Promise((resolve) => setTimeout(resolve, 600));
        }
      }

      return {
        ok: true,
        data: {
          projectId: project.id,
          projectName: project.name,
          agentId,
          status: runtime.status,
          alive: runtime.isAlive,
          ...summarizeSnapshot(runtime.snapshot(), maxMessages),
        },
      };
    }

    if (call.name === "cancel_agent") {
      const project = await resolveProject(String(args.projectId || ""));
      const agentId = String(args.agentId || "main").trim() || "main";
      const runtime = peekAxonWorkspaceRuntime(project.id, agentId);
      if (!runtime || !runtime.isAlive) {
        return { ok: true, data: { projectId: project.id, agentId, cancelled: false, status: "idle" } };
      }
      await runtime.receive({ type: "cancel" });
      return { ok: true, data: { projectId: project.id, agentId, cancelled: true, status: runtime.status } };
    }

    return { ok: false, error: `Unknown tool: ${call.name}` };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Tool execution failed." };
  }
}

export function extractToolCalls(text: string): OrchestratorToolCall[] {
  const calls: OrchestratorToolCall[] = [];
  const regex = /<tool_call>\s*([\s\S]*?)\s*<\/tool_call>/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    try {
      const parsed = JSON.parse(match[1]) as { name?: unknown; args?: unknown };
      if (typeof parsed.name === "string" && parsed.name.trim()) {
        calls.push({
          name: parsed.name.trim(),
          args: parsed.args && typeof parsed.args === "object" ? (parsed.args as Record<string, unknown>) : {},
        });
      }
    } catch {
      // ignore malformed tool block
    }
  }
  return calls;
}

export function stripToolCalls(text: string): string {
  return text.replace(/<tool_call>[\s\S]*?<\/tool_call>/g, "").trim();
}

export type Project = { id: string; name: string; path: string; managed?: boolean };

export type ProjectSession = { id: string; path: string; title: string; cwd?: string; current: boolean; updatedAt: string };

export type ToolStatus = "running" | "done" | "error";

/** One renderable piece of an assistant turn, shared by Axon sessions and the orchestrator. */
export type Block =
  | { kind: "text"; id: string; text: string }
  | { kind: "thinking"; id: string; text: string }
  | { kind: "tool"; id: string; name: string; args: unknown; result: unknown; status: ToolStatus; steps?: string[] }
  | { kind: "error"; id: string; text: string };

export type Turn = { id: string; role: "user" | "assistant"; text: string; blocks: Block[]; running: boolean };

export type Usage = { prompt: number; completion: number; cost: number; cached: number };

export type WorkspaceSnapshot = {
  revision: number;
  activeSessionPath: string;
  projectSessions: ProjectSession[];
  state: {
    busy: boolean;
    messages: AxonMessage[];
    meta: { status?: string; provider?: string; model?: string; error?: string; usage?: Partial<Usage>; contextLimit?: number };
  };
};

export type AxonMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  status?: string;
  events?: Array<{ id: string; kind: string; text?: string; name?: string; args?: unknown; result?: unknown; status?: string; steps?: string[] }>;
};

export type Model = { id: string; name: string; contextLength: number; promptPrice: number; completionPrice: number };

export type OrchestratorSummary = { id: string; title: string; updatedAt: string; messageCount: number };

export type OrchestratorMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  notes?: string[];
  tools?: Array<{ id: string; name: string; args: unknown; status: "running" | "ok" | "error"; data?: unknown; error?: string }>;
  error?: string;
};

export type GitHubRepo = { fullName: string; name: string; description: string; pushedAt: string; private: boolean; localPath: string };

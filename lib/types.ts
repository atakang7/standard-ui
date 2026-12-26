export type Project = { id: string; name: string; path: string; managed?: boolean; lastUsedAt?: string };

/** One Axon on a project: "main", or a thread added to work alongside it. */
export type Thread = { id: string; title: string; busy: boolean; status: "idle" | "working" | "done" };

export type ToolStatus = "running" | "done" | "error";

/** One renderable piece of an assistant turn, shared by Axon sessions and the orchestrator. */
export type Block =
  | { kind: "text"; id: string; text: string }
  | { kind: "thinking"; id: string; text: string }
  | { kind: "tool"; id: string; name: string; args: unknown; result: unknown; status: ToolStatus; steps?: string[] }
  | { kind: "error"; id: string; text: string };

export type Turn = { id: string; role: "user" | "assistant"; text: string; blocks: Block[]; running: boolean; meta?: ChatTurnMeta };

export type Usage = { prompt: number; completion: number; cost: number; cached: number };

export type WorkspaceSnapshot = {
  revision: number;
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

export type Model = {
  id: string;
  name: string;
  provider: string;
  description: string;
  contextLength: number;
  maxCompletionTokens: number;
  promptPrice: number;
  completionPrice: number;
  inputModalities: string[];
  outputModalities: string[];
  supportsReasoning: boolean;
  supportsTools: boolean;
  supportsStructured: boolean;
  isFree: boolean;
  supportedParameters?: string[];
};

/** Full OpenRouter Chat Completions configuration exposed in normal chats. */
export type OpenRouterSettings = {
  // Reasoning / Thinking
  reasoningEffort?: "" | "none" | "minimal" | "low" | "medium" | "high" | "xhigh" | "max";
  reasoningMaxTokens?: number;
  reasoningExclude?: boolean;

  // Web Search & Plugins
  webSearch?: boolean;
  webMaxResults?: number;
  webEngine?: "" | "native" | "exa";
  responseHealing?: boolean;

  // Output & Context
  verbosity?: "" | "low" | "medium" | "high" | "max";
  maxTokens?: number;
  middleOut?: boolean;
  jsonMode?: boolean;
  stop?: string;

  // Sampling
  temperature?: number;
  topP?: number;
  topK?: number;
  minP?: number;
  topA?: number;
  frequencyPenalty?: number;
  presencePenalty?: number;
  repetitionPenalty?: number;
  seed?: number;

  // Provider Routing
  providerSort?: "" | "price" | "throughput" | "latency";
  providerOrder?: string;
  providerOnly?: string;
  providerIgnore?: string;
  providerQuantizations?: string;
  providerAllowFallbacks?: boolean;
  providerRequireParameters?: boolean;
  providerDataCollection?: "" | "allow" | "deny";
  providerZdr?: boolean;
  fallbackModels?: string;
};

/** A stored conversation as the sidebar lists it. */
export type SessionSummary = { id: string; title: string; updatedAt: string; messageCount: number };

export type OrchestratorMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  notes?: string[];
  tools?: Array<{ id: string; name: string; args: unknown; status: "running" | "ok" | "error"; data?: unknown; error?: string }>;
  error?: string;
};

/** Per-turn OpenRouter telemetry returned on stream completion. */
export type ChatTurnMeta = {
  model?: string;
  provider?: string;
  promptTokens?: number;
  completionTokens?: number;
  cachedTokens?: number;
  reasoningTokens?: number;
  cost?: number;
  ttftMs?: number;
  totalMs?: number;
  tps?: number;
};

/** A plain model chat: no project, no tools. */
export type ChatMessage = { id: string; role: "user" | "assistant"; content: string; thinking?: string; error?: string; createdAt?: string; meta?: ChatTurnMeta };

export type GitHubRepo = { fullName: string; name: string; description: string; pushedAt: string; private: boolean; localPath: string };

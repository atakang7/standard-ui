import { sessionStore } from "./session-store";

export type OrchestratorToolStep = {
  id: string;
  name: string;
  args: Record<string, unknown>;
  status: "running" | "ok" | "error";
  data?: unknown;
  error?: string;
};

export type OrchestratorSessionMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  notes?: string[];
  tools?: OrchestratorToolStep[];
  error?: string;
  createdAt: string;
};

export const orchestratorSessions = sessionStore<OrchestratorSessionMessage>("orchestrator", "orch");

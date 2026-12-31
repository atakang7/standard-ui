// Normalizes what the Axon runtime reports about tool calls, token usage and
// goals into the shapes the workspace keeps and the UI renders.
import { uid } from "./axon-util";

export function tool(raw: any) {
  return {
    id: raw?.ID || raw?.id || uid("tool"),
    name: raw?.Name || raw?.name || "tool",
    args: raw?.Args ?? raw?.args ?? "",
    result: raw?.Result ?? raw?.result ?? "",
  };
}

/** Tools whose output only lists or quotes file names. */
export const READ_ONLY = new Set(["read", "read_file", "search", "grep", "glob", "view_image", "todo_write", "explore", "brother", "council"]);

/** A call's arguments as plain text, so escaped quotes do not hide a path. */
export function argText(args: unknown): string {
  try {
    const parsed = typeof args === "string" ? JSON.parse(args) : args;
    return Object.values((parsed as Record<string, unknown>) || {}).filter((value) => typeof value === "string").join("\n");
  } catch {
    return String(args || "");
  }
}

export function toolPath(args: unknown): string {
  try {
    const parsed = (typeof args === "string" ? JSON.parse(args) : args) as { path?: unknown } | null;
    return String(parsed?.path || "");
  } catch {
    return "";
  }
}

export function normalizeUsage(usage: any = {}) {
  return {
    prompt: usage.PromptTokens ?? usage.prompt_tokens ?? usage.prompt ?? 0,
    completion: usage.CompletionTokens ?? usage.completion_tokens ?? usage.completion ?? 0,
    cost: usage.Cost ?? usage.cost ?? 0,
    cached: usage.CachedTokens ?? usage.cached_tokens ?? usage.cached ?? 0,
  };
}

// An event carries one call's usage; the session total is their sum.
export function addUsage(total: any = {}, event: any = {}) {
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

/** Axon reports every message that changed files as a goal with one automatic "check". Only criteria someone recorded make it a goal that was set. */
export function setGoal(goal: any) {
  return goal?.criteria?.some((c: any) => c?.id !== "check") ? goal : null;
}

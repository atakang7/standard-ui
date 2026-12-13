import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

const BASE_URL = "https://openrouter.ai/api/v1";
const MODELS_TTL_MS = 10 * 60 * 1000;
/** OpenRouter holds credits for the longest answer allowed, so an open-ended request fails on a low balance. */
const MAX_ANSWER_TOKENS = 8000;

export type OpenRouterModel = {
  id: string;
  name: string;
  contextLength: number;
  promptPrice: number;
  completionPrice: number;
};

export type ChatTurn = { role: "system" | "user" | "assistant"; content: string };

function readEnvValue(file: string, key: string) {
  try {
    const line = readFileSync(file, "utf8")
      .split(/\r?\n/)
      .find((entry) => entry.trim().startsWith(`${key}=`));
    return line ? line.slice(line.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "") : "";
  } catch {
    return "";
  }
}

/** Axon's own .env key first, so the orchestrator and Axon always share one working key; env as fallback. */
export function openRouterKey() {
  const files = [process.env.AXON_ENV?.trim(), path.join(homedir(), ".config", "axon", ".env")].filter(Boolean) as string[];
  for (const file of files) {
    const value = readEnvValue(file, "OPENROUTER_API_KEY");
    if (value) return value;
  }
  return process.env.OPENROUTER_API_KEY?.trim() || "";
}

function headers() {
  const key = openRouterKey();
  if (!key) throw new Error("OPENROUTER_API_KEY is not set.");
  return {
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
    "X-Title": "OAI",
  };
}

let modelCache: { at: number; models: OpenRouterModel[] } | null = null;

export async function listModels(): Promise<OpenRouterModel[]> {
  if (modelCache && Date.now() - modelCache.at < MODELS_TTL_MS) return modelCache.models;
  const response = await fetch(`${BASE_URL}/models`, { headers: headers(), cache: "no-store" });
  if (!response.ok) throw new Error(`OpenRouter models failed (${response.status}).`);
  const body = (await response.json()) as { data?: any[] };
  const models = (body.data ?? []).map((item) => ({
    id: String(item.id),
    name: String(item.name || item.id),
    contextLength: Number(item.context_length) || 0,
    promptPrice: Number(item.pricing?.prompt) * 1e6 || 0,
    completionPrice: Number(item.pricing?.completion) * 1e6 || 0,
  }));
  modelCache = { at: Date.now(), models };
  return models;
}

/** One non-streaming completion; the orchestrator parses tool calls from the full text. */
export async function complete(options: { model: string; messages: ChatTurn[]; signal?: AbortSignal }) {
  const response = await fetch(`${BASE_URL}/chat/completions`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ model: options.model, messages: options.messages }),
    signal: options.signal,
  });
  const body = (await response.json().catch(() => ({}))) as any;
  if (!response.ok || body.error) {
    throw new Error(body.error?.message || `OpenRouter request failed (${response.status}).`);
  }
  return String(body.choices?.[0]?.message?.content ?? "");
}

/** A completion as it is written: pieces of the model's thinking and of its answer. */
export async function* streamChat(options: { model: string; messages: ChatTurn[]; signal?: AbortSignal }) {
  const response = await fetch(`${BASE_URL}/chat/completions`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ model: options.model, messages: options.messages, max_tokens: MAX_ANSWER_TOKENS, stream: true }),
    signal: options.signal,
  });
  if (!response.ok || !response.body) {
    const body = (await response.json().catch(() => ({}))) as any;
    throw new Error(body.error?.message || `OpenRouter request failed (${response.status}).`);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const data = line.startsWith("data:") ? line.slice(5).trim() : "";
      if (!data || data === "[DONE]") continue; // the rest are keep-alive comments
      const chunk = JSON.parse(data) as any;
      if (chunk.error) throw new Error(chunk.error.message || "The model stopped with an error.");
      const delta = chunk.choices?.[0]?.delta ?? {};
      const part = { text: String(delta.content ?? ""), thinking: String(delta.reasoning ?? "") };
      if (part.text || part.thinking) yield part;
    }
  }
}

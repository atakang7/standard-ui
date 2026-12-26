import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import type { OpenRouterSettings } from "../../../lib/types";

const BASE_URL = "https://openrouter.ai/api/v1";
const MODELS_TTL_MS = 10 * 60 * 1000;
/** OpenRouter holds credits for the longest answer allowed, so an open-ended request fails on a low balance. */
const MAX_ANSWER_TOKENS = 8000;

export type OpenRouterModel = {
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
  supportedParameters: string[];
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

/** Axon's own .env key first, so OAI and Axon always share one working key; env as fallback. */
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

function splitCsv(value?: string): string[] {
  if (!value) return [];
  return value.split(",").map((s) => s.trim()).filter(Boolean);
}

function finiteNum(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

/** Build the OpenRouter /chat/completions request body, omitting unset fields so upstream defaults apply. */
export function buildChatPayload(model: string, messages: ChatTurn[], settings?: OpenRouterSettings): Record<string, unknown> {
  const s = settings ?? {};
  const payload: Record<string, unknown> = {
    model,
    messages,
    max_tokens: finiteNum(s.maxTokens) && (s.maxTokens as number) > 0 ? Math.round(s.maxTokens as number) : MAX_ANSWER_TOKENS,
    stream: true,
    stream_options: { include_usage: true },
  };

  // Reasoning / Thinking
  const reasoning: Record<string, unknown> = {};
  if (s.reasoningEffort) {
    if (s.reasoningEffort === "none") reasoning.enabled = false;
    else reasoning.effort = s.reasoningEffort;
  }
  const rMax = finiteNum(s.reasoningMaxTokens);
  if (rMax && rMax > 0) reasoning.max_tokens = Math.round(rMax);
  if (s.reasoningExclude) reasoning.exclude = true;
  if (Object.keys(reasoning).length) payload.reasoning = reasoning;

  // Plugins (Web search, Response healing)
  const plugins: Array<Record<string, unknown>> = [];
  if (s.webSearch) {
    const web: Record<string, unknown> = { id: "web" };
    const maxResults = finiteNum(s.webMaxResults);
    if (maxResults && maxResults > 0) web.max_results = Math.round(maxResults);
    if (s.webEngine) web.engine = s.webEngine;
    plugins.push(web);
  }
  if (s.responseHealing) plugins.push({ id: "response-healing" });
  if (plugins.length) payload.plugins = plugins;

  // Output & Context
  if (s.verbosity) payload.verbosity = s.verbosity;
  if (s.middleOut) payload.transforms = ["middle-out"];
  if (s.jsonMode) payload.response_format = { type: "json_object" };
  const stopSeqs = splitCsv(s.stop);
  if (stopSeqs.length) payload.stop = stopSeqs;

  // Sampling
  const temp = finiteNum(s.temperature);
  if (temp !== undefined) payload.temperature = temp;
  const topP = finiteNum(s.topP);
  if (topP !== undefined) payload.top_p = topP;
  const topK = finiteNum(s.topK);
  if (topK !== undefined) payload.top_k = Math.round(topK);
  const minP = finiteNum(s.minP);
  if (minP !== undefined) payload.min_p = minP;
  const topA = finiteNum(s.topA);
  if (topA !== undefined) payload.top_a = topA;
  const freqPen = finiteNum(s.frequencyPenalty);
  if (freqPen !== undefined) payload.frequency_penalty = freqPen;
  const presPen = finiteNum(s.presencePenalty);
  if (presPen !== undefined) payload.presence_penalty = presPen;
  const repPen = finiteNum(s.repetitionPenalty);
  if (repPen !== undefined) payload.repetition_penalty = repPen;
  const seed = finiteNum(s.seed);
  if (seed !== undefined) payload.seed = Math.round(seed);

  // Provider routing
  const provider: Record<string, unknown> = {};
  if (s.providerSort) provider.sort = s.providerSort;
  const order = splitCsv(s.providerOrder);
  if (order.length) provider.order = order;
  const only = splitCsv(s.providerOnly);
  if (only.length) provider.only = only;
  const ignore = splitCsv(s.providerIgnore);
  if (ignore.length) provider.ignore = ignore;
  const quantizations = splitCsv(s.providerQuantizations);
  if (quantizations.length) provider.quantizations = quantizations;
  if (s.providerAllowFallbacks === false) provider.allow_fallbacks = false;
  if (s.providerRequireParameters) provider.require_parameters = true;
  if (s.providerDataCollection) provider.data_collection = s.providerDataCollection;
  if (s.providerZdr) provider.zdr = true;
  if (Object.keys(provider).length) payload.provider = provider;

  // Fallback models
  const fallbacks = splitCsv(s.fallbackModels);
  if (fallbacks.length) payload.models = [model, ...fallbacks.filter((m) => m !== model)];

  return payload;
}

let modelCache: { at: number; models: OpenRouterModel[] } | null = null;

export async function listModels(): Promise<OpenRouterModel[]> {
  if (modelCache && Date.now() - modelCache.at < MODELS_TTL_MS) return modelCache.models;
  const response = await fetch(`${BASE_URL}/models`, { headers: headers(), cache: "no-store" });
  if (!response.ok) throw new Error(`OpenRouter models failed (${response.status}).`);
  const body = (await response.json()) as { data?: any[] };
  const models = (body.data ?? []).map((item) => {
    const id = String(item.id);
    const provider = id.includes("/") ? id.split("/")[0] : "openrouter";
    const promptPrice = Number(item.pricing?.prompt) * 1e6 || 0;
    const completionPrice = Number(item.pricing?.completion) * 1e6 || 0;
    const params: string[] = Array.isArray(item.supported_parameters) ? item.supported_parameters.map(String) : [];
    const rawModality = String(item.architecture?.modality || "");
    const [inPart = "", outPart = ""] = rawModality.split("->");
    const inputModalities: string[] = Array.isArray(item.architecture?.input_modalities)
      ? item.architecture.input_modalities.map(String)
      : inPart
        ? inPart.split("+").map((s) => s.trim()).filter(Boolean)
        : ["text"];
    const outputModalities: string[] = Array.isArray(item.architecture?.output_modalities)
      ? item.architecture.output_modalities.map(String)
      : outPart
        ? outPart.split("+").map((s) => s.trim()).filter(Boolean)
        : ["text"];
    return {
      id,
      name: String(item.name || id),
      provider,
      description: String(item.description || "").replace(/\s+/g, " ").trim().slice(0, 220),
      contextLength: Number(item.context_length) || 0,
      maxCompletionTokens: Number(item.top_provider?.max_completion_tokens) || 0,
      promptPrice,
      completionPrice,
      inputModalities,
      outputModalities,
      supportsReasoning: params.includes("reasoning") || params.includes("include_reasoning"),
      supportsTools: params.includes("tools"),
      supportsStructured: params.includes("structured_outputs") || params.includes("response_format"),
      isFree: promptPrice === 0 && completionPrice === 0,
      supportedParameters: params,
    };
  });
  modelCache = { at: Date.now(), models };
  return models;
}

/** One non-streaming completion. */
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

/** A completion as it is written: pieces of the model's thinking, answer, and final OpenRouter usage/provider telemetry. */
export async function* streamChat(options: { model: string; messages: ChatTurn[]; settings?: OpenRouterSettings; signal?: AbortSignal }) {
  const startedAt = Date.now();
  const response = await fetch(`${BASE_URL}/chat/completions`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify(buildChatPayload(options.model, options.messages, options.settings)),
    signal: options.signal,
  });
  if (!response.ok || !response.body) {
    const body = (await response.json().catch(() => ({}))) as any;
    throw new Error(body.error?.message || `OpenRouter request failed (${response.status}).`);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let firstTokenAt = 0;
  let provider = "";
  let resolvedModel = options.model;
  let usage: { promptTokens?: number; completionTokens?: number; cachedTokens?: number; reasoningTokens?: number; cost?: number } | null = null;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const data = line.startsWith("data:") ? line.slice(5).trim() : "";
      if (!data || data === "[DONE]") continue;
      const chunk = JSON.parse(data) as any;
      if (chunk.error) throw new Error(chunk.error.message || "The model stopped with an error.");
      if (chunk.provider) provider = String(chunk.provider);
      if (chunk.model) resolvedModel = String(chunk.model);
      if (chunk.usage) {
        usage = {
          promptTokens: Number(chunk.usage.prompt_tokens) || 0,
          completionTokens: Number(chunk.usage.completion_tokens) || 0,
          cachedTokens: Number(chunk.usage.prompt_tokens_details?.cached_tokens) || 0,
          reasoningTokens: Number(chunk.usage.completion_tokens_details?.reasoning_tokens) || 0,
          cost: typeof chunk.usage.cost === "number" ? chunk.usage.cost : undefined,
        };
      }
      const delta = chunk.choices?.[0]?.delta ?? {};
      const text = String(delta.content ?? "");
      const thinking = String(delta.reasoning ?? delta.reasoning_content ?? "");
      if (text || thinking) {
        if (!firstTokenAt) firstTokenAt = Date.now();
        yield { text, thinking };
      }
    }
  }
  const totalMs = Math.max(1, Date.now() - startedAt);
  const ttftMs = firstTokenAt ? Math.max(0, firstTokenAt - startedAt) : totalMs;
  const genMs = Math.max(1, totalMs - ttftMs);
  const outTok = usage?.completionTokens || 0;
  const tps = outTok > 0 ? Math.round((outTok / (genMs / 1000)) * 10) / 10 : undefined;
  yield {
    text: "",
    thinking: "",
    meta: {
      model: resolvedModel,
      provider: provider || undefined,
      ...(usage || {}),
      ttftMs,
      totalMs,
      tps,
    },
  };
}

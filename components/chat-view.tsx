"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../lib/api";
import { streamLines } from "../lib/ndjson";
import { chatTurn } from "../lib/turns";
import type { ChatMessage, ChatTurnMeta, Model, Turn } from "../lib/types";
import { Composer } from "./composer";
import { formatContextLabel, formatModelPrice, ModelPicker, shortModelName } from "./model-picker";
import { Transcript } from "./transcript";

const MODEL_KEY = "oai_chat_model";
const SYSTEM_KEY = "oai_chat_system_v1";
const DEFAULT_MODEL = "anthropic/claude-sonnet-4";

/** An answer that takes longer than this is not coming. */
const ANSWER_MS = 10 * 60_000;

type StreamEvent =
  | { type: "session"; id: string }
  | { type: "thinking"; text: string }
  | { type: "text"; text: string }
  | { type: "meta"; meta: ChatTurnMeta }
  | { type: "error"; message: string };

function fmtTok(n: number) {
  return n >= 1000 ? `${(n / 1000).toFixed(n >= 100000 ? 0 : 1).replace(/\.0$/, "")}K` : String(n);
}

function fmtUsd(n: number) {
  return n === 0 ? "$0" : n < 0.01 ? `$${n.toFixed(4)}` : `$${n.toFixed(2)}`;
}

function Tag({ children }: { children: string }) {
  return (
    <span className="border border-[var(--line-strong)] bg-[var(--canvas)] px-1.5 py-0.5 font-[family-name:var(--font-code)] text-[10.5px] text-[var(--fg-2)]">
      {children}
    </span>
  );
}

/** Compact OpenRouter chat studio: 1-line model/capability/telemetry bar, optional system prompt, Local/ClickHouse storage. */
export function ChatView({
  sessionId,
  backend = "local",
  onSession,
}: {
  sessionId?: string;
  backend?: "local" | "clickhouse";
  onSession: (id: string) => void;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [live, setLive] = useState<ChatMessage | null>(null);
  const [model, setModel] = useState(DEFAULT_MODEL);
  const [modelMeta, setModelMeta] = useState<Model | null>(null);
  const [systemPrompt, setSystemPrompt] = useState("");
  const [systemOpen, setSystemOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const session = useRef<string | undefined>(undefined);
  const [loading, setLoading] = useState(Boolean(sessionId));
  const [waiting, setWaiting] = useState(false);

  useEffect(() => {
    setModel(localStorage.getItem(MODEL_KEY) || DEFAULT_MODEL);
    setSystemPrompt(localStorage.getItem(SYSTEM_KEY) || "");
  }, []);

  useEffect(() => {
    if (!sessionId || sessionId === session.current) return;
    session.current = sessionId;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let left = false;
    const load = () =>
      api<{ session: { messages: ChatMessage[] } }>(`/standard-ui/api/chat/sessions?id=${encodeURIComponent(sessionId)}&backend=${backend}`)
        .then(({ session: { messages: stored } }) => {
          if (left) return;
          setMessages(stored);
          const last = stored[stored.length - 1];
          const unanswered = last?.role === "user" && Date.now() - Date.parse(last.createdAt || "") < ANSWER_MS;
          setWaiting(unanswered);
          if (unanswered) timer = setTimeout(load, 1500);
        })
        .catch(() => {
          session.current = undefined;
        })
        .finally(() => {
          if (!left) setLoading(false);
        });
    void load();
    return () => {
      left = true;
      clearTimeout(timer);
      session.current = undefined;
    };
  }, [sessionId, backend]);

  const stop = useCallback(() => abortRef.current?.abort(), []);
  const handleModelChange = useCallback((id: string) => {
    setModel(id);
    localStorage.setItem(MODEL_KEY, id);
  }, []);

  async function send(prompt: string) {
    let draft: ChatMessage = { id: `a-${Date.now()}`, role: "assistant", content: "" };
    const update = (change: Partial<ChatMessage>) => {
      draft = { ...draft, ...change };
      setLive(draft);
    };
    setMessages((current) => [...current, { id: `u-${Date.now()}`, role: "user", content: prompt }]);
    setLive(draft);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      await streamLines<StreamEvent>(
        "/standard-ui/api/chat",
        { model, sessionId: session.current, prompt, backend, ...(systemPrompt.trim() ? { systemPrompt: systemPrompt.trim() } : {}) },
        controller.signal,
        (event) => {
          if (event.type === "session") {
            session.current = event.id;
            onSession(event.id);
          } else if (event.type === "thinking") update({ thinking: (draft.thinking ?? "") + event.text });
          else if (event.type === "text") update({ content: draft.content + event.text });
          else if (event.type === "meta") update({ meta: event.meta });
          else update({ error: event.message });
        },
      );
    } catch (caught) {
      update({ error: controller.signal.aborted ? "Interrupted" : caught instanceof Error ? caught.message : String(caught) });
    } finally {
      abortRef.current = null;
      setMessages((current) => [...current, draft]);
      setLive(null);
    }
  }

  const busy = Boolean(live) || waiting;
  const turns: Turn[] = useMemo(() => [...messages.map((item) => chatTurn(item)), ...(live ? [chatTurn(live, true)] : [])], [messages, live]);

  // Aggregate live OpenRouter session telemetry across turns.
  const stats = useMemo(() => {
    let cost = 0;
    let promptTokens = 0;
    let completionTokens = 0;
    let cachedTokens = 0;
    let lastProvider = "";
    let lastTps = 0;
    let hasCost = false;
    for (const m of messages) {
      if (!m.meta) continue;
      if (typeof m.meta.cost === "number") { cost += m.meta.cost; hasCost = true; }
      promptTokens += m.meta.promptTokens || 0;
      completionTokens += m.meta.completionTokens || 0;
      cachedTokens += m.meta.cachedTokens || 0;
      if (m.meta.provider) lastProvider = m.meta.provider;
      if (m.meta.tps) lastTps = m.meta.tps;
    }
    return { cost, hasCost, promptTokens, completionTokens, cachedTokens, lastProvider, lastTps };
  }, [messages]);

  const hasVision = Boolean(modelMeta?.inputModalities?.includes("image"));
  const hasAudio = Boolean(modelMeta?.inputModalities?.includes("audio"));
  const hasFile = Boolean(modelMeta?.inputModalities?.includes("file"));
  const providerName = stats.lastProvider || modelMeta?.provider || (model.includes("/") ? model.split("/")[0] : "openrouter");
  const priceText = modelMeta
    ? modelMeta.isFree
      ? "FREE"
      : `${formatModelPrice(modelMeta.promptPrice)}/${formatModelPrice(modelMeta.completionPrice)}`
    : "";

  const modelBar = (
    <div className="shrink-0 border-b border-[var(--line)] bg-[var(--rail)] px-4 py-1.5">
      <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <ModelPicker
            value={model}
            disabled={busy}
            placement="down"
            prominent
            onChange={handleModelChange}
            onResolve={setModelMeta}
          />
          <Tag>{providerName.toUpperCase()}</Tag>
          {modelMeta?.contextLength ? <Tag>{`${formatContextLabel(modelMeta.contextLength)} ctx`}</Tag> : null}
          {priceText ? <Tag>{priceText}</Tag> : null}
          {modelMeta?.supportsReasoning ? <Tag>Reasoning</Tag> : null}
          {hasVision ? <Tag>Vision</Tag> : null}
          {hasFile ? <Tag>Files</Tag> : null}
          {hasAudio ? <Tag>Audio</Tag> : null}
          {modelMeta?.supportsTools ? <Tag>Tools</Tag> : null}
        </div>

        <div className="flex items-center gap-2 font-[family-name:var(--font-code)] text-[11px] text-[var(--muted)] tabular-nums">
          {stats.hasCost || stats.promptTokens || stats.completionTokens ? (
            <span
              className="flex items-center gap-1.5"
              title={`Prompt: ${stats.promptTokens} · Completion: ${stats.completionTokens} · Cached: ${stats.cachedTokens}`}
            >
              {stats.hasCost ? <strong className="font-semibold text-[var(--fg)]">{fmtUsd(stats.cost)}</strong> : null}
              <span>{`${fmtTok(stats.promptTokens)}/${fmtTok(stats.completionTokens)}`}</span>
              {stats.cachedTokens > 0 ? <span className="text-[var(--ok)]">{`${Math.round((stats.cachedTokens / Math.max(1, stats.promptTokens)) * 100)}% cache`}</span> : null}
              {stats.lastTps > 0 ? <span>{`${stats.lastTps}t/s`}</span> : null}
            </span>
          ) : null}
          <button
            type="button"
            onClick={() => setSystemOpen((open) => !open)}
            className={`border px-1.5 py-0.5 text-[10.5px] ${
              systemOpen || systemPrompt.trim()
                ? "border-[var(--fg)] bg-[var(--active)] font-semibold text-[var(--fg)]"
                : "border-[var(--line-strong)] text-[var(--muted)] hover:border-[var(--fg)] hover:text-[var(--fg)]"
            }`}
            title="System instructions"
          >
            Sys{systemPrompt.trim() ? " ●" : ""}
          </button>
        </div>
      </div>

      {systemOpen ? (
        <div className="mx-auto mt-1.5 w-full max-w-3xl">
          <textarea
            value={systemPrompt}
            onChange={(e) => {
              setSystemPrompt(e.target.value);
              localStorage.setItem(SYSTEM_KEY, e.target.value);
            }}
            rows={2}
            placeholder="System instructions (optional)…"
            className="w-full resize-y border border-[var(--line-strong)] bg-[var(--canvas)] px-2.5 py-1.5 text-[13px] text-[var(--fg)] placeholder:text-[var(--subtle)]"
          />
        </div>
      ) : null}
    </div>
  );

  const composer = (
    <Composer
      busy={busy}
      placeholder={turns.length ? "Reply…" : `Ask ${modelMeta ? shortModelName(modelMeta.name) : "model"}…`}
      onSend={send}
      onStop={stop}
      left={
        <span className="truncate px-1.5 font-[family-name:var(--font-code)] text-[11px] text-[var(--muted)] tabular-nums">
          {stats.hasCost ? `${fmtUsd(stats.cost)} · ` : ""}
          {modelMeta ? `${formatContextLabel(modelMeta.contextLength)} ctx · ${priceText}` : model}
        </span>
      }
      right={<ModelPicker value={model} disabled={busy} onChange={handleModelChange} />}
    />
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {modelBar}

      {!turns.length ? (
        <div className="flex min-h-0 flex-1 flex-col justify-center px-6 pb-20">
          {loading ? null : (
            <div className="mx-auto flex w-full max-w-3xl flex-col gap-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-l-2 border-[var(--fg)] pl-3">
                <div className="flex items-center gap-2">
                  <span className="text-[17px] font-bold tracking-[-0.02em] text-[var(--fg)]">
                    {modelMeta ? shortModelName(modelMeta.name) : model.split("/").pop()}
                  </span>
                  <span className="font-[family-name:var(--font-code)] text-[11.5px] text-[var(--muted)]">{model}</span>
                </div>
                {modelMeta?.maxCompletionTokens ? (
                  <span className="font-[family-name:var(--font-code)] text-[11px] text-[var(--muted)]">
                    max {formatContextLabel(modelMeta.maxCompletionTokens)} out
                  </span>
                ) : null}
              </div>
              {modelMeta?.description ? (
                <p className="line-clamp-2 pl-3.5 text-[13px] text-[var(--muted)]">{modelMeta.description}</p>
              ) : null}
              <div className="pt-1">{composer}</div>
            </div>
          )}
        </div>
      ) : (
        <>
          <Transcript turns={turns} busy={busy} status={live?.content ? "Writing" : "Thinking"} />
          <div className="pb-4">{composer}</div>
        </>
      )}
    </div>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../lib/api";
import { streamLines } from "../lib/ndjson";
import { chatTurn } from "../lib/turns";
import type { ChatMessage, ChatTurnMeta, Model, OpenRouterSettings, Turn } from "../lib/types";
import { Composer } from "./composer";
import { GlobeIcon, SidebarIcon, SlidersIcon } from "./icons";
import { formatContextLabel, formatModelPrice, ModelPicker, shortModelName } from "./model-picker";
import { activeSummaryTags, countActiveSettings, OpenRouterControls } from "./openrouter-controls";
import { Transcript } from "./transcript";
import { Trouble } from "./trouble";

const MODEL_KEY = "oai_chat_model";
const SYSTEM_KEY = "oai_chat_system_v1";
const SETTINGS_KEY = "oai_or_settings_v1";
const DEFAULT_MODEL = "anthropic/claude-sonnet-4";

/** An answer that takes longer than this is not coming. */
const ANSWER_MS = 10 * 60_000;

type StreamEvent =
  | { type: "session"; id: string }
  | { type: "thinking"; text: string }
  | { type: "text"; text: string }
  | { type: "meta"; meta: ChatTurnMeta }
  | { type: "error"; message: string };

const QUICK_THINK: Array<{ id: NonNullable<OpenRouterSettings["reasoningEffort"]>; label: string }> = [
  { id: "", label: "Think" },
  { id: "low", label: "Low" },
  { id: "medium", label: "Med" },
  { id: "high", label: "High" },
  { id: "max", label: "Max" },
  { id: "none", label: "Off" },
];

function fmtTok(n: number) {
  return n >= 1000 ? `${(n / 1000).toFixed(n >= 100000 ? 0 : 1).replace(/\.0$/, "")}K` : String(n);
}

function fmtUsd(n: number) {
  return n === 0 ? "$0" : n < 0.01 ? `$${n.toFixed(4)}` : `$${n.toFixed(2)}`;
}

function Cap({ code, title }: { code: string; title: string }) {
  return (
    <span
      title={title}
      className="rounded-[3px] bg-[var(--hover)] px-1 py-[1px] font-[family-name:var(--font-code)] text-[10px] font-semibold text-[var(--fg-2)]"
    >
      {code}
    </span>
  );
}

/** Compact OpenRouter chat: single 44px topbar + full OpenRouter controls popover + Axon-style bottom telemetry line. */
export function ChatView({
  sessionId,
  title,
  backend = "local",
  sidebarOpen = true,
  onOpenSidebar,
  onSession,
}: {
  sessionId?: string;
  title?: string;
  backend?: "local" | "clickhouse";
  sidebarOpen?: boolean;
  onOpenSidebar?: () => void;
  onSession: (id: string) => void;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [live, setLive] = useState<ChatMessage | null>(null);
  const [model, setModel] = useState(DEFAULT_MODEL);
  const [modelMeta, setModelMeta] = useState<Model | null>(null);
  const [systemPrompt, setSystemPrompt] = useState("");
  const [settings, setSettings] = useState<OpenRouterSettings>({});
  const [controlsOpen, setControlsOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const session = useRef<string | undefined>(undefined);
  const [loading, setLoading] = useState(Boolean(sessionId));
  const [waiting, setWaiting] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [loadTry, setLoadTry] = useState(0);

  useEffect(() => {
    setModel(localStorage.getItem(MODEL_KEY) || DEFAULT_MODEL);
    setSystemPrompt(localStorage.getItem(SYSTEM_KEY) || "");
    try {
      const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
      if (saved && typeof saved === "object") setSettings(saved as OpenRouterSettings);
    } catch {
      // ignore malformed localStorage
    }
  }, []);

  const updateSettings = useCallback((patch: Partial<OpenRouterSettings>) => {
    setSettings((current) => {
      const next = { ...current, ...patch };
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const updateSystemPrompt = useCallback((value: string) => {
    setSystemPrompt(value);
    localStorage.setItem(SYSTEM_KEY, value);
  }, []);

  const resetSettings = useCallback(() => {
    setSettings({});
    setSystemPrompt("");
    localStorage.removeItem(SETTINGS_KEY);
    localStorage.removeItem(SYSTEM_KEY);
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
          setLoadError("");
          setMessages(stored);
          const last = stored[stored.length - 1];
          const unanswered = last?.role === "user" && Date.now() - Date.parse(last.createdAt || "") < ANSWER_MS;
          setWaiting(unanswered);
          if (unanswered) timer = setTimeout(load, 1500);
        })
        .catch((caught: Error) => {
          if (left) return;
          setWaiting(false);
          setLoadError(caught.message);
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
  }, [sessionId, backend, loadTry]);

  const stop = useCallback(() => abortRef.current?.abort(), []);
  const handleModelChange = useCallback((id: string) => {
    setModel(id);
    localStorage.setItem(MODEL_KEY, id);
  }, []);

  function retry() {
    const asked = messages[messages.length - 2];
    if (asked?.role !== "user") return;
    setMessages((current) => current.slice(0, -2));
    void send(asked.content, true);
  }

  async function send(prompt: string, again = false) {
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
        {
          model,
          sessionId: session.current,
          prompt,
          ...(again ? { retry: true } : {}),
          backend,
          ...(systemPrompt.trim() ? { systemPrompt: systemPrompt.trim() } : {}),
          settings,
        },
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
      ? "free"
      : `${formatModelPrice(modelMeta.promptPrice)}/${formatModelPrice(modelMeta.completionPrice)}`
    : "";
  const ctxPct = modelMeta?.contextLength && stats.promptTokens
    ? Math.min(100, Math.round((stats.promptTokens / modelMeta.contextLength) * 100))
    : 0;

  const activeCount = useMemo(() => countActiveSettings(settings, systemPrompt), [settings, systemPrompt]);
  const summaryTags = useMemo(() => activeSummaryTags(settings), [settings]);

  const showQuickThink = Boolean(modelMeta?.supportsReasoning || settings.reasoningEffort);

  const topBar = (
    <header className="relative shrink-0">
      <div className="flex h-[44px] items-center justify-between gap-2 px-4">
        <div className="flex min-w-0 items-center gap-2">
          {!sidebarOpen && onOpenSidebar ? (
            <button
              type="button"
              onClick={onOpenSidebar}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--fg)]"
              aria-label="Show sidebar"
              title="Show sidebar"
            >
              <SidebarIcon size={16} />
            </button>
          ) : null}
          <ModelPicker
            value={model}
            disabled={busy}
            placement="down"
            prominent
            onChange={handleModelChange}
            onResolve={setModelMeta}
          />
          {title ? (
            <span className="hidden min-w-0 truncate text-[13px] text-[var(--muted)] lg:inline light:!hidden" title={title}>
              · {title}
            </span>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1.5 text-[11.5px] text-[var(--muted)] tabular-nums">
          <span className="hidden items-center gap-1.5 xl:inline-flex light:!hidden" title={model}>
            <span>{providerName}</span>
            {modelMeta?.contextLength ? <><span>·</span><span>{formatContextLabel(modelMeta.contextLength)}</span></> : null}
            {priceText ? <><span>·</span><span>{priceText}</span></> : null}
          </span>
          <span className="hidden items-center gap-0.5 md:inline-flex light:!hidden">
            {modelMeta?.supportsReasoning ? <Cap code="R" title="Reasoning" /> : null}
            {hasVision ? <Cap code="V" title="Vision" /> : null}
            {modelMeta?.supportsTools ? <Cap code="T" title="Tools" /> : null}
            {hasFile ? <Cap code="F" title="Files" /> : null}
            {hasAudio ? <Cap code="A" title="Audio" /> : null}
          </span>

          {showQuickThink ? (
            <select
              aria-label="Reasoning effort"
              title="Reasoning / thinking effort"
              disabled={busy}
              value={settings.reasoningEffort ?? ""}
              onChange={(e) => updateSettings({ reasoningEffort: e.target.value as OpenRouterSettings["reasoningEffort"] })}
              className={`light:hidden h-7 cursor-pointer rounded-[8px] border px-1.5 text-[11px] ${
                settings.reasoningEffort
                  ? "border-transparent bg-[var(--active)] text-[var(--fg)]"
                  : "border-transparent bg-[var(--canvas)] text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--fg)]"
              }`}
            >
              {QUICK_THINK.map((opt) => (
                <option key={opt.id || "_auto"} value={opt.id}>
                  {opt.id ? `Think: ${opt.label}` : "Think: Auto"}
                </option>
              ))}
            </select>
          ) : null}

          <button
            type="button"
            disabled={busy}
            onClick={() => updateSettings({ webSearch: !settings.webSearch })}
            className={`inline-flex h-7 items-center gap-1 rounded-[8px] border px-1.5 text-[11px] light:hidden ${
              settings.webSearch
                ? "border-transparent bg-[var(--active)] text-[var(--fg)]"
                : "border-transparent text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--fg)]"
            }`}
            title="Toggle OpenRouter Web Search (:online)"
          >
            <GlobeIcon size={13} />
            <span className="hidden sm:inline light:!hidden">Web</span>
          </button>

          <button
            type="button"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={() => setControlsOpen((open) => !open)}
            className={`inline-flex h-7 items-center gap-1 rounded-[8px] border px-2 text-[11px] light:hidden ${
              controlsOpen || activeCount > 0
                ? "border-transparent bg-[var(--active)] text-[var(--fg)]"
                : "border-transparent text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--fg)]"
            }`}
            title="All OpenRouter parameters (reasoning, web, sampling, provider routing, system prompt)"
            aria-expanded={controlsOpen}
          >
            <SlidersIcon size={13} />
            {activeCount > 0 ? <span>{activeCount}</span> : null}
          </button>
        </div>
      </div>

      <OpenRouterControls
        open={controlsOpen}
        onClose={() => setControlsOpen(false)}
        settings={settings}
        onChange={updateSettings}
        onReset={resetSettings}
        systemPrompt={systemPrompt}
        onSystemPrompt={updateSystemPrompt}
        modelMeta={modelMeta}
      />
    </header>
  );

  // Axon-style quiet single-line footer directly underneath the composer.
  const telemetryStrip = (
    <div className="mx-auto mt-1 flex h-5 w-full max-w-[768px] items-center justify-between gap-3 px-6 max-md:px-4 font-[family-name:var(--font-code)] text-[11px] text-[var(--muted)] tabular-nums light:opacity-0 light:hover:opacity-100">
      <div className="flex min-w-0 items-center gap-1.5 truncate">
        {stats.hasCost ? <strong className="font-semibold text-[var(--fg)]">{fmtUsd(stats.cost)}</strong> : null}
        {stats.promptTokens || stats.completionTokens ? (
          <span title={`Prompt: ${stats.promptTokens} · Completion: ${stats.completionTokens} · Cached: ${stats.cachedTokens}`}>
            {`${fmtTok(stats.promptTokens)} in · ${fmtTok(stats.completionTokens)} out`}
          </span>
        ) : (
          <span className="truncate">{model}</span>
        )}
        {stats.cachedTokens > 0 ? (
          <span className="text-[var(--ok)]">· {Math.round((stats.cachedTokens / Math.max(1, stats.promptTokens)) * 100)}% cache</span>
        ) : null}
        {stats.lastTps > 0 ? <span>· {stats.lastTps}t/s</span> : null}
        {summaryTags.length ? (
          <span className="hidden text-[var(--fg-2)] sm:inline">· {summaryTags.join(" · ")}</span>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span>{backend === "clickhouse" ? "clickhouse" : "local"}</span>
        {modelMeta?.contextLength ? (
          <span title={`Context window: ${formatContextLabel(modelMeta.contextLength)}`}>
            · {stats.promptTokens ? `${ctxPct}%` : formatContextLabel(modelMeta.contextLength)}
          </span>
        ) : null}
      </div>
    </div>
  );

  const composerBlock = (
    <div>
      <Composer
        busy={busy}
        placeholder={turns.length ? "Reply…" : `Message ${modelMeta ? shortModelName(modelMeta.name) : model.split("/").pop()}…`}
        onSend={send}
        onStop={stop}
        left={
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => updateSettings({ webSearch: !settings.webSearch })}
              className={`inline-flex h-6 items-center gap-1 rounded-[8px] border px-1.5 text-[12px] ${
                settings.webSearch
                  ? "border-transparent bg-[var(--active)] text-[var(--fg)]"
                  : "border-transparent text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--fg)]"
              }`}
              title="Toggle OpenRouter Web Search (:online)"
            >
              <GlobeIcon size={12} className="light:size-4" />
              <span className="light:sr-only">Web</span>
            </button>
            {showQuickThink ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  const order: Array<NonNullable<OpenRouterSettings["reasoningEffort"]>> = ["", "low", "medium", "high", "max", "none"];
                  const idx = order.indexOf(settings.reasoningEffort ?? "");
                  updateSettings({ reasoningEffort: order[(idx + 1) % order.length] });
                }}
                className={`inline-flex h-6 items-center rounded-[8px] border px-1.5 text-[12px] ${
                  settings.reasoningEffort
                    ? "border-transparent bg-[var(--active)] text-[var(--fg)]"
                    : "border-transparent text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--fg)]"
                }`}
                title="Cycle reasoning effort (Auto → Low → Med → High → Max → Off)"
              >
                Think{settings.reasoningEffort ? `: ${settings.reasoningEffort}` : ""}
              </button>
            ) : null}
            <button
              type="button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={() => setControlsOpen((open) => !open)}
              className={`inline-flex h-6 items-center gap-1 rounded-[8px] border px-1.5 text-[12px] ${
                activeCount > 0
                  ? "border-[var(--line-strong)] bg-[var(--canvas)] font-semibold text-[var(--fg)]"
                  : "border-transparent text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--fg)]"
              }`}
              title="OpenRouter parameters (sampling, routing, system prompt)"
            >
              <SlidersIcon size={12} className="light:size-4" />
              <span className={activeCount > 0 ? "" : "light:sr-only"}>{activeCount > 0 ? `${activeCount} active` : "Tune"}</span>
            </button>
          </>
        }
      />
      {telemetryStrip}
    </div>
  );

  return (
    <div className="chat-frame flex min-h-0 flex-1 flex-col">
      {topBar}
      <div className="chat-panel flex min-h-0 flex-1 flex-col">

      {loadError ? (
        <div className="flex min-h-0 flex-1 items-center justify-center p-6">
          <Trouble
            className="w-full max-w-[420px]"
            title="This chat isn’t opening yet."
            reason={loadError}
            onRetry={() => {
              setLoadError("");
              setLoading(true);
              setLoadTry((n) => n + 1);
            }}
          />
        </div>
      ) : !turns.length ? (
        <div className="flex min-h-0 flex-1 flex-col justify-center pb-16">
          {loading ? null : (
            <div className="flex flex-col gap-2.5">
              {modelMeta?.description ? (
                <p className="mx-auto w-full max-w-[768px] truncate px-6 max-md:px-4 text-[12.5px] text-[var(--muted)]" title={modelMeta.description}>
                  {modelMeta.description}
                </p>
              ) : null}
              {composerBlock}
            </div>
          )}
        </div>
      ) : (
        <>
          <Transcript turns={turns} busy={busy} status={live?.content ? "Writing" : "Thinking"} onRetry={retry} />
          <div className="pb-1.5">{composerBlock}</div>
        </>
      )}
      </div>
    </div>
  );
}

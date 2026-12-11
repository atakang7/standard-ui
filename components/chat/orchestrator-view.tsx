"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import type { BackendOption, ModelOption } from "../../lib/types";
import type { ProviderTheme } from "./providers";
import { ModelPicker } from "./model-picker";
import { MessageContent } from "./message-content";
import { ConnectorsPanel } from "./connectors-panel";
import { PromptsPanel } from "./prompts-panel";
import { SendIcon, StopIcon } from "./ui-icons";
import { formatAgentLabel } from "../../hooks/use-axon-workspaces";

type ToolStep = {
  id: string;
  name: string;
  args: Record<string, unknown>;
  status: "running" | "ok" | "error";
  data?: unknown;
  error?: string;
};

type OrchestratorMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  notes?: string[];
  tools?: ToolStep[];
  statusText?: string;
  error?: string;
};

type OrchestratorSessionSummary = {
  id: string;
  title: string;
  status: "active" | "ended";
  driver: "chatgpt-chrome" | "api";
  updatedAt: string;
  tabId?: number;
  chatgptUrl?: string;
  transcriptHash?: string;
  turnCount?: number;
  messageCount: number;
};

type OrchestratorSessionDetail = Omit<OrchestratorSessionSummary, "messageCount"> & {
  messages: OrchestratorMessage[];
};

const QUICK_PROMPTS = [
  "List all workspaces and running agents",
  "Spawn a new agent in the first workspace and check its status",
  "Check what every active agent is currently doing",
];

export function OrchestratorView({
  theme,
  backends,
  selectedBackend,
  models,
  selectedModel,
  selectedEndpoint,
  onSelectBackend,
  onSelectModel,
  onSelectEndpoint,
  onRefreshModels,
  onOpenProjectAgent,
}: {
  theme: ProviderTheme;
  backends: BackendOption[];
  selectedBackend: string;
  models: ModelOption[];
  selectedModel: string;
  selectedEndpoint: string;
  onSelectBackend: (backendId: string) => void;
  onSelectModel: (modelId: string) => void;
  onSelectEndpoint: (endpointTag: string) => void;
  onRefreshModels: () => void;
  onOpenProjectAgent: (projectId: string, agentId: string) => void;
}) {
  const [messages, setMessages] = useState<OrchestratorMessage[]>([]);
  const [prompt, setPrompt] = useState("");
  const [running, setRunning] = useState(false);
  const [useChatGptBridge, setUseChatGptBridge] = useState(true);
  const [bridgeStatus, setBridgeStatus] = useState<{
    connected: boolean;
    version: string;
    busy?: boolean;
  } | null>(null);
  const [sessions, setSessions] = useState<OrchestratorSessionSummary[]>([]);
  const [activeSession, setActiveSession] = useState<OrchestratorSessionSummary | null>(null);
  const [sessionBusy, setSessionBusy] = useState(false);
  const [showInspector, setShowInspector] = useState(true);
  const [inspectorTab, setInspectorTab] = useState<"prompts" | "connectors">("prompts");
  const [promptCount, setPromptCount] = useState<number | null>(null);
  const [promptsRefreshNonce, setPromptsRefreshNonce] = useState(0);
  const [capCounts, setCapCounts] = useState<{ connected: number; total: number } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const chatBackends = backends.filter((b) => b.id !== "axon");
  const activeBackendId = useChatGptBridge
    ? "chatgpt-chrome"
    : selectedBackend === "axon"
      ? chatBackends[0]?.id || ""
      : selectedBackend;

  const isSessionEnded = activeSession?.status === "ended";

  async function loadSessionList(selectId?: string) {
    try {
      const res = await fetch("/api/orchestrator/sessions", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { sessions?: OrchestratorSessionSummary[] };
      const list = Array.isArray(data.sessions) ? data.sessions : [];
      setSessions(list);

      const targetId =
        selectId ||
        activeSession?.id ||
        list.find((s) => s.status === "active")?.id ||
        list[0]?.id;

      if (targetId) {
        const match = list.find((s) => s.id === targetId) || null;
        if (match && match.id !== activeSession?.id) {
          await openSession(match.id);
        } else if (match) {
          setActiveSession(match);
        }
      }
    } catch {
      // ignore load error
    }
  }

  async function openSession(id: string) {
    try {
      const res = await fetch(`/api/orchestrator/sessions?id=${encodeURIComponent(id)}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as { session?: OrchestratorSessionDetail };
      if (!data.session) return;
      const { messages: loadedMsgs, ...summaryRest } = data.session;
      setActiveSession({ ...summaryRest, messageCount: loadedMsgs.length });
      setMessages(loadedMsgs);
    } catch {
      // ignore
    }
  }

  async function startNewSession() {
    if (running || sessionBusy) return;
    setSessionBusy(true);
    try {
      const res = await fetch("/api/orchestrator/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          driver: useChatGptBridge ? "chatgpt-chrome" : "api",
        }),
      });
      const data = (await res.json()) as { session?: OrchestratorSessionDetail; error?: string };
      if (!res.ok || !data.session) {
        throw new Error(data.error || "Failed to create session.");
      }
      const { messages: loadedMsgs, ...rest } = data.session;
      setActiveSession({ ...rest, messageCount: loadedMsgs.length });
      setMessages(loadedMsgs);
      await loadSessionList(data.session.id);
    } catch {
      // ignore
    } finally {
      setSessionBusy(false);
    }
  }

  async function endCurrentSession() {
    if (!activeSession || running || sessionBusy) return;
    setSessionBusy(true);
    try {
      const res = await fetch("/api/orchestrator/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "end", id: activeSession.id }),
      });
      const data = (await res.json()) as { session?: OrchestratorSessionDetail; tabClosed?: boolean };
      if (res.ok && data.session) {
        const { messages: loadedMsgs, ...rest } = data.session;
        setActiveSession({ ...rest, messageCount: loadedMsgs.length });
        await loadSessionList(data.session.id);
      }
    } finally {
      setSessionBusy(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    fetch("/api/orchestrator/bridge-status", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { connected?: boolean; version?: string; busy?: boolean } | null) => {
        if (cancelled || !data) return;
        setBridgeStatus({
          connected: Boolean(data.connected),
          version: String(data.version || ""),
          busy: Boolean(data.busy),
        });
        if (!data.connected) setUseChatGptBridge(false);
      })
      .catch(() => {
        if (!cancelled) setBridgeStatus({ connected: false, version: "" });
      });

    void loadSessionList();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  async function runPrompt(rawText: string) {
    const text = rawText.trim();
    if (!text || running || isSessionEnded) return;
    if (!useChatGptBridge && (!activeBackendId || !selectedModel)) return;

    const userMsg: OrchestratorMessage = {
      id: `u-${Date.now().toString(36)}`,
      role: "user",
      content: text,
    };
    const assistantId = `a-${Date.now().toString(36)}`;
    const assistantMsg: OrchestratorMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      notes: [],
      tools: [],
      statusText: useChatGptBridge ? "Connecting to ChatGPT session…" : "Planning…",
    };

    const history = [...messages, userMsg].map((m) => ({ role: m.role, content: m.content }));
    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setPrompt("");
    setRunning(true);

    const controller = new AbortController();
    abortRef.current = controller;

    const patchAssistant = (updater: (msg: OrchestratorMessage) => OrchestratorMessage) => {
      setMessages((prev) => prev.map((m) => (m.id === assistantId ? updater(m) : m)));
    };

    let latestSessionId = activeSession?.id;

    try {
      const response = await fetch("/api/orchestrator", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          backend: activeBackendId,
          model: useChatGptBridge ? "chatgpt-chrome" : selectedModel,
          endpoint: useChatGptBridge ? undefined : selectedEndpoint || undefined,
          sessionId: activeSession?.id,
          messages: history,
        }),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        const errPayload = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(errPayload.error || `Orchestrator request failed (${response.status})`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          let evt: any;
          try {
            evt = JSON.parse(trimmed);
          } catch {
            continue;
          }

          if (evt.type === "session" && evt.session?.id) {
            const s = evt.session as OrchestratorSessionDetail;
            latestSessionId = s.id;
            const summary: OrchestratorSessionSummary = {
              id: s.id,
              title: s.title,
              status: s.status,
              driver: s.driver,
              updatedAt: s.updatedAt,
              tabId: s.tabId,
              chatgptUrl: s.chatgptUrl,
              transcriptHash: s.transcriptHash,
              turnCount: s.turnCount,
              messageCount: Array.isArray(s.messages) ? s.messages.length : 0,
            };
            setActiveSession(summary);
          } else if (evt.type === "status") {
            patchAssistant((m) => ({ ...m, statusText: evt.text }));
          } else if (evt.type === "note") {
            patchAssistant((m) => ({ ...m, notes: [...(m.notes || []), String(evt.text || "")] }));
          } else if (evt.type === "tool_call") {
            patchAssistant((m) => ({
              ...m,
              tools: [
                ...(m.tools || []),
                {
                  id: String(evt.id),
                  name: String(evt.name),
                  args: (evt.args || {}) as Record<string, unknown>,
                  status: "running",
                },
              ],
            }));
          } else if (evt.type === "tool_result") {
            if (evt.name === "save_prompt_file" && evt.ok) {
              setPromptsRefreshNonce((n) => n + 1);
            }
            patchAssistant((m) => ({
              ...m,
              tools: (m.tools || []).map((t) =>
                t.id === evt.id
                  ? { ...t, status: evt.ok ? "ok" : "error", data: evt.data, error: evt.error }
                  : t
              ),
            }));
          } else if (evt.type === "delta") {
            patchAssistant((m) => ({ ...m, content: m.content + String(evt.text || "") }));
          } else if (evt.type === "error") {
            patchAssistant((m) => ({ ...m, error: String(evt.message || "Orchestrator failed."), statusText: "" }));
          } else if (evt.type === "done") {
            patchAssistant((m) => ({ ...m, statusText: "" }));
          }
        }
      }
    } catch (error) {
      if ((error as Error)?.name !== "AbortError") {
        patchAssistant((m) => ({
          ...m,
          error: error instanceof Error ? error.message : "Orchestrator failed.",
          statusText: "",
        }));
      } else {
        patchAssistant((m) => ({ ...m, statusText: "Stopped" }));
      }
    } finally {
      abortRef.current = null;
      setRunning(false);
      await loadSessionList(latestSessionId);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void runPrompt(prompt);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void runPrompt(prompt);
    }
  }

  function stopRun() {
    abortRef.current?.abort();
  }

  const canSend = Boolean(
    prompt.trim() && !running && !isSessionEnded && (useChatGptBridge || (activeBackendId && selectedModel))
  );

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden bg-[var(--bg-canvas)]">
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-4">
          <div className="flex min-w-0 items-center gap-2">
            <select
              value={activeSession?.id || ""}
              onChange={(e) => {
                const id = e.target.value;
                if (id) void openSession(id);
              }}
              disabled={running || sessionBusy || !sessions.length}
              aria-label="Orchestrator session"
              className="h-7 max-w-[16rem] truncate rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2 text-[12px] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
            >
              {!sessions.length ? (
                <option value="">No sessions yet</option>
              ) : (
                sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.status === "active" ? "● " : "○ "}
                    {s.title} ({s.messageCount})
                  </option>
                ))
              )}
            </select>

            <button
              type="button"
              onClick={() => void startNewSession()}
              disabled={running || sessionBusy}
              className="rounded-md border border-[var(--border-hairline)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40"
            >
              + New
            </button>

            {activeSession && activeSession.status === "active" ? (
              <button
                type="button"
                onClick={() => void endCurrentSession()}
                disabled={running || sessionBusy}
                title="End session and close its ChatGPT browser tab"
                className="rounded-md border border-[var(--danger-border)] bg-[var(--danger-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--danger)] transition hover:opacity-90 disabled:opacity-40"
              >
                End session
              </button>
            ) : null}

            {activeSession ? (
              <span className="hidden truncate text-[11px] text-[var(--text-muted)] md:inline">
                {activeSession.status === "ended"
                  ? "Ended"
                  : activeSession.tabId
                    ? `Tab #${activeSession.tabId}${activeSession.transcriptHash ? ` · ${activeSession.transcriptHash.slice(0, 8)}` : ""}`
                    : "Active"}
              </span>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden text-[11px] text-[var(--text-muted)] lg:inline">
              {promptCount !== null ? `${promptCount} .md` : ""}
              {capCounts ? ` · ${capCounts.connected} conn` : ""}
            </span>
            <button
              type="button"
              onClick={() => setShowInspector((v) => !v)}
              className={`rounded-md px-2.5 py-0.5 text-[12px] font-medium transition ${
                showInspector
                  ? "bg-[var(--bg-active)] text-[var(--text-primary)]"
                  : "text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              }`}
            >
              {showInspector ? "Hide panel" : "Instructions"}
            </button>
          </div>
        </div>

        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        <div className="mx-auto flex w-full max-w-[44rem] flex-col gap-5 pb-8">
          {!messages.length ? (
            <div className="pt-12 text-center">
              <h2 className="text-[22px] font-medium tracking-[-0.02em] text-[var(--text-primary)]">
                Orchestrator
              </h2>
              <p className="mt-1.5 text-[13px] text-[var(--text-muted)]">
                Spawn, delegate, monitor, and coordinate Axon agents across all workspaces.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                {QUICK_PROMPTS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    disabled={running || (!useChatGptBridge && (!activeBackendId || !selectedModel))}
                    onClick={() => void runPrompt(item)}
                    className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-1.5 text-[12px] text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40"
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {messages.map((msg) => (
            <div key={msg.id} className={msg.role === "user" ? "flex justify-end" : "space-y-2.5"}>
              {msg.role === "user" ? (
                <div className={theme.messages.userBubble}>{msg.content}</div>
              ) : (
                <>
                  {msg.tools && msg.tools.length > 0 ? (
                    <div className="space-y-1.5">
                      {msg.tools.map((tool) => {
                        const targetProject =
                          typeof tool.args.projectId === "string"
                            ? tool.args.projectId
                            : typeof (tool.data as any)?.projectId === "string"
                              ? String((tool.data as any).projectId)
                              : "";
                        const targetAgent =
                          typeof tool.args.agentId === "string"
                            ? tool.args.agentId
                            : typeof (tool.data as any)?.agentId === "string"
                              ? String((tool.data as any).agentId)
                              : "";

                        return (
                          <details
                            key={tool.id}
                            className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)]"
                          >
                            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-[12px] transition hover:bg-[var(--bg-hover)]">
                              <span className="flex min-w-0 items-center gap-2">
                                <span
                                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                    tool.status === "running"
                                      ? "animate-pulse bg-[var(--accent)]"
                                      : tool.status === "ok"
                                        ? "bg-[var(--status-working)]"
                                        : "bg-[var(--danger)]"
                                  }`}
                                />
                                <span className="font-mono text-[12px] font-medium text-[var(--text-primary)]">
                                  {tool.name}
                                </span>
                                {targetAgent ? (
                                  <span className="truncate text-[11px] text-[var(--text-muted)]">
                                    {formatAgentLabel(targetAgent)}
                                  </span>
                                ) : null}
                              </span>
                              <span className="flex shrink-0 items-center gap-2">
                                {targetProject && targetAgent && tool.name !== "stop_agent" ? (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      onOpenProjectAgent(targetProject, targetAgent);
                                    }}
                                    className="rounded-md border border-[var(--border-hairline)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)] transition hover:bg-[var(--bg-active)]"
                                  >
                                    Open agent →
                                  </button>
                                ) : null}
                                <span className="text-[11px] text-[var(--text-subtle)]">
                                  {tool.status === "running" ? "running" : tool.status}
                                </span>
                              </span>
                            </summary>
                            <div className="space-y-2 border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-[11px] text-[var(--text-muted)]">
                              <div>
                                <span className="text-[var(--text-subtle)]">args: </span>
                                {JSON.stringify(tool.args)}
                              </div>
                              {tool.error ? (
                                <div className="text-[var(--danger)]">error: {tool.error}</div>
                              ) : tool.data !== undefined ? (
                                <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words text-[var(--text-secondary)]">
                                  {JSON.stringify(tool.data, null, 2)}
                                </pre>
                              ) : null}
                            </div>
                          </details>
                        );
                      })}
                    </div>
                  ) : null}

                  {msg.statusText ? (
                    <p className="text-[12px] font-medium text-[var(--text-muted)]">{msg.statusText}</p>
                  ) : null}

                  {msg.error ? (
                    <div className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3 py-2 text-[13px] text-[var(--danger)]">
                      {msg.error}
                    </div>
                  ) : null}

                  {msg.content ? <MessageContent content={msg.content} theme={theme} /> : null}
                </>
              )}
            </div>
          ))}
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)]/95 px-4 pb-3 pt-3 backdrop-blur sm:px-6"
      >
        <div className={"composer-focus-ring " + theme.composer.card}>
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={1}
            disabled={running || isSessionEnded}
            placeholder={
              isSessionEnded
                ? "Session ended — click + New to start a fresh Orchestrator session."
                : "Command your workspaces and agents…"
            }
            className={theme.composer.textarea}
            aria-label="Orchestrator command"
          />
          <div className={theme.composer.controlsDivider}>
            <div className="flex min-w-0 items-center gap-2">
              <select
                className={theme.composer.control + " min-w-[8.5rem] max-w-[34vw]"}
                value={activeBackendId}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === "chatgpt-chrome") {
                    setUseChatGptBridge(true);
                  } else {
                    setUseChatGptBridge(false);
                    onSelectBackend(val);
                  }
                }}
                disabled={running}
                aria-label="Orchestrator driver"
              >
                <option value="chatgpt-chrome">ChatGPT (Chrome Bridge)</option>
                {chatBackends.map((backend) => (
                  <option key={backend.id} value={backend.id}>
                    {backend.label}
                  </option>
                ))}
              </select>

              {useChatGptBridge ? (
                <span className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-[var(--bg-hover)] px-2.5 text-[12px] font-medium text-[var(--text-secondary)]">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      bridgeStatus?.connected ? "bg-[var(--status-working)]" : "bg-[var(--status-idle)]"
                    }`}
                  />
                  <span>
                    {bridgeStatus?.connected
                      ? "Chrome Bridge live"
                      : bridgeStatus === null
                        ? "Checking Chrome Bridge…"
                        : "Chrome extension offline"}
                  </span>
                </span>
              ) : (
                <ModelPicker
                  theme={{ control: theme.composer.control, backendChip: theme.composer.backendChip }}
                  isDark={theme.isDark}
                  backends={chatBackends}
                  selectedBackend={activeBackendId}
                  models={models}
                  selectedModel={selectedModel}
                  selectedEndpoint={selectedEndpoint}
                  disabled={!models.length || !activeBackendId || running}
                  onRefreshModels={onRefreshModels}
                  onSelectModel={onSelectModel}
                  onSelectEndpoint={onSelectEndpoint}
                />
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {isSessionEnded && !running ? (
                <button
                  type="button"
                  onClick={() => void startNewSession()}
                  disabled={sessionBusy}
                  className="rounded-lg bg-[var(--bg-active)] px-2.5 py-1 text-[12px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)] disabled:opacity-40"
                >
                  New session
                </button>
              ) : null}

              {running ? (
                <button
                  type="button"
                  onClick={stopRun}
                  className={theme.composer.stopButton}
                  aria-label="Stop orchestrator"
                >
                  <StopIcon className="h-3.5 w-3.5" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!canSend}
                  className={theme.composer.sendButton}
                  aria-label="Send orchestrator command"
                >
                  <SendIcon className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </form>
      </div>

      {showInspector ? (
        <div className="flex w-[360px] shrink-0 flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-rail)]">
          <div className="flex h-9 shrink-0 items-center gap-1 border-b border-[var(--border-hairline)] px-2">
            <button
              type="button"
              onClick={() => setInspectorTab("prompts")}
              className={`rounded-md px-2.5 py-1 text-[12px] font-medium transition ${
                inspectorTab === "prompts"
                  ? "bg-[var(--bg-active)] text-[var(--text-primary)]"
                  : "text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              }`}
            >
              Prompts (.md)
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab("connectors")}
              className={`rounded-md px-2.5 py-1 text-[12px] font-medium transition ${
                inspectorTab === "connectors"
                  ? "bg-[var(--bg-active)] text-[var(--text-primary)]"
                  : "text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              }`}
            >
              Connectors
            </button>
          </div>
          {inspectorTab === "prompts" ? (
            <PromptsPanel refreshNonce={promptsRefreshNonce} onCountChange={setPromptCount} />
          ) : (
            <div className="flex min-h-0 flex-1 overflow-hidden [&>aside]:w-full [&>aside]:border-l-0">
              <ConnectorsPanel
                onCountChange={(connected, total) => setCapCounts({ connected, total })}
              />
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

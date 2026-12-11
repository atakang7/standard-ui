"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import { formatAgentLabel, type AxonAgentInfo } from "../../hooks/use-axon-workspaces";
import { MenuIcon, PlusIcon } from "./ui-icons";

export type AxonSessionSummary = {
  id: string;
  path: string;
  title: string;
  cwd: string;
  current: boolean;
  updatedAt: string;
};

const AxonAgentFrame = memo(function AxonAgentFrame({
  projectId,
  projectName,
  agentId,
  isDark,
  isActive,
  sessionSelectRequest,
  onSessionsChange,
}: {
  projectId: string;
  projectName?: string;
  agentId: string;
  isDark: boolean;
  isActive: boolean;
  sessionSelectRequest?: { path: string; nonce: number } | null;
  onSessionsChange?: (sessions: AxonSessionSummary[], activeSessionPath: string) => void;
}) {
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const revisionRef = useRef(-1);
  const iframeReadyRef = useRef(false);
  const initialDarkRef = useRef(isDark);
  const isDarkRef = useRef(isDark);
  const isActiveRef = useRef(isActive);
  const onSessionsChangeRef = useRef(onSessionsChange);
  const lastSessionsKeyRef = useRef("");
  const lastSessionsRef = useRef<{ sessions: AxonSessionSummary[]; activePath: string } | null>(null);
  const lastHandledNonceRef = useRef<number | null>(null);
  const requestRef = useRef<((message?: unknown) => Promise<void>) | null>(null);
  const loadedUiVersionRef = useRef("");
  const [uiVersion, setUiVersion] = useState("current");
  const [hydrated, setHydrated] = useState(false);
  const [error, setError] = useState("");

  isDarkRef.current = isDark;
  isActiveRef.current = isActive;
  onSessionsChangeRef.current = onSessionsChange;

  const srcDoc = useMemo(() => {
    const dark = initialDarkRef.current;
    const versionParam = encodeURIComponent(uiVersion);
    return `<!doctype html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>html,body{margin:0;padding:0;background:${dark ? "#0D0E11" : "#FFFFFF"};color-scheme:${dark ? "dark" : "light"};}</style>
<link rel="stylesheet" href="/api/axon/ui/webview.css?v=${versionParam}">
<style>
  :root, body.vscode-dark {
    --bg: #0D0E11 !important;
    --sidebar-bg: #111317 !important;
    --fg: #F5F7FA !important;
    --muted: #A8B0BE !important;
    --surface-1: #16181E !important;
    --surface-2: #1C1F26 !important;
    --surface-3: #232730 !important;
    --user-box-bg: #1C1F26 !important;
    --line: #1F2229 !important;
    --line-strong: #2A2E39 !important;
    --hover: #181B22 !important;
    --composer-bg: #16181E !important;
    --composer-border: #2A2E39 !important;
    --code-bg: #111317 !important;
    --inline-code-bg: #1C1F26 !important;
    --focus: #60A5FA !important;
    --accent: #60A5FA !important;
    --send-bg: #F3F4F6 !important;
    --send-fg: #0D0E11 !important;
    --sans: Inter, "Segoe UI", system-ui, -apple-system, sans-serif !important;
  }
  body.vscode-light, body.vscode-high-contrast-light {
    --bg: #FFFFFF !important;
    --sidebar-bg: #F7F8FA !important;
    --fg: #111827 !important;
    --muted: #6B7280 !important;
    --surface-1: #F7F8FA !important;
    --surface-2: #EFF1F4 !important;
    --surface-3: #E8EBF0 !important;
    --user-box-bg: #F3F4F6 !important;
    --line: #E8EAEE !important;
    --line-strong: #D9DDE4 !important;
    --hover: #EFF1F4 !important;
    --composer-bg: #FFFFFF !important;
    --composer-border: #D9DDE4 !important;
    --code-bg: #F7F8FA !important;
    --inline-code-bg: #EFF1F4 !important;
    --focus: #2563EB !important;
    --accent: #2563EB !important;
    --send-bg: #111827 !important;
    --send-fg: #FFFFFF !important;
    --sans: Inter, "Segoe UI", system-ui, -apple-system, sans-serif !important;
  }
  body { background: var(--bg) !important; color: var(--fg) !important; font-family: var(--sans) !important; font-size: 13.5px !important; line-height: 1.55 !important; -webkit-font-smoothing: antialiased !important; }
</style></head>
<body class="${dark ? "vscode-dark" : "vscode-light"}">
<script src="/api/axon/ui/standard-ui-bridge.js"></script>
<script src="/api/axon/ui/webview.js?v=${versionParam}"></script></body></html>`;
  }, [uiVersion]);

  useEffect(() => {
    frameRef.current?.contentWindow?.postMessage({ type: "theme", isDark }, "*");
  }, [isDark]);

  useEffect(() => {
    revisionRef.current = -1;
    iframeReadyRef.current = false;
    lastSessionsKeyRef.current = "";
    lastSessionsRef.current = null;
    setHydrated(false);
    let stopped = false;

    function send(message: unknown) {
      frameRef.current?.contentWindow?.postMessage(message, "*");
    }

    function apply(payload: any) {
      if (typeof payload?.uiVersion === "string" && payload.uiVersion) {
        if (!loadedUiVersionRef.current) {
          loadedUiVersionRef.current = payload.uiVersion;
        } else if (payload.uiVersion !== loadedUiVersionRef.current && !payload.state?.busy) {
          loadedUiVersionRef.current = payload.uiVersion;
          iframeReadyRef.current = false;
          revisionRef.current = -1;
          setHydrated(false);
          setUiVersion(payload.uiVersion);
          return;
        }
      }
      if (Array.isArray(payload?.projectSessions)) {
        const activePath = typeof payload.activeSessionPath === "string" ? payload.activeSessionPath : "";
        lastSessionsRef.current = { sessions: payload.projectSessions, activePath };
        if (isActiveRef.current) {
          const key = JSON.stringify([activePath, payload.projectSessions]);
          if (key !== lastSessionsKeyRef.current) {
            lastSessionsKeyRef.current = key;
            onSessionsChangeRef.current?.(payload.projectSessions, activePath);
          }
        }
      }
      if (typeof payload?.revision === "number" && payload.revision > revisionRef.current) {
        revisionRef.current = payload.revision;
        send({ type: "hydrate", state: payload.state });
        if (iframeReadyRef.current) {
          window.requestAnimationFrame(() => {
            if (!stopped) setHydrated(true);
          });
        }
      }
      for (const message of payload?.hostMessages || []) send(message);
    }

    async function request(message?: unknown) {
      const qs = `projectId=${encodeURIComponent(projectId)}&agentId=${encodeURIComponent(agentId)}`;
      const response = await fetch(
        message ? "/api/axon/workspace" : `/api/axon/workspace?${qs}`,
        message
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ projectId, agentId, message }),
            }
          : { cache: "no-store" }
      );
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Axon workspace request failed.");
      if (!stopped) {
        setError("");
        apply(payload);
      }
    }

    requestRef.current = request;

    const onMessage = (event: MessageEvent) => {
      if (event.source !== frameRef.current?.contentWindow || event.data?.source !== "standard-ui-axon") return;
      const incoming = event.data.message;
      if (incoming?.type === "ready") {
        iframeReadyRef.current = true;
        revisionRef.current = -1;
        send({ type: "theme", isDark: isDarkRef.current });
      }
      void request(incoming).catch((reason) =>
        setError(reason instanceof Error ? reason.message : "Axon command failed.")
      );
    };

    window.addEventListener("message", onMessage);
    void request().catch((reason) => setError(reason instanceof Error ? reason.message : "Unable to start Axon."));

    return () => {
      stopped = true;
      requestRef.current = null;
      window.removeEventListener("message", onMessage);
    };
  }, [projectId, agentId]);

  useEffect(() => {
    if (!isActive) return;
    if (lastSessionsRef.current) {
      const { sessions, activePath } = lastSessionsRef.current;
      const key = JSON.stringify([activePath, sessions]);
      lastSessionsKeyRef.current = key;
      onSessionsChangeRef.current?.(sessions, activePath);
    }
    void requestRef.current?.().catch(() => undefined);
    const timer = window.setInterval(() => {
      void requestRef.current?.().catch(() => undefined);
    }, 700);
    return () => window.clearInterval(timer);
  }, [isActive]);

  useEffect(() => {
    if (!isActive || !sessionSelectRequest?.path || !requestRef.current) return;
    if (lastHandledNonceRef.current === sessionSelectRequest.nonce) return;
    lastHandledNonceRef.current = sessionSelectRequest.nonce;
    void requestRef.current({ type: "selectSession", path: sessionSelectRequest.path }).catch((reason) =>
      setError(reason instanceof Error ? reason.message : "Unable to open Axon session.")
    );
  }, [isActive, sessionSelectRequest]);

  return (
    <div
      className={`relative min-h-0 flex-1 overflow-hidden bg-[var(--bg-canvas)] ${isActive ? "block" : "hidden"}`}
    >
      <iframe
        ref={frameRef}
        title={`Axon Workbench (${formatAgentLabel(agentId)})`}
        srcDoc={srcDoc}
        className={`h-full w-full border-0 transition-opacity duration-200 ease-out ${
          hydrated ? "opacity-100" : "opacity-0"
        }`}
        sandbox="allow-scripts"
      />
      <div
        aria-hidden={hydrated}
        className={`absolute inset-0 z-10 flex items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-muted)] transition-opacity duration-200 ease-out ${
          hydrated ? "pointer-events-none opacity-0" : "opacity-100"
        }`}
      >
        <div className="flex items-center gap-2 text-[12px] font-medium">
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-[1.5px] border-current border-t-transparent opacity-60" />
          <span>{projectName ? `Opening ${projectName}…` : "Opening workspace…"}</span>
        </div>
      </div>
      {error ? (
        <div className="absolute inset-x-4 top-3 z-20 flex items-center justify-between gap-3 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3.5 py-2.5 text-[12px] text-[var(--danger)] shadow-lg">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError("")}
            className="shrink-0 rounded-md px-1.5 py-0.5 opacity-75 transition hover:opacity-100"
            aria-label="Dismiss error"
          >
            ×
          </button>
        </div>
      ) : null}
    </div>
  );
});

export function AxonWorkbench({
  projectId,
  projectName,
  agents,
  selectedAgentId,
  spawning,
  error,
  onClearError,
  onSelectAgent,
  onSpawnAgent,
  onRemoveAgent,
  onOpenMobileSidebar,
  isDark,
  sessionSelectRequest,
  onSessionsChange,
}: {
  projectId: string;
  projectName?: string;
  agents: AxonAgentInfo[];
  selectedAgentId: string;
  spawning: boolean;
  error?: string;
  onClearError?: () => void;
  onSelectAgent: (agentId: string) => void;
  onSpawnAgent: () => void;
  onRemoveAgent: (agentId: string) => void;
  onOpenMobileSidebar?: () => void;
  isDark: boolean;
  sessionSelectRequest?: { path: string; nonce: number } | null;
  onSessionsChange?: (sessions: AxonSessionSummary[], activeSessionPath: string) => void;
}) {
  const activeAgentId = agents.some((a) => a.id === selectedAgentId) ? selectedAgentId : "main";

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--bg-canvas)]">
      <header className="flex h-10 shrink-0 items-center gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3">
        {onOpenMobileSidebar ? (
          <button
            type="button"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] md:hidden"
            onClick={onOpenMobileSidebar}
            aria-label="Open sidebar"
          >
            <MenuIcon className="h-4 w-4" />
          </button>
        ) : null}

        <span className="shrink-0 text-[13px] font-medium tracking-[-0.01em] text-[var(--text-primary)]">
          {projectName || "Workspace"}
        </span>

        <span className="text-[12px] text-[var(--text-subtle)]">/</span>

        <div
          className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto"
          role="tablist"
          aria-label="Project agents"
        >
          {agents.map((agent) => {
            const isSelected = agent.id === activeAgentId;
            const dotColor =
              agent.status === "working"
                ? "bg-[var(--status-working)]"
                : agent.status === "done"
                  ? "bg-[var(--status-done)]"
                  : "bg-[var(--status-idle)]";
            const dotLabel =
              agent.status === "working" ? "working" : agent.status === "done" ? "finished" : "idle";

            return (
              <div
                key={agent.id}
                className={`group flex items-center rounded-md transition ${
                  isSelected
                    ? "bg-[var(--bg-active)] text-[var(--text-primary)]"
                    : "text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                }`}
              >
                <button
                  type="button"
                  role="tab"
                  onClick={() => onSelectAgent(agent.id)}
                  aria-selected={isSelected}
                  className="flex items-center gap-1.5 px-2 py-1 text-[12px] font-medium"
                >
                  <span
                    aria-label={dotLabel}
                    title={dotLabel}
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotColor}`}
                  />
                  <span className="whitespace-nowrap">{formatAgentLabel(agent.id)}</span>
                </button>
                {agent.id !== "main" ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveAgent(agent.id);
                    }}
                    title={`Stop ${formatAgentLabel(agent.id)}`}
                    aria-label={`Stop ${formatAgentLabel(agent.id)}`}
                    className="mr-1 inline-flex h-4 w-4 items-center justify-center rounded text-[11px] leading-none opacity-55 transition hover:bg-[var(--bg-hover)] hover:opacity-100"
                  >
                    ×
                  </button>
                ) : null}
              </div>
            );
          })}
          <button
            type="button"
            onClick={onSpawnAgent}
            disabled={spawning}
            title="Start another agent"
            aria-label="Start another agent"
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40"
          >
            <PlusIcon className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {error ? (
        <div className="mx-3 mt-2 flex items-center justify-between gap-3 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3 py-2 text-[12px] text-[var(--danger)]">
          <span>{error}</span>
          {onClearError ? (
            <button
              type="button"
              onClick={onClearError}
              className="shrink-0 rounded-md px-1.5 py-0.5 opacity-75 transition hover:opacity-100"
              aria-label="Dismiss error"
            >
              ×
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        {agents.map((agent) => (
          <AxonAgentFrame
            key={agent.id}
            projectId={projectId}
            projectName={projectName}
            agentId={agent.id}
            isDark={isDark}
            isActive={agent.id === activeAgentId}
            sessionSelectRequest={sessionSelectRequest}
            onSessionsChange={onSessionsChange}
          />
        ))}
      </div>
    </div>
  );
}

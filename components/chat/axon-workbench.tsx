"use client";

import { useEffect, useMemo, useRef, useState } from "react";

export type AxonSessionSummary = {
  id: string;
  path: string;
  title: string;
  cwd: string;
  current: boolean;
  updatedAt: string;
};

export function AxonWorkbench({
  projectId,
  projectName,
  isDark,
  sessionSelectRequest,
  onSessionsChange,
}: {
  projectId: string;
  projectName?: string;
  isDark: boolean;
  sessionSelectRequest?: { path: string; nonce: number } | null;
  onSessionsChange?: (sessions: AxonSessionSummary[], activeSessionPath: string) => void;
}) {
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const revisionRef = useRef(-1);
  const iframeReadyRef = useRef(false);
  const initialDarkRef = useRef(isDark);
  const isDarkRef = useRef(isDark);
  const onSessionsChangeRef = useRef(onSessionsChange);
  const lastSessionsKeyRef = useRef("");
  const requestRef = useRef<((message?: unknown) => Promise<void>) | null>(null);
  const loadedUiVersionRef = useRef("");
  const [uiVersion, setUiVersion] = useState("current");
  const [hydrated, setHydrated] = useState(false);
  const [error, setError] = useState("");

  isDarkRef.current = isDark;
  onSessionsChangeRef.current = onSessionsChange;

  const srcDoc = useMemo(() => {
    const dark = initialDarkRef.current;
    const versionParam = encodeURIComponent(uiVersion);
    return `<!doctype html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>html,body{margin:0;padding:0;background:${dark ? "#181818" : "#ffffff"};color-scheme:${dark ? "dark" : "light"};}</style>
<link rel="stylesheet" href="/api/axon/ui/webview.css?v=${versionParam}"></head>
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
        const key = JSON.stringify([activePath, payload.projectSessions]);
        if (key !== lastSessionsKeyRef.current) {
          lastSessionsKeyRef.current = key;
          onSessionsChangeRef.current?.(payload.projectSessions, activePath);
        }
      }
      if (typeof payload?.revision === "number" && payload.revision !== revisionRef.current) {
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
      const response = await fetch(message ? "/api/axon/workspace" : `/api/axon/workspace?projectId=${encodeURIComponent(projectId)}`, message ? {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ projectId, message }),
      } : { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Axon workspace request failed.");
      if (!stopped) { setError(""); apply(payload); }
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
      void request(incoming).catch((reason) => setError(reason instanceof Error ? reason.message : "Axon command failed."));
    };
    window.addEventListener("message", onMessage);
    void request().catch((reason) => setError(reason instanceof Error ? reason.message : "Unable to start Axon."));
    const timer = window.setInterval(() => void request().catch(() => undefined), 700);
    return () => {
      stopped = true;
      requestRef.current = null;
      window.clearInterval(timer);
      window.removeEventListener("message", onMessage);
    };
  }, [projectId]);

  useEffect(() => {
    if (!sessionSelectRequest?.path || !requestRef.current) return;
    void requestRef.current({ type: "selectSession", path: sessionSelectRequest.path }).catch((reason) =>
      setError(reason instanceof Error ? reason.message : "Unable to open Axon session.")
    );
  }, [sessionSelectRequest]);

  return (
    <div className={`relative min-h-0 flex-1 overflow-hidden ${isDark ? "bg-[#181818]" : "bg-white"}`}>
      <iframe
        ref={frameRef}
        title="Axon Workbench"
        srcDoc={srcDoc}
        className={`h-full w-full border-0 transition-all duration-300 ease-out ${
          hydrated ? "translate-y-0 opacity-100" : "translate-y-1.5 opacity-0"
        }`}
        sandbox="allow-scripts"
      />
      <div
        aria-hidden={hydrated}
        className={`absolute inset-0 z-10 flex items-center justify-center transition-opacity duration-300 ease-out ${
          isDark ? "bg-[#181818] text-[#b7b1a6]" : "bg-white text-[#6a655c]"
        } ${hydrated ? "pointer-events-none opacity-0" : "opacity-100"}`}
      >
        <div className="flex items-center gap-2.5 text-sm font-medium tracking-[-0.01em]">
          <span
            className={`h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent opacity-60`}
          />
          <span>{projectName ? `Opening ${projectName}…` : "Opening workspace…"}</span>
        </div>
      </div>
      {error ? (
        <div className="absolute inset-x-4 top-3 z-20 flex items-center justify-between gap-3 rounded-xl border border-red-400/25 bg-red-950/90 px-4 py-3 text-sm text-red-100 shadow-xl">
          <span>{error}</span>
          <button type="button" onClick={() => setError("")} className="shrink-0 rounded-md px-1.5 py-0.5 text-red-200 hover:bg-red-900/60" aria-label="Dismiss error">×</button>
        </div>
      ) : null}
    </div>
  );
}

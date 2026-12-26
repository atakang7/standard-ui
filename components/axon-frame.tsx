"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Project, WorkspaceSnapshot } from "../lib/types";

const POLL_BUSY_MS = 150;
const POLL_IDLE_MS = 2000;

type Payload = WorkspaceSnapshot & { hostMessages?: Array<{ type: string; projectId?: string; agentId?: string }>; uiVersion?: string; build?: string; error?: string };

/** The server build this page belongs to: the first one it hears from. Outlives project switches. */
let pageBuild = "";

/** The webview's own state (draft, view), kept for this tab so a reload does not lose it. */
const savedStateKey = (projectId: string, agentId: string) => `axon_webview_state_${projectId}${agentId === "main" ? "" : `#${agentId}`}`;
function savedState(projectId: string, agentId: string) {
  try {
    return sessionStorage.getItem(savedStateKey(projectId, agentId)) || "{}";
  } catch {
    return "{}";
  }
}

/** Theme tokens handed to Axon's VS Code webview so it matches the OAI shell. */
const THEME_CSS = `body{--vscode-font-size:13px}`;
type Assets = { css: string; bridge: string; js: string };
// Kept across switches: a remounted frame gets its page at once instead of refetching it.
const assetCache = new Map<string, Assets>();

/**
 * Axon's own webview (the VS Code extension UI), embedded as-is. The iframe posts commands up,
 * this frame forwards them to /api/axon/workspace, and every newer snapshot is hydrated back in.
 * Each thread of a project is its own Axon; picking a chat another thread has open goes to that thread.
 */
export function AxonFrame({
  project,
  agentId,
  dark,
  sidebarOpen,
  onOpenThread,
}: {
  project: Project;
  agentId: string;
  dark: boolean;
  sidebarOpen: boolean;
  onOpenThread: (projectId: string, agentId: string) => void;
}) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const revision = useRef(-1);
  const ready = useRef(false);
  const darkRef = useRef(dark);
  const sidebarOpenRef = useRef(sidebarOpen);
  const loadedVersion = useRef("");
  const onOpenThreadRef = useRef(onOpenThread);
  const [uiVersion, setUiVersion] = useState("current");
  const [hydrated, setHydrated] = useState(false);
  const [error, setError] = useState("");
  darkRef.current = dark;
  sidebarOpenRef.current = sidebarOpen;
  onOpenThreadRef.current = onOpenThread;

  // The frame is sandboxed (opaque origin), so it cannot fetch from the lab: inline Axon's assets.
  const [assets, setAssets] = useState<Assets | null>(() => assetCache.get(uiVersion) || null);
  useEffect(() => {
    let cancelled = false;
    const cached = assetCache.get(uiVersion);
    if (cached) { setAssets(cached); return; }
    const v = encodeURIComponent(uiVersion);
    const get = (name: string) =>
      fetch(`/standard-ui/api/axon/ui/${name}?v=${v}`).then((r) => {
        if (!r.ok) throw new Error(`Axon UI asset ${name} failed (${r.status}).`);
        return r.text();
      });
    Promise.all([get("webview.css"), get("standard-ui-bridge.js"), get("webview.js")])
      .then(([css, bridge, js]) => { assetCache.set(uiVersion, { css, bridge, js }); if (!cancelled) setAssets({ css, bridge, js }); })
      .catch((reason) => !cancelled && setError(reason instanceof Error ? reason.message : String(reason)));
    return () => {
      cancelled = true;
    };
  }, [uiVersion]);

  const srcDoc = useMemo(() => {
    if (!assets) return "";
    const script = (code: string) => `<script>${code.replace(/<\/script/gi, "<\\/script")}</script>`;
    const mode = darkRef.current ? "dark" : "light";
    const sidebarCls = sidebarOpenRef.current ? "" : " host-sidebar-closed";
    return `<!doctype html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{background:${darkRef.current ? "#09090b" : "#ffffff"};color-scheme:${mode}}</style>
<style>${assets.css.replace(/<\/style/gi, "<\\/style")}</style><style>${THEME_CSS}</style></head>
<body class="vscode-${mode}${sidebarCls}">${script(`window.axonSavedState=${savedState(project.id, agentId).replace(/</g, "\\u003c")};`)}${script(assets.bridge)}${script(assets.js)}</body></html>`;
  }, [assets, project.id, agentId]);

  useEffect(() => {
    frameRef.current?.contentWindow?.postMessage({ type: "theme", isDark: dark }, "*");
  }, [dark]);

  useEffect(() => {
    frameRef.current?.contentWindow?.postMessage({ type: "hostChrome", sidebarOpen }, "*");
  }, [sidebarOpen]);

  useEffect(() => {
    let stopped = false;
    revision.current = -1;
    ready.current = false;
    setHydrated(false);
    // The last state this page holds: polls fetch only what changed since.
    let cached: { key: string; messages: any[] } = { key: "", messages: [] };
    let busy = false;
    // The last state shown: a frame that (re)loads gets it as soon as it is ready.
    let shown: unknown = null;
    const send = (message: unknown) => frameRef.current?.contentWindow?.postMessage(message, "*");

    function apply(payload: Payload) {
      if (payload.state) busy = Boolean(payload.state.busy);
      if (payload.build) {
        if (!pageBuild) pageBuild = payload.build;
        else if (payload.build !== pageBuild && !busy) {
          // The server was updated under this page: its old code no longer matches.
          location.reload();
          return;
        }
      }
      if (payload.uiVersion) {
        if (!loadedVersion.current) loadedVersion.current = payload.uiVersion;
        else if (payload.uiVersion !== loadedVersion.current && !busy) {
          // Axon shipped a new webview: reload the frame with it.
          loadedVersion.current = payload.uiVersion;
          ready.current = false;
          revision.current = -1;
          setHydrated(false);
          setUiVersion(payload.uiVersion);
          return;
        }
      }
      if (typeof payload.revision === "number" && payload.revision > revision.current && payload.state) {
        revision.current = payload.revision;
        const state: any = payload.state;
        const from = state.messagesFrom;
        const messages = typeof from === "number" ? [...cached.messages.slice(0, from), ...state.messages] : state.messages;
        cached = { key: (payload as any).historyKey || "", messages };
        const { messagesFrom: _skip, ...rest } = state;
        shown = { ...rest, messages };
        send({ type: "hydrate", state: shown });
        if (ready.current && !stopped) setHydrated(true);
      }
      for (const message of payload.hostMessages ?? []) {
        if (message.type === "openThread") onOpenThreadRef.current(String(message.projectId), String(message.agentId));
        else send(message);
      }
    }

    async function request(message?: unknown) {
      const response = message
        ? await fetch("/standard-ui/api/axon/workspace", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ projectId: project.id, agentId, message, ...(revision.current >= 0 ? { since: revision.current, have: cached.messages.length, key: cached.key } : {}) }),
          })
        : await fetch(
            `/standard-ui/api/axon/workspace?projectId=${encodeURIComponent(project.id)}&agentId=${encodeURIComponent(agentId)}` +
              (revision.current >= 0 ? `&since=${revision.current}&have=${cached.messages.length}&key=${encodeURIComponent(cached.key)}` : ""),
            { cache: "no-store" }
          );
      const payload = (await response.json()) as Payload;
      if (!response.ok || payload.error) throw new Error(payload.error || "Axon request failed.");
      if (!stopped) {
        setError("");
        apply(payload);
      }
    }

    const fail = (reason: unknown) => !stopped && setError(reason instanceof Error ? reason.message : String(reason));

    const onMessage = (event: MessageEvent) => {
      if (event.source !== frameRef.current?.contentWindow || event.data?.source !== "standard-ui-axon") return;
      const incoming = event.data.message;
      if (incoming?.type === "ready") {
        ready.current = true;
        // The frame gets the state this page already holds: no new full load.
        if (!shown) revision.current = -1;
        send({ type: "theme", isDark: darkRef.current });
        send({ type: "hostChrome", sidebarOpen: sidebarOpenRef.current });
        if (shown) {
          send({ type: "hydrate", state: shown });
          if (!stopped) setHydrated(true);
        }
      }
      if (incoming?.type === "saveState") {
        try {
          sessionStorage.setItem(savedStateKey(project.id, agentId), JSON.stringify(incoming.state || {}));
        } catch {
          // storage full or off: only the draft is lost
        }
        return;
      }
      // The agent's disk is the server's: its files reach the user as downloads.
      if (["revealFile", "openFile", "openAttachment"].includes(incoming?.type)) {
        const open = incoming.type !== "revealFile";
        const link = document.createElement("a");
        link.href = `/standard-ui/api/axon/file?projectId=${encodeURIComponent(project.id)}&agentId=${encodeURIComponent(agentId)}&path=${encodeURIComponent(incoming.path || "")}${open ? "&open=1" : ""}`;
        if (open) link.target = "_blank";
        else link.download = "";
        link.rel = "noopener";
        link.click();
        return;
      }
      void request(incoming).catch(fail);
    };

    window.addEventListener("message", onMessage);
    // Adaptive polling: fast (150ms) while streaming, quiet (2000ms) when idle, paused when hidden.
    let polling = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      if (stopped) return;
      if (timer) clearTimeout(timer);
      if (document.visibilityState !== "visible") return;
      timer = setTimeout(poll, busy ? POLL_BUSY_MS : POLL_IDLE_MS);
    };
    const poll = () => {
      if (stopped || polling) return;
      polling = true;
      void request()
        .catch(() => undefined)
        .finally(() => {
          polling = false;
          schedule();
        });
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") poll();
      else if (timer) { clearTimeout(timer); timer = null; }
    };
    document.addEventListener("visibilitychange", onVisibility);
    polling = true;
    void request().catch(fail).finally(() => { polling = false; schedule(); });
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("message", onMessage);
    };
  }, [project.id, agentId]);

  return (
    <div className="relative min-h-0 flex-1 overflow-hidden">
      <iframe
        ref={frameRef}
        title={`Axon · ${project.name}`}
        srcDoc={srcDoc}
        sandbox="allow-scripts"
        style={{ background: "var(--canvas)", colorScheme: dark ? "dark" : "light" }}
        className="h-full w-full border-0"
      />
      {!hydrated ? (
        <div className="absolute inset-0 flex items-center justify-center gap-2 bg-[var(--canvas)] text-[13px] text-[var(--muted)]">
          <span className="text-[var(--accent)]">■</span>
          Opening {project.name}…
        </div>
      ) : null}
      {error ? (
        <button
          type="button"
          onClick={() => setError("")}
          className="absolute inset-x-6 top-3 whitespace-pre-wrap bg-[var(--err-soft)] px-3 py-2 text-left text-[13px] text-[var(--err)]"
        >
          {error}
        </button>
      ) : null}
    </div>
  );
}

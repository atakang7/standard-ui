"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Project, WorkspaceSnapshot } from "../lib/types";

const POLL_MS = 700;

type Payload = WorkspaceSnapshot & { hostMessages?: unknown[]; uiVersion?: string; build?: string; error?: string };

/** The server build this page belongs to: the first one it hears from. Outlives project switches. */
let pageBuild = "";

/** The webview's own state (draft, view), kept for this tab so a reload does not lose it. */
const savedStateKey = (projectId: string) => `axon_webview_state_${projectId}`;
function savedState(projectId: string) {
  try {
    return sessionStorage.getItem(savedStateKey(projectId)) || "{}";
  } catch {
    return "{}";
  }
}

/** Theme tokens handed to Axon's VS Code webview so it matches the OAI shell. */
const THEME_CSS = `
  body.vscode-light {
    --bg:#FFFFFF!important;--sidebar-bg:#F9F8F6!important;--fg:#1F1E1D!important;--muted:#6B6A66!important;
    --surface-1:#FFFFFF!important;--surface-2:#F9F8F6!important;--surface-3:#EFEEEA!important;--user-box-bg:#F0EEEA!important;
    --line:#ECEBE7!important;--line-strong:#DEDCD5!important;--hover:#F0EFEB!important;--composer-bg:#FFFFFF!important;
    --composer-border:#DDDBD3!important;--code-bg:#F7F6F3!important;--inline-code-bg:#F0EEEA!important;
    --focus:#D97757!important;--accent:#D97757!important;--send-bg:#D97757!important;--send-fg:#FFFFFF!important;
  }
  body.vscode-dark {
    --bg:#262624!important;--sidebar-bg:#1F1E1D!important;--fg:#F5F4EE!important;--muted:#A6A39A!important;
    --surface-1:#30302E!important;--surface-2:#2D2C2A!important;--surface-3:#393836!important;--user-box-bg:#141413!important;
    --line:#353432!important;--line-strong:#46453F!important;--hover:#2D2C2A!important;--composer-bg:#30302E!important;
    --composer-border:#46453F!important;--code-bg:#1F1E1D!important;--inline-code-bg:#2D2C2A!important;
    --focus:#D97757!important;--accent:#D97757!important;--send-bg:#D97757!important;--send-fg:#FFFFFF!important;
  }
  body{background:var(--bg)!important;color:var(--fg)!important;-webkit-font-smoothing:antialiased!important;}
`;

/**
 * Axon's own webview (the VS Code extension UI), embedded as-is. The iframe posts commands up,
 * this frame forwards them to /api/axon/workspace, and every newer snapshot is hydrated back in.
 * Session lists flow out through onSnapshot so the OAI sidebar stays in sync.
 */
export function AxonFrame({
  project,
  dark,
  onSnapshot,
}: {
  project: Project;
  dark: boolean;
  onSnapshot: (projectId: string, snapshot: WorkspaceSnapshot) => void;
}) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const revision = useRef(-1);
  const ready = useRef(false);
  const darkRef = useRef(dark);
  const loadedVersion = useRef("");
  const onSnapshotRef = useRef(onSnapshot);
  const [uiVersion, setUiVersion] = useState("current");
  const [hydrated, setHydrated] = useState(false);
  const [error, setError] = useState("");
  darkRef.current = dark;
  onSnapshotRef.current = onSnapshot;

  // The frame is sandboxed (opaque origin), so it cannot fetch from the lab: inline Axon's assets.
  const [assets, setAssets] = useState<{ css: string; bridge: string; js: string } | null>(null);
  useEffect(() => {
    let cancelled = false;
    const v = encodeURIComponent(uiVersion);
    const get = (name: string) =>
      fetch(`/standard-ui/api/axon/ui/${name}?v=${v}`, { cache: "no-store" }).then((r) => {
        if (!r.ok) throw new Error(`Axon UI asset ${name} failed (${r.status}).`);
        return r.text();
      });
    Promise.all([get("webview.css"), get("standard-ui-bridge.js"), get("webview.js")])
      .then(([css, bridge, js]) => !cancelled && setAssets({ css, bridge, js }))
      .catch((reason) => !cancelled && setError(reason instanceof Error ? reason.message : String(reason)));
    return () => {
      cancelled = true;
    };
  }, [uiVersion]);

  const srcDoc = useMemo(() => {
    if (!assets) return "";
    const script = (code: string) => `<script>${code.replace(/<\/script/gi, "<\\/script")}</script>`;
    const mode = darkRef.current ? "dark" : "light";
    return `<!doctype html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>${assets.css.replace(/<\/style/gi, "<\\/style")}</style><style>${THEME_CSS}</style></head>
<body class="vscode-${mode}">${script(`window.axonSavedState=${savedState(project.id).replace(/</g, "\\u003c")};`)}${script(assets.bridge)}${script(assets.js)}</body></html>`;
  }, [assets, project.id]);

  useEffect(() => {
    frameRef.current?.contentWindow?.postMessage({ type: "theme", isDark: dark }, "*");
  }, [dark]);

  useEffect(() => {
    let stopped = false;
    revision.current = -1;
    ready.current = false;
    setHydrated(false);
    const send = (message: unknown) => frameRef.current?.contentWindow?.postMessage(message, "*");

    function apply(payload: Payload) {
      if (payload.build) {
        if (!pageBuild) pageBuild = payload.build;
        else if (payload.build !== pageBuild && !payload.state?.busy) {
          // The server was updated under this page: its old code no longer matches.
          location.reload();
          return;
        }
      }
      if (payload.uiVersion) {
        if (!loadedVersion.current) loadedVersion.current = payload.uiVersion;
        else if (payload.uiVersion !== loadedVersion.current && !payload.state?.busy) {
          // Axon shipped a new webview: reload the frame with it.
          loadedVersion.current = payload.uiVersion;
          ready.current = false;
          revision.current = -1;
          setHydrated(false);
          setUiVersion(payload.uiVersion);
          return;
        }
      }
      if (typeof payload.revision === "number" && payload.revision > revision.current) {
        revision.current = payload.revision;
        onSnapshotRef.current(project.id, payload);
        send({ type: "hydrate", state: payload.state });
        if (ready.current) requestAnimationFrame(() => !stopped && setHydrated(true));
      }
      for (const message of payload.hostMessages ?? []) send(message);
    }

    async function request(message?: unknown) {
      const response = message
        ? await fetch("/standard-ui/api/axon/workspace", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ projectId: project.id, agentId: "main", message }),
          })
        : await fetch(`/standard-ui/api/axon/workspace?projectId=${encodeURIComponent(project.id)}&agentId=main`, { cache: "no-store" });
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
        revision.current = -1;
        send({ type: "theme", isDark: darkRef.current });
      }
      if (incoming?.type === "saveState") {
        try {
          sessionStorage.setItem(savedStateKey(project.id), JSON.stringify(incoming.state || {}));
        } catch {
          // storage full or off: only the draft is lost
        }
        return;
      }
      // The agent's disk is the server's: its files reach the user as downloads.
      if (["revealFile", "openFile", "openAttachment"].includes(incoming?.type)) {
        const open = incoming.type !== "revealFile";
        const link = document.createElement("a");
        link.href = `/standard-ui/api/axon/file?projectId=${encodeURIComponent(project.id)}&path=${encodeURIComponent(incoming.path || "")}${open ? "&open=1" : ""}`;
        if (open) link.target = "_blank";
        else link.download = "";
        link.rel = "noopener";
        link.click();
        return;
      }
      void request(incoming).catch(fail);
    };

    window.addEventListener("message", onMessage);
    void request().catch(fail);
    const timer = setInterval(() => void request().catch(() => undefined), POLL_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
      window.removeEventListener("message", onMessage);
    };
  }, [project.id]);

  return (
    <div className="relative min-h-0 flex-1 overflow-hidden">
      <iframe
        ref={frameRef}
        title={`Axon · ${project.name}`}
        srcDoc={srcDoc}
        sandbox="allow-scripts"
        className={`h-full w-full border-0 transition-opacity duration-200 ${hydrated ? "opacity-100" : "opacity-0"}`}
      />
      {!hydrated ? (
        <div className="absolute inset-0 flex items-center justify-center gap-2 text-[13px] text-[var(--muted)]">
          <span className="spark text-[var(--accent)]">✻</span>
          Opening {project.name}…
        </div>
      ) : null}
      {error ? (
        <button
          type="button"
          onClick={() => setError("")}
          className="absolute inset-x-6 top-3 whitespace-pre-wrap rounded-lg bg-[var(--err-soft)] px-3 py-2 text-left text-[13px] text-[var(--err)]"
        >
          {error}
        </button>
      ) : null}
    </div>
  );
}

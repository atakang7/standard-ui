"use client";

import { plainReason } from "../lib/trouble";
import { AXON_THEME_CSS } from "../lib/axon-theme";
import { THEME_FONTS_URL } from "../lib/themes";
import { useEffect, useMemo, useRef, useState } from "react";
import { writeClipboard } from "../lib/clipboard";
import type { Project, WorkspaceSnapshot } from "../lib/types";
import { canPreview, fileUrl, type OpenFile } from "./file-panel";

const POLL_BUSY_MIN_MS = 80;
const POLL_BUSY_MS = 120;
const RETRY_MS = 5000;
const POLL_IDLE_MS = 2500;
const STREAM_MS_KEY = "oai_axon_stream_ms_v1";
const MAX_CACHED_WORKSPACES = 8;
const PERSIST_PREFIX = "axon_snap_v1_";

type Payload = WorkspaceSnapshot & {
  hostMessages?: Array<{ type: string; projectId?: string; agentId?: string; path?: string }>;
  historyKey?: string;
  uiVersion?: string;
  build?: string;
  error?: string;
};

type CachedWorkspace = {
  revision: number;
  historyKey: string;
  state: any;
};

/** The server build this page belongs to: the first one it hears from. Outlives project switches. */
let pageBuild = "";

/** In-memory LRU snapshot cache across project & thread switches: 0ms instant hydration. */
const workspaceCache = new Map<string, CachedWorkspace>();

/** Fast bounded LRU cache for decoded image data URLs (survives project switches & DOM rebuilds). */
const MAX_IMAGE_CACHE = 64;
const imageDataCache = new Map<string, string>();
const inFlightImages = new Map<string, Promise<string>>();

function getCachedImage(key: string): string | undefined {
  const hit = imageDataCache.get(key);
  if (!hit) return undefined;
  imageDataCache.delete(key);
  imageDataCache.set(key, hit);
  return hit;
}

function setCachedImage(key: string, dataUrl: string) {
  if (!dataUrl) return;
  imageDataCache.delete(key);
  imageDataCache.set(key, dataUrl);
  while (imageDataCache.size > MAX_IMAGE_CACHE) {
    const oldest = imageDataCache.keys().next().value;
    if (oldest) imageDataCache.delete(oldest);
    else break;
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => reject(reader.error || new Error("FileReader failed"));
    reader.readAsDataURL(blob);
  });
}

/** The image server is slow: keep asking this long before a picture counts as failed. */
const IMAGE_TIMEOUT_MS = 120_000;
const IMAGE_RETRY_MS = 2_000;

/** Errors in plain words. The chat's own goes to the line above the message box, not to Axon's top banner. */
function withPlainTrouble(state: any) {
  const { error, ...meta } = state.meta || {};
  return {
    ...state,
    meta: { ...meta, error: "", trouble: error ? plainReason(error) : "" },
    messages: state.messages.map((m: any) => (m?.status === "failed" && m.notice ? { ...m, notice: plainReason(m.notice) } : m)),
  };
}

/** Axon gives up on a picture after 3 tries 0.9 s apart; give it one try as long as ours. */
function patientPictures(js: string): string {
  return js
    .replace(/\bMAX_PICTURE_TRIES = \d+/, "MAX_PICTURE_TRIES = 1")
    .replace(/\bPICTURE_RETRY_MS = \d+/, `PICTURE_RETRY_MS = ${IMAGE_TIMEOUT_MS}`);
}

/** Axon prints bold text and link labels as they are, so `code` inside them kept its backticks. */
function nestedInline(js: string): string {
  return js
    .replace("|\\*\\*[^*]+\\*\\*|", () => "|\\*\\*(?:`[^`]+`|[^*`])+\\*\\*|\\*\\*[^*]+\\*\\*|")
    .replace('el = h("strong", { text: t.slice(2, -2) });', () => 'inline(el = h("strong"), t.slice(2, -2));')
    .replace('el = h("a", { href: link[2], text: link[1], target: "_blank", rel: "noopener noreferrer" });', () => 'inline(el = h("a", { href: link[2], target: "_blank", rel: "noopener noreferrer" }), link[1]);');
}

async function loadImageUntilReady(url: string): Promise<string> {
  const deadline = Date.now() + IMAGE_TIMEOUT_MS;
  for (let left = IMAGE_TIMEOUT_MS; left > 0; left = deadline - Date.now()) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(left) });
      const blob = res.ok ? await res.blob() : null;
      if (blob && blob.size > 0) return await blobToDataUrl(blob);
    } catch {
      // not ready yet: ask again until the deadline
    }
    await new Promise((resolve) => setTimeout(resolve, IMAGE_RETRY_MS));
  }
  return "";
}

function fetchAxonImage(projectId: string, agentId: string, filePath: string, key: string): Promise<string> {
  const cacheKey = key || `${projectId}:${filePath}`;
  const hit = getCachedImage(cacheKey);
  if (hit) return Promise.resolve(hit);
  const pending = inFlightImages.get(cacheKey);
  if (pending) return pending;
  const url = `/standard-ui/api/axon/file?projectId=${encodeURIComponent(projectId)}&agentId=${encodeURIComponent(agentId)}&path=${encodeURIComponent(filePath)}&open=1`;
  const promise = loadImageUntilReady(url)
    .then((dataUrl) => {
      if (dataUrl) setCachedImage(cacheKey, dataUrl);
      return dataUrl;
    })
    .catch(() => "")
    .finally(() => {
      inFlightImages.delete(cacheKey);
    });
  inFlightImages.set(cacheKey, promise);
  return promise;
}

/** Rewrite relative /standard-ui/api/axon/preview/... URLs to absolute URLs so srcDoc iframes resolve them. */
function absolutizePreviewUrls(state: any): any {
  if (!state || !Array.isArray(state.messages) || typeof window === "undefined") return state;
  const origin = window.location.origin;
  let changed = false;
  const messages = state.messages.map((m: any) => {
    if (!m || !Array.isArray(m.attachments)) return m;
    let mChanged = false;
    const attachments = m.attachments.map((a: any) => {
      if (a && typeof a.preview === "string" && a.preview.startsWith("/")) {
        mChanged = true;
        return { ...a, preview: `${origin}${a.preview}` };
      }
      return a;
    });
    if (!mChanged) return m;
    changed = true;
    return { ...m, attachments };
  });
  return changed ? { ...state, messages } : state;
}

const IMAGE_FILE = /\.(?:png|jpe?g|webp|gif)$/i;

/**
 * Image files a turn produced are pictures to look at, not file chips to open.
 * All of a turn's pictures ride on its last tool call: Axon draws only the latest
 * steps of a long turn, and the bridge lifts them out of the steps anyway.
 */
function withPictures(state: any): any {
  if (!state || !Array.isArray(state.messages)) return state;
  const isPicture = (f: any) => IMAGE_FILE.test(f?.path || "");
  const messages = state.messages.map((m: any) => {
    const events: any[] = Array.isArray(m?.events) ? m.events : [];
    const last = events.map((e) => e.kind).lastIndexOf("tool");
    if (last < 0) return m;
    const pictures = new Map<string, any>();
    for (const e of events) {
      for (const f of (e.files || []).filter(isPicture)) {
        pictures.set(f.path, { path: f.path, name: f.name, key: `${f.path}@${e.id || ""}:${f.size ?? ""}` });
      }
      for (const image of e.images || []) pictures.set(image.path, image);
    }
    if (!pictures.size) return m;
    return {
      ...m,
      events: events.map((e, i) => ({
        ...e,
        ...(e.files ? { files: e.files.filter((f: any) => !isPicture(f)) } : {}),
        images: i === last ? Array.from(pictures.values()) : [],
      })),
    };
  });
  return { ...state, messages };
}

const cacheKeyFor = (projectId: string, agentId: string) => `${projectId}#${agentId}`;
const savedStateKey = (projectId: string, agentId: string) => `axon_webview_state_${projectId}${agentId === "main" ? "" : `#${agentId}`}`;

function readSavedState(projectId: string, agentId: string): Record<string, unknown> {
  try {
    return JSON.parse(sessionStorage.getItem(savedStateKey(projectId, agentId)) || "{}") as Record<string, unknown>;
  } catch {
    return {};
  }
}

function getCachedWorkspace(projectId: string, agentId: string): CachedWorkspace | null {
  const key = cacheKeyFor(projectId, agentId);
  const hit = workspaceCache.get(key);
  if (hit) {
    // Refresh LRU order.
    workspaceCache.delete(key);
    workspaceCache.set(key, hit);
    return hit;
  }
  try {
    const raw = sessionStorage.getItem(PERSIST_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedWorkspace;
    if (parsed && parsed.state && Array.isArray(parsed.state.messages)) {
      workspaceCache.set(key, parsed);
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function setCachedWorkspace(projectId: string, agentId: string, entry: CachedWorkspace) {
  const key = cacheKeyFor(projectId, agentId);
  const memEntry: CachedWorkspace = {
    ...entry,
    state: { ...entry.state, events: [] },
  };
  workspaceCache.delete(key);
  workspaceCache.set(key, memEntry);
  while (workspaceCache.size > MAX_CACHED_WORKSPACES) {
    const oldest = workspaceCache.keys().next().value;
    if (oldest) workspaceCache.delete(oldest);
    else break;
  }
  try {
    // Persist slimmed last 30 messages to sessionStorage for 0ms paint on reload;
    // store revision: -1 so the first background poll reconciles full history once.
    const slimState = {
      ...entry.state,
      messages: Array.isArray(entry.state.messages) ? entry.state.messages.slice(-30) : [],
      events: [],
    };
    sessionStorage.setItem(PERSIST_PREFIX + key, JSON.stringify({ revision: -1, historyKey: "", state: slimState }));
  } catch {
    // storage quota full: in-memory cache still works
  }
}

type Assets = { css: string; bridge: string; js: string };
const assetCache = new Map<string, Assets>();
const FONTS = `<link rel="stylesheet" href="${THEME_FONTS_URL}" media="print" onload="this.media='all'">`;

/**
 * Persistent single-iframe Axon host with 2-tier client snapshot caching.
 * Switching projects or threads reuses the already-mounted iframe and hydrates
 * immediately from memory/sessionStorage before confirming deltas with the server.
 */
export function AxonFrame({
  project,
  agentId,
  dark,
  palette = "obsidian",
  sidebarOpen,
  onOpenThread,
  onOpenFile,
}: {
  project: Project;
  agentId: string;
  dark: boolean;
  palette?: string;
  sidebarOpen: boolean;
  onOpenThread: (projectId: string, agentId: string) => void;
  onOpenFile: (file: OpenFile) => void;
}) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const ready = useRef(false);
  const darkRef = useRef(dark);
  const paletteRef = useRef(palette);
  const sidebarOpenRef = useRef(sidebarOpen);
  const loadedVersion = useRef("");
  const onOpenThreadRef = useRef(onOpenThread);
  const onOpenFileRef = useRef(onOpenFile);
  const [uiVersion, setUiVersion] = useState("current");
  const [hydrated, setHydrated] = useState(false);
  const [openError, setOpenError] = useState(""); // why the chat is not on screen yet
  const [assetTry, setAssetTry] = useState(0);
  const pollNow = useRef<() => void>(() => undefined);
  darkRef.current = dark;
  paletteRef.current = palette;
  sidebarOpenRef.current = sidebarOpen;
  onOpenThreadRef.current = onOpenThread;
  onOpenFileRef.current = onOpenFile;

  const [assets, setAssets] = useState<Assets | null>(() => assetCache.get(uiVersion) || null);
  useEffect(() => {
    let cancelled = false;
    const cached = assetCache.get(uiVersion);
    if (cached) { setAssets(cached); return; }
    const v = encodeURIComponent(uiVersion);
    let again: ReturnType<typeof setTimeout> | undefined;
    const get = (name: string) =>
      fetch(`/standard-ui/api/axon/ui/${name}?v=${v}`).then((r) => {
        if (!r.ok) throw new Error(`Axon UI asset ${name} failed (${r.status}).`);
        return r.text();
      });
    Promise.all([get("webview.css"), get("standard-ui-bridge.js"), get("webview.js")])
      .then(([css, bridge, js]) => { assetCache.set(uiVersion, { css, bridge, js }); if (!cancelled) { setOpenError(""); setAssets({ css, bridge, js }); } })
      .catch((reason) => {
        if (cancelled) return;
        setOpenError(plainReason(reason));
        again = setTimeout(() => setAssetTry((n) => n + 1), RETRY_MS);
      });
    return () => {
      cancelled = true;
      clearTimeout(again);
    };
  }, [uiVersion, assetTry]);

  // Persistent srcDoc: depends ONLY on assets, never reloads the iframe on project/thread switch.
  const srcDoc = useMemo(() => {
    if (!assets) return "";
    const script = (code: string) => `<script>${code.replace(/<\/script/gi, "<\\/script")}</script>`;
    const mode = darkRef.current ? "dark" : "light";
    const sidebarCls = sidebarOpenRef.current ? "" : " host-sidebar-closed";
    return `<!doctype html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{background:${darkRef.current ? "#060608" : "#ffffff"};color-scheme:${mode}}</style>${FONTS}
<style>${assets.css.replace(/<\/style/gi, "<\\/style")}</style><style>${AXON_THEME_CSS}</style></head>
<body class="vscode-${mode}${sidebarCls}" data-palette="${paletteRef.current}">${script("window.axonSavedState={};")}${script(assets.bridge)}${script(nestedInline(patientPictures(assets.js)))}</body></html>`;
  }, [assets]);

  useEffect(() => {
    frameRef.current?.contentWindow?.postMessage({ type: "theme", isDark: dark, palette }, "*");
  }, [dark, palette]);

  useEffect(() => {
    frameRef.current?.contentWindow?.postMessage({ type: "hostChrome", sidebarOpen }, "*");
  }, [sidebarOpen]);

  useEffect(() => {
    let stopped = false;
    const send = (message: unknown) => frameRef.current?.contentWindow?.postMessage(message, "*");

    const initialCache = getCachedWorkspace(project.id, agentId);
    let revision = initialCache ? initialCache.revision : -1;
    let cached: { key: string; messages: any[] } = initialCache
      ? { key: initialCache.historyKey, messages: initialCache.state.messages || [] }
      : { key: "", messages: [] };
    let shown: any = initialCache ? initialCache.state : null;
    let busy = Boolean(shown?.busy);
    let misses = 0;
    // A message the server never got stays in the conversation, ready to be sent again.
    let unsent: { after: number; turns: any[] } | null = null;
    const show = () => shown && send({ type: "hydrate", state: unsent ? { ...shown, busy: false, messages: [...shown.messages, ...unsent.turns] } : shown });
    setOpenError("");

    // Instant switch if iframe is already booted: 0ms hydration from cache.
    if (ready.current) {
      send({ type: "switchContext", savedState: readSavedState(project.id, agentId) });
      if (shown) {
        show();
        setHydrated(true);
      } else {
        setHydrated(false);
      }
    } else if (!shown) {
      setHydrated(false);
    }

    let polling = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let requestSeq = 0;
    let appliedSeq = 0;
    let busyPollMs = (() => {
      try {
        const raw = Number(localStorage.getItem(STREAM_MS_KEY) || POLL_BUSY_MS);
        return Number.isFinite(raw) ? Math.min(1000, Math.max(POLL_BUSY_MIN_MS, raw)) : POLL_BUSY_MS;
      } catch {
        return POLL_BUSY_MS;
      }
    })();

    const schedule = () => {
      if (stopped) return;
      if (timer) clearTimeout(timer);
      if (document.visibilityState !== "visible") return;
      timer = setTimeout(poll, busy ? busyPollMs : POLL_IDLE_MS);
    };

    function apply(payload: Payload) {
      if (payload.state) busy = Boolean(payload.state.busy);
      if (payload.build) {
        if (!pageBuild) pageBuild = payload.build;
        else if (payload.build !== pageBuild && !busy) {
          location.reload();
          return;
        }
      }
      if (payload.uiVersion) {
        if (!loadedVersion.current) loadedVersion.current = payload.uiVersion;
        else if (payload.uiVersion !== loadedVersion.current && !busy) {
          loadedVersion.current = payload.uiVersion;
          ready.current = false;
          revision = -1;
          setHydrated(false);
          setUiVersion(payload.uiVersion);
          return;
        }
      }
      if (typeof payload.revision === "number" && payload.revision !== revision && payload.state) {
        revision = payload.revision;
        const state: any = payload.state;
        const from = state.messagesFrom;
        const messages = typeof from === "number" ? [...cached.messages.slice(0, from), ...state.messages] : state.messages;
        const historyKey = payload.historyKey || "";
        cached = { key: historyKey, messages };
        const { messagesFrom: _skip, ...rest } = state;
        if (unsent && messages.length > unsent.after) unsent = null; // it did arrive
        shown = withPictures(absolutizePreviewUrls(withPlainTrouble({ ...rest, messages })));
        setCachedWorkspace(project.id, agentId, { revision, historyKey, state: shown });
        show();
        if (ready.current && !stopped) setHydrated(true);
      } else if (typeof payload.revision === "number" && shown && ready.current && !stopped) {
        setHydrated(true);
      }
      for (const message of payload.hostMessages ?? []) {
        if (message.type === "openThread") onOpenThreadRef.current(String(message.projectId), String(message.agentId));
        else if (message.type === "openFileUrl" && message.path) openProjectFile(message.path);
        else send(message);
      }
    }

    async function request(message?: unknown) {
      const seq = ++requestSeq;
      const response = message
        ? await fetch("/standard-ui/api/axon/workspace", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              projectId: project.id,
              agentId,
              message,
              ...(revision >= 0 ? { since: revision, have: cached.messages.length, key: cached.key } : {}),
            }),
          })
        : await fetch(
            `/standard-ui/api/axon/workspace?projectId=${encodeURIComponent(project.id)}&agentId=${encodeURIComponent(agentId)}` +
              (revision >= 0 ? `&since=${revision}&have=${cached.messages.length}&key=${encodeURIComponent(cached.key)}` : ""),
            { cache: "no-store" },
          );
      const payload = (await response.json()) as Payload;
      if (!response.ok || payload.error) throw new Error(payload.error || "Axon request failed.");
      // Never let a slower, older GET overwrite a newer POST or poll.
      if (!message && seq < appliedSeq) return;
      appliedSeq = Math.max(appliedSeq, seq);
      if (!stopped) {
        setOpenError("");
        if (misses > 1) send({ type: "hostOffline", off: false });
        misses = 0;
        if (message) send({ type: "hostNote" });
        apply(payload);
        if (message) schedule();
      }
    }

    const poll = () => {
      if (stopped || polling) return;
      polling = true;
      void request()
        .catch(missed)
        .finally(() => {
          polling = false;
          schedule();
        });
    };

    // One missed poll is a hiccup; two in a row is worth a word.
    const missed = (reason: unknown) => {
      if (stopped) return;
      misses += 1;
      if (!shown) setOpenError(plainReason(reason));
      else if (misses > 1) send({ type: "hostOffline", off: true, text: plainReason(reason) });
    };
    pollNow.current = poll;

    // Beside the chat when it can be shown, otherwise a download.
    const openProjectFile = (filePath: string) => {
      const file = { projectId: project.id, agentId, path: filePath };
      if (canPreview(filePath)) {
        onOpenFileRef.current(file);
        return;
      }
      const link = document.createElement("a");
      link.href = fileUrl(file, false);
      link.download = "";
      link.click();
    };

    // Browser-native dictation bridged from the parent window (sandboxed iframe has no mic permission).
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    let recognition: any = null;
    let dictTranscript = "";
    const stopDictation = (emitFinal: boolean) => {
      if (!recognition) return;
      const rec = recognition;
      recognition = null;
      try { rec.onresult = null; rec.onerror = null; rec.onend = null; rec.stop(); } catch { /* ignore */ }
      if (emitFinal && dictTranscript.trim()) send({ type: "dictationFinal", text: dictTranscript.trim() });
      dictTranscript = "";
      send({ type: "dictationState", recording: false, disabled: false, host: true });
    };
    const startDictation = () => {
      if (!SpeechRec) {
        send({ type: "dictationState", recording: false, disabled: true, host: true });
        return;
      }
      stopDictation(false);
      try {
        const rec = new SpeechRec();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = navigator.language || "en-US";
        dictTranscript = "";
        rec.onresult = (ev: any) => {
          let full = "";
          for (let i = 0; i < ev.results.length; i++) full += ev.results[i][0]?.transcript || "";
          dictTranscript = full;
          send({ type: "dictationPartial", text: full });
        };
        rec.onerror = () => {
          recognition = null;
          dictTranscript = "";
          send({ type: "dictationError" });
          send({ type: "dictationState", recording: false, disabled: false, host: true });
        };
        rec.onend = () => {
          if (recognition === rec) stopDictation(true);
        };
        recognition = rec;
        rec.start();
        send({ type: "dictationState", recording: true, disabled: false, host: true });
      } catch {
        recognition = null;
        send({ type: "dictationError" });
        send({ type: "dictationState", recording: false, disabled: false, host: true });
      }
    };

    const onMessage = (event: MessageEvent) => {
      if (event.source !== frameRef.current?.contentWindow || event.data?.source !== "standard-ui-axon") return;
      const incoming = event.data.message;
      if (incoming?.type === "ready") {
        ready.current = true;
        if (!shown) revision = -1;
        send({ type: "theme", isDark: darkRef.current, palette: paletteRef.current });
        send({ type: "hostChrome", sidebarOpen: sidebarOpenRef.current });
        send({ type: "dictationState", recording: false, disabled: !SpeechRec, host: true });
        send({ type: "switchContext", savedState: readSavedState(project.id, agentId) });
        if (shown) {
          show();
          if (!stopped) setHydrated(true);
        }
        return;
      }
      if (incoming?.type === "copyToClipboard") {
        void writeClipboard(String(incoming.text ?? "")).then((ok) => {
          send({ type: "copyResult", id: incoming.id, ok, ...(ok ? {} : { error: "Clipboard write denied" }) });
        });
        return;
      }
      if (incoming?.type === "dictationStart") { startDictation(); return; }
      if (incoming?.type === "dictationStop") { stopDictation(true); return; }
      if (incoming?.type === "dictationAbort") { stopDictation(false); return; }
      if (incoming?.type === "dictationChunk") { return; }
      if (incoming?.type === "reloadWindow") { location.reload(); return; }
      if (incoming?.type === "setStreamCadence") {
        const ms = Number(incoming.ms);
        busyPollMs = Number.isFinite(ms) ? Math.min(1000, Math.max(POLL_BUSY_MIN_MS, ms || POLL_BUSY_MIN_MS)) : POLL_BUSY_MS;
        try { localStorage.setItem(STREAM_MS_KEY, String(busyPollMs)); } catch { /* ignore */ }
        schedule();
        return;
      }
      if (incoming?.type === "webviewError") {
        console.error("[axon-webview]", incoming.message);
        return;
      }
      if (incoming?.type === "saveState") {
        try {
          sessionStorage.setItem(savedStateKey(project.id, agentId), JSON.stringify(incoming.state || {}));
        } catch {
          // storage full or off: only the draft is lost
        }
        return;
      }
      if (incoming?.type === "loadImage") {
        const key = String(incoming.key || "");
        const filePath = String(incoming.path || "");
        if (!filePath) {
          send({ type: "image", key, preview: "" });
          return;
        }
        void fetchAxonImage(project.id, agentId, filePath, key).then((preview) => {
          if (!stopped) send({ type: "image", key, preview });
        });
        return;
      }
      if (["revealFile", "openFile", "openAttachment"].includes(incoming?.type)) {
        openProjectFile(String(incoming.path || ""));
        return;
      }
      if (incoming?.type === "ask") {
        busy = true;
        unsent = null;
        if (timer) { clearTimeout(timer); timer = null; }
      }
      void request(incoming).catch((err) => {
        if (stopped) return;
        if (incoming?.type === "ask") {
          busy = false;
          const now = Date.now();
          const named = (kind: string) => (path: string) => ({ path, name: path.split(/[\\/]/).pop(), kind });
          const attachments = [...(incoming.images || []).map(named("image")), ...(incoming.files || []).map(named("file"))];
          const createdAt = new Date(now).toISOString();
          unsent = {
            after: cached.messages.length,
            turns: [
              { id: `unsent-user-${now}`, role: "user", content: incoming.prompt || "", ...(attachments.length ? { attachments } : {}), createdAt },
              { id: `unsent-asst-${now}`, role: "assistant", content: "", events: [], status: "failed", notice: plainReason(err), createdAt },
            ],
          };
          show();
          poll();
        } else send({ type: "hostNote", text: plainReason(err) });
      });
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") poll();
      else if (timer) { clearTimeout(timer); timer = null; }
    };

    window.addEventListener("message", onMessage);
    document.addEventListener("visibilitychange", onVisibility);
    polling = true;
    void request().catch(missed).finally(() => { polling = false; schedule(); });
    return () => {
      stopped = true;
      stopDictation(false);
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
        allow="clipboard-write"
        style={{ background: "var(--canvas)", colorScheme: dark ? "dark" : "light" }}
        className="h-full w-full border-0"
      />
      {!hydrated ? (
        <div className="absolute inset-0 flex items-center justify-center gap-2 bg-[var(--canvas)] text-[13px] text-[var(--muted)]">
          {openError ? (
            <div role="status" className="flex max-w-[380px] flex-col items-center px-6 text-center">
              <div className="text-[15px] font-medium text-[var(--fg)]">{project.name} isn’t opening yet</div>
              <div className="mt-1 break-words leading-5">{openError}</div>
              <button
                type="button"
                onClick={() => {
                  setOpenError("");
                  if (!assets) setAssetTry((n) => n + 1);
                  pollNow.current();
                }}
                className="mt-4 h-8 rounded-[8px] bg-[var(--fg)] px-3.5 text-[13px] font-medium text-[var(--canvas)] hover:opacity-85 [@media(hover:none)]:h-10"
              >
                Try again
              </button>
              <div className="mt-2.5 text-[12px]">I’ll keep trying in the meantime.</div>
            </div>
          ) : (
            <>
              <span className="text-[var(--accent)]">■</span>
              Opening {project.name}…
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

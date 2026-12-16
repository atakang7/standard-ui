import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const REPO = (process.env.AXON_UI_GITHUB_REPO || "atakang7/axon").trim();
const BRANCH = (process.env.AXON_UI_GITHUB_BRANCH || "main").trim();
const MEDIA_PATH = "extension/media";
const CHECK_INTERVAL_MS = 5 * 60 * 1000;

const CACHE_DIR = path.resolve(process.cwd(), ".standard-ui", "axon", "ui");
const VERSION_FILE = path.join(CACHE_DIR, "version.json");
const BUNDLED_DIR = path.resolve(process.cwd(), "public", "axon-extension");

type VersionMeta = {
  sha: string;
  updatedAt: string;
};

type UpdaterState = {
  started: boolean;
  checking: Promise<{ updated: boolean; version: string; error?: string }> | null;
  etag: string;
  version: string;
  timer: ReturnType<typeof setInterval> | null;
};

const globalStore = globalThis as typeof globalThis & { __standardUiAxonUiUpdater?: UpdaterState };

function loadStoredVersion(): string {
  try {
    if (!existsSync(VERSION_FILE)) return "bundled";
    const parsed = JSON.parse(readFileSync(VERSION_FILE, "utf8")) as Partial<VersionMeta>;
    const sha = typeof parsed.sha === "string" ? parsed.sha.trim() : "";
    if (!sha) return "bundled";
    if (existsSync(path.join(CACHE_DIR, "webview.js")) && existsSync(path.join(CACHE_DIR, "webview.css"))) {
      return sha;
    }
  } catch {
    // ignore corrupt metadata
  }
  return "bundled";
}

function getState(): UpdaterState {
  if (!globalStore.__standardUiAxonUiUpdater) {
    globalStore.__standardUiAxonUiUpdater = {
      started: false,
      checking: null,
      etag: "",
      version: loadStoredVersion(),
      timer: null,
    };
  }
  return globalStore.__standardUiAxonUiUpdater;
}

function writeAtomic(targetPath: string, data: string | Buffer) {
  mkdirSync(path.dirname(targetPath), { recursive: true });
  const tempPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tempPath, data);
  renameSync(tempPath, targetPath);
}

async function fetchRawAsset(sha: string, fileName: "webview.js" | "webview.css" | "session-history.js"): Promise<string> {
  const url = `https://raw.githubusercontent.com/${REPO}/${encodeURIComponent(sha)}/${MEDIA_PATH}/${fileName}`;
  const response = await fetch(url, {
    headers: { "User-Agent": "standard-ui-axon-updater" },
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`Failed to fetch ${fileName} (${response.status})`);
  }
  const text = await response.text();
  if (!text.trim() || text.trimStart().startsWith("<!DOCTYPE html")) {
    throw new Error(`Invalid content received for ${fileName}`);
  }
  return text;
}

export async function checkAxonUiUpdateNow(): Promise<{ updated: boolean; version: string; error?: string }> {
  const state = getState();
  if (state.checking) return state.checking;

  state.checking = (async () => {
    try {
      const headers: Record<string, string> = {
        Accept: "application/vnd.github+json",
        "User-Agent": "standard-ui-axon-updater",
      };
      if (state.etag) headers["If-None-Match"] = state.etag;
      const token = process.env.GITHUB_TOKEN?.trim();
      if (token) headers.Authorization = `Bearer ${token}`;

      const apiUrl = `https://api.github.com/repos/${REPO}/commits?path=${encodeURIComponent(MEDIA_PATH)}&sha=${encodeURIComponent(BRANCH)}&per_page=1`;
      const response = await fetch(apiUrl, { headers, cache: "no-store" });

      if (response.status === 304) {
        return { updated: false, version: state.version };
      }
      if (!response.ok) {
        return { updated: false, version: state.version, error: `GitHub API returned ${response.status}` };
      }

      const nextEtag = response.headers.get("etag");
      if (nextEtag) state.etag = nextEtag;

      const commits = (await response.json()) as Array<{ sha?: string }>;
      const latestSha = typeof commits?.[0]?.sha === "string" ? commits[0].sha.trim() : "";
      if (!latestSha) {
        return { updated: false, version: state.version };
      }

      if (
        latestSha === state.version &&
        existsSync(path.join(CACHE_DIR, "webview.js")) &&
        existsSync(path.join(CACHE_DIR, "webview.css"))
      ) {
        return { updated: false, version: state.version };
      }

      const [js, css, history] = await Promise.all([
        fetchRawAsset(latestSha, "webview.js"),
        fetchRawAsset(latestSha, "webview.css"),
        fetchRawAsset(latestSha, "session-history.js").catch(() => ""),
      ]);
      if (history) writeAtomic(path.join(CACHE_DIR, "session-history.js"), history);

      writeAtomic(path.join(CACHE_DIR, "webview.js"), js);
      writeAtomic(path.join(CACHE_DIR, "webview.css"), css);
      writeAtomic(
        VERSION_FILE,
        JSON.stringify({ sha: latestSha, updatedAt: new Date().toISOString() } satisfies VersionMeta, null, 2)
      );

      state.version = latestSha;
      return { updated: true, version: latestSha };
    } catch (error) {
      return {
        updated: false,
        version: state.version,
        error: error instanceof Error ? error.message : "Axon UI update check failed.",
      };
    } finally {
      state.checking = null;
    }
  })();

  return state.checking;
}

export function ensureAxonUiUpdaterStarted() {
  const state = getState();
  if (state.started) return;
  state.started = true;
  void checkAxonUiUpdateNow();
  state.timer = setInterval(() => {
    void checkAxonUiUpdateNow();
  }, CHECK_INTERVAL_MS);
  state.timer.unref?.();
}

// Node's own require: webpack compiles createRequire to undefined in the server build,
// which silently dropped every history picture.
const nodeRequire: NodeRequire = eval("require");
let historyModule: { file: string; mtime: number; mod: any } | null = null;

/** Axon's own session-log reader (extension/media/session-history.js), so the lab shows the same history as VS Code. */
export function axonSessionHistory(): { readSessionHistory: (sessionPath: string) => { messages: any[]; title?: string } } | null {
  ensureAxonUiUpdaterStarted();
  for (const file of [path.join(CACHE_DIR, "session-history.js"), path.join(BUNDLED_DIR, "session-history.js")]) {
    try {
      const mtime = statSync(file).mtimeMs;
      if (historyModule?.file === file && historyModule.mtime === mtime) return historyModule.mod;
      delete nodeRequire.cache[file];
      historyModule = { file, mtime, mod: nodeRequire(file) };
      return historyModule.mod;
    } catch {
      // not there yet: try the next copy
    }
  }
  return null;
}

export function getAxonUiVersion(): string {
  ensureAxonUiUpdaterStarted();
  return getState().version;
}

export function readAxonUiAsset(asset: string): { content: Buffer; contentType: string; version: string } | null {
  ensureAxonUiUpdaterStarted();
  if (asset !== "webview.js" && asset !== "webview.css" && asset !== "standard-ui-bridge.js") {
    return null;
  }

  const contentType = asset.endsWith(".css") ? "text/css; charset=utf-8" : "application/javascript; charset=utf-8";
  const version = getState().version;

  if (asset !== "standard-ui-bridge.js") {
    const cachedPath = path.join(CACHE_DIR, asset);
    if (existsSync(cachedPath)) {
      return { content: readFileSync(cachedPath), contentType, version };
    }
  }

  const bundledPath = path.join(BUNDLED_DIR, asset);
  if (!existsSync(bundledPath)) return null;
  return { content: readFileSync(bundledPath), contentType, version: "bundled" };
}

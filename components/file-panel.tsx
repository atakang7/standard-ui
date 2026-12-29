"use client";

import { useEffect, useState } from "react";
import { CloseIcon, DownloadIcon, ExternalIcon } from "./icons";
import { Markdown } from "./markdown";
import { Trouble } from "./trouble";

export type OpenFile = { projectId: string; agentId: string; path: string };

const MAX_TEXT = 400_000;
const IMAGE = /\.(?:png|jpe?g|webp|gif)$/i;
const TEXT = /\.(?:txt|csv|tsv|jsonl?|ya?ml|log|toml|ini|xml|[cm]?[jt]sx?|go|py|rs|rb|java|kt|swift|c|cc|cpp|h|hpp|cs|php|css|scss|sql|sh|ps1|diff|patch|ics|ipynb|vue|svelte|mod)$/i;

type Kind = "image" | "svg" | "pdf" | "html" | "markdown" | "text";

function kindOf(path: string): Kind | "" {
  if (IMAGE.test(path)) return "image";
  if (/\.svg$/i.test(path)) return "svg";
  if (/\.pdf$/i.test(path)) return "pdf";
  if (/\.html?$/i.test(path)) return "html";
  if (/\.(?:md|markdown)$/i.test(path)) return "markdown";
  return TEXT.test(path) ? "text" : "";
}

/** Whether the panel can show this file; anything else is downloaded. */
export const canPreview = (path: string) => kindOf(path) !== "";

export const fileUrl = (file: OpenFile, open: boolean) =>
  `/standard-ui/api/axon/file?projectId=${encodeURIComponent(file.projectId)}&agentId=${encodeURIComponent(file.agentId)}&path=${encodeURIComponent(file.path)}${open ? "&open=1" : ""}`;

/** The page may run its scripts, but never call back into this app: no origin, no requests. */
function sealed(html: string): string {
  const csp = `<meta http-equiv="Content-Security-Policy" content="connect-src 'none'; form-action 'none'; frame-src 'none'">`;
  const doctype = /^\s*<!doctype[^>]*>/i.exec(html)?.[0] ?? "<!doctype html>";
  return doctype + csp + html.replace(/^\s*<!doctype[^>]*>/i, "");
}

const action = "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--fg)] max-md:h-10 max-md:w-10";

export function FilePanel({ file, onClose }: { file: OpenFile; onClose: () => void }) {
  const kind = kindOf(file.path);
  const name = file.path.split(/[\\/]/).pop() || file.path;
  const [attempt, setAttempt] = useState(0);
  const url = fileUrl(file, true);
  const fetched = kind !== "image" && kind !== "pdf";
  const [text, setText] = useState<string | null>(null);
  const [svg, setSvg] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setText(null);
    setError("");
    if (!fetched) return;
    const abort = new AbortController();
    fetch(url, { signal: abort.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error((await response.json().catch(() => null))?.error || "This file could not be opened.");
        setText(await response.text());
      })
      .catch((reason) => !abort.signal.aborted && setError(reason instanceof Error ? reason.message : String(reason)));
    return () => abort.abort();
  }, [url, fetched, attempt]);

  // As a picture an SVG cannot run scripts.
  useEffect(() => {
    if (kind !== "svg" || text === null) return;
    const blob = URL.createObjectURL(new Blob([text], { type: "image/svg+xml" }));
    setSvg(blob);
    return () => {
      setSvg("");
      URL.revokeObjectURL(blob);
    };
  }, [kind, text]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const picture = kind === "image" ? url : svg;
  const inTab = kind === "image" || kind === "pdf";

  return (
    <section aria-label={name} className="chat-frame flex h-full min-w-0 flex-col bg-[var(--canvas)]">
      <header className="flex h-[44px] shrink-0 items-center gap-0.5 pl-4 pr-2.5 max-md:h-[48px] max-md:pr-1">
        <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-[var(--fg)]" title={file.path}>{name}</span>
        {inTab ? (
          <a href={url} target="_blank" rel="noreferrer" className={action} aria-label="Open in a new tab" title="Open in a new tab"><ExternalIcon size={16} /></a>
        ) : null}
        <a href={fileUrl(file, false)} download="" className={action} aria-label="Download" title="Download"><DownloadIcon size={16} /></a>
        <button type="button" onClick={onClose} className={action} aria-label="Close file" title="Close (Esc)"><CloseIcon size={16} /></button>
      </header>
      <div className="chat-panel relative min-h-0 flex-1 overflow-hidden">
        {error ? (
          <div className="flex h-full items-center justify-center p-6">
            <Trouble className="w-full max-w-[420px]" title={`${name} isn’t opening.`} reason={error} onRetry={() => { setError(""); setAttempt((n) => n + 1); }} />
          </div>
        ) : kind === "pdf" ? (
          <iframe key={url} title={name} src={url} className="h-full w-full border-0" />
        ) : kind === "image" || kind === "svg" ? (
          <div className="flex h-full items-center justify-center overflow-auto p-4">
            {picture ? <img src={picture} alt={name} onError={() => setError("This picture could not be loaded.")} className="max-h-full max-w-full rounded-[8px] object-contain" /> : null}
          </div>
        ) : text === null ? null : kind === "html" ? (
          <iframe key={url} title={name} srcDoc={sealed(text)} sandbox="allow-scripts" className="h-full w-full border-0 bg-white [color-scheme:light]" />
        ) : kind === "markdown" ? (
          <div className="h-full overflow-y-auto px-5 py-4"><Markdown text={text} /></div>
        ) : (
          <pre className="m-0 h-full overflow-auto px-4 py-3 font-[family-name:var(--font-code)] text-[12.5px] leading-[1.6] text-[var(--fg)]">
            {text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}\n…` : text}
          </pre>
        )}
      </div>
    </section>
  );
}

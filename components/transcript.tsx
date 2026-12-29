"use client";

import { Trouble } from "./trouble";
import { memo, useEffect, useRef, useState } from "react";
import type { Block, Turn } from "../lib/types";
import { CheckIcon, ChevronIcon, CopyIcon } from "./icons";
import { Markdown } from "./markdown";
import { writeClipboard } from "../lib/clipboard";

const PRIMARY_ARG_KEYS = ["command", "cmd", "path", "file_path", "file", "pattern", "query", "url", "name", "prompt"];

function parseArgs(args: unknown): Record<string, unknown> | null {
  if (args && typeof args === "object") return args as Record<string, unknown>;
  if (typeof args === "string" && args.trim().startsWith("{")) {
    try {
      return JSON.parse(args) as Record<string, unknown>;
    } catch {
      return null;
    }
  }
  return null;
}

/** The one argument that tells you what a tool call did, e.g. Bash(npm test) or Read(src/app.ts). */
function primaryArg(args: unknown) {
  const parsed = parseArgs(args);
  if (!parsed) return typeof args === "string" ? args : "";
  const key = PRIMARY_ARG_KEYS.find((name) => typeof parsed[name] === "string" && parsed[name]);
  const value = key ? parsed[key] : Object.values(parsed).find((item) => typeof item === "string");
  return String(value ?? "").split("\n")[0];
}

function stringify(value: unknown) {
  if (value == null || value === "") return "";
  if (typeof value === "string") return value;
  return JSON.stringify(value, null, 2);
}

function firstLines(text: string, count: number) {
  const lines = text.split("\n");
  return { head: lines.slice(0, count).join("\n"), more: Math.max(0, lines.length - count) };
}

const ToolRow = memo(function ToolRow({ block }: { block: Extract<Block, { kind: "tool" }> }) {
  const [open, setOpen] = useState(false);
  const result = stringify(block.result);
  const args = stringify(parseArgs(block.args) ?? block.args);
  const preview = firstLines(result, 3);
  const dot =
    block.status === "running"
      ? "bg-[var(--accent)] pulse"
      : block.status === "error"
        ? "bg-[var(--err)]"
        : "bg-[var(--ok)]";

  return (
    <div className="font-[family-name:var(--font-code)] text-[13px] leading-6">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="group flex w-full items-start gap-2.5 text-left"
        aria-expanded={open}
      >
        <span className={`mt-[9px] h-[7px] w-[7px] shrink-0 ${dot}`} />
        <span className="min-w-0 flex-1 truncate">
          <span className="font-semibold text-[var(--fg)]">{block.name}</span>
          <span className="text-[var(--muted)]">({primaryArg(block.args)})</span>
        </span>
        <ChevronIcon size={14} className={`mt-[5px] shrink-0 text-[var(--subtle)] opacity-0 transition group-hover:opacity-100 ${open ? "rotate-180 opacity-100" : ""}`} />
      </button>

      {!open && result ? (
        <div className="flex gap-2 pl-[18px] text-[var(--muted)]">
          <span className="select-none text-[var(--subtle)]">⎿</span>
          <pre className="min-w-0 flex-1 whitespace-pre-wrap break-words font-[inherit]">
            {preview.head}
            {preview.more ? <span className="text-[var(--subtle)]">{`\n… +${preview.more} lines`}</span> : null}
          </pre>
        </div>
      ) : null}

      {!open && block.status === "running" && block.steps?.length ? (
        <div className="flex gap-2 pl-[18px] text-[var(--subtle)]">
          <span className="select-none">⎿</span>
          <span className="truncate">{block.steps[block.steps.length - 1]}</span>
        </div>
      ) : null}

      {open ? (
        <div className="mb-2 ml-[18px] mt-1 overflow-hidden border border-[var(--line)] bg-[var(--code-bg)]">
          {args ? (
            <pre className="max-h-60 overflow-auto whitespace-pre-wrap break-words border-b border-[var(--line)] px-3 py-2 text-[var(--fg-2)]">{args}</pre>
          ) : null}
          <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words px-3 py-2 text-[var(--muted)]">
            {result || (block.status === "running" ? "Running…" : "No output")}
          </pre>
        </div>
      ) : null}
    </div>
  );
});

function ThinkingRow({ text, live }: { text: string; live: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex items-center gap-1.5 text-[13px] text-[var(--muted)] hover:text-[var(--fg)]"
        aria-expanded={open}
      >
        <span className={live ? "spark text-[9px] text-[var(--accent)]" : "text-[9px] text-[var(--subtle)]"}>■</span>
        <span className={live ? "think-live" : undefined}>{live ? "Thinking" : "Thought"}</span>
        <ChevronIcon size={12} className={`transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open ? (
        <div className="mt-1.5 whitespace-pre-wrap border-l-2 border-[var(--line)] pl-3 text-[13.5px] italic leading-6 text-[var(--muted)]">
          {text}
        </div>
      ) : null}
    </div>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="inline-flex h-7 w-7 items-center justify-center text-[var(--subtle)] opacity-0 transition hover:bg-[var(--hover)] hover:text-[var(--fg)] group-hover/turn:opacity-100"
      onClick={() => {
        void writeClipboard(text).then((ok) => {
          if (!ok) return;
          setCopied(true);
          setTimeout(() => setCopied(false), 1200);
        });
      }}
      aria-label="Copy response"
    >
      {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
    </button>
  );
}

function formatTurnMeta(meta?: Turn["meta"]) {
  if (!meta) return "";
  const parts: string[] = [];
  if (typeof meta.cost === "number") parts.push(meta.cost === 0 ? "$0" : meta.cost < 0.01 ? `$${meta.cost.toFixed(4)}` : `$${meta.cost.toFixed(2)}`);
  const inTok = meta.promptTokens || 0;
  const outTok = meta.completionTokens || 0;
  if (inTok || outTok) parts.push(`${inTok >= 1000 ? `${(inTok / 1000).toFixed(1)}K` : inTok} in · ${outTok >= 1000 ? `${(outTok / 1000).toFixed(1)}K` : outTok} out`);
  if (meta.cachedTokens) parts.push(`${meta.cachedTokens >= 1000 ? `${(meta.cachedTokens / 1000).toFixed(1)}K` : meta.cachedTokens} cached`);
  if (meta.tps) parts.push(`${meta.tps} tok/s`);
  if (meta.ttftMs) parts.push(`${(meta.ttftMs / 1000).toFixed(1)}s TTFT`);
  if (meta.provider) parts.push(meta.provider);
  return parts.join(" · ");
}

function AssistantTurn({ turn, onRetry }: { turn: Turn; onRetry?: () => void }) {
  const lastIndex = turn.blocks.length - 1;
  const answer = turn.blocks.filter((block) => block.kind === "text").map((block) => (block as { text: string }).text).join("\n\n");
  const metaLine = !turn.running ? formatTurnMeta(turn.meta) : "";
  return (
    <div className="group/turn flex flex-col gap-2">
      {turn.blocks.map((block, index) => {
        if (block.kind === "text") return <Markdown key={block.id} text={block.text} />;
        if (block.kind === "thinking") return <ThinkingRow key={block.id} text={block.text} live={turn.running && index === lastIndex} />;
        if (block.kind === "tool") return <ToolRow key={block.id} block={block} />;
        if (block.text === "Interrupted") return <div key={block.id} className="text-[12.5px] text-[var(--muted)]">Stopped</div>;
        return <Trouble key={block.id} title={answer ? "The answer was cut short." : "That didn’t go through."} reason={block.text} onRetry={turn.running ? undefined : onRetry} />;
      })}
      {!turn.running && (answer || metaLine) ? (
        <div className="-ml-1.5 -mt-1 flex flex-wrap items-center gap-2 opacity-45 hover:opacity-100 group-hover/turn:opacity-90 light:opacity-0">
          {answer ? <CopyButton text={answer} /> : null}
          {metaLine ? <span className="font-[family-name:var(--font-code)] text-[11px] text-[var(--muted)] tabular-nums">{metaLine}</span> : null}
        </div>
      ) : null}
    </div>
  );
}

function useElapsed(active: boolean) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!active) return;
    const started = Date.now();
    setSeconds(0);
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [active]);
  return seconds;
}

/** Claude Code's live status line: spinning spark, verb, elapsed time, interrupt hint. */
export function StatusLine({ busy, status }: { busy: boolean; status?: string }) {
  const seconds = useElapsed(busy);
  if (!busy) return null;
  return (
    <div className="flex items-center gap-2 text-[13.5px] text-[var(--muted)]">
      <span className="spark text-[9px] text-[var(--accent)]">■</span>
      <span className="text-[var(--fg-2)]">{status || "Working"}…</span>
      <span className="text-[var(--subtle)]">
        ({seconds}s · <kbd className="font-[family-name:var(--font-ui)]">esc</kbd> to interrupt)
      </span>
    </div>
  );
}

export function Transcript({ turns, busy, status, onRetry }: { turns: Turn[]; busy: boolean; status?: string; onRetry?: () => void }) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const lastTop = useRef(0);
  const programmatic = useRef(false);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el || !pinned.current) return;
    programmatic.current = true;
    el.scrollTop = el.scrollHeight;
    lastTop.current = el.scrollTop;
  }, [turns, busy]);

  return (
    <div
      ref={scrollerRef}
      style={{ overflowAnchor: "none" }}
      className="min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-gutter:stable_both-edges]"
      onWheel={(e) => {
        if (e.deltaY < 0) pinned.current = false;
      }}
      onTouchMove={() => {
        pinned.current = false;
      }}
      onScroll={(event) => {
        const el = event.currentTarget;
        const top = el.scrollTop;
        if (programmatic.current) {
          programmatic.current = false;
          lastTop.current = top;
          return;
        }
        const atBottom = el.scrollHeight - top - el.clientHeight <= 24;
        if (top < lastTop.current - 2 && !atBottom) pinned.current = false;
        else if (atBottom) pinned.current = true;
        lastTop.current = top;
      }}
    >
      <div className="mx-auto flex w-full max-w-[746px] flex-col gap-5 px-[13px] pb-4 pt-4">
        {turns.map((turn) =>
          turn.role === "user" ? (
            <div key={turn.id} className="bubble ml-auto max-w-[82%] whitespace-pre-wrap rounded-[16px] border border-[var(--line)] bg-[var(--bubble)] px-3.5 py-2 text-[14px] leading-[1.55] light:border-transparent light:text-[15px]">
              {turn.text}
            </div>
          ) : (
            <AssistantTurn key={turn.id} turn={turn} onRetry={!busy && turn === turns[turns.length - 1] ? onRetry : undefined} />
          ),
        )}
        <StatusLine busy={busy} status={status} />
      </div>
    </div>
  );
}

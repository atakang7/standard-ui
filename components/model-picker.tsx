"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../lib/api";
import type { Model } from "../lib/types";
import { CheckIcon, ChevronIcon, SearchIcon } from "./icons";

let modelsPromise: Promise<Model[]> | null = null;

export function loadOpenRouterModels() {
  modelsPromise ??= api<{ models: Model[] }>("/standard-ui/api/models")
    .then((body) => body.models)
    .catch((error) => {
      modelsPromise = null;
      throw error;
    });
  return modelsPromise;
}

/** "Anthropic: Claude Sonnet 4" → "Claude Sonnet 4" for compact triggers. */
export function shortModelName(name: string) {
  return name.replace(/^[^:]+:\s*/, "");
}

export function formatModelPrice(value: number) {
  return value ? `$${value < 1 ? value.toFixed(2) : value.toFixed(value < 10 ? 1 : 0)}` : "free";
}

export function formatContextLabel(tokens: number) {
  if (!tokens) return "";
  return tokens >= 1_000_000 ? `${(tokens / 1_000_000).toFixed(tokens % 1_000_000 ? 1 : 0)}M` : `${Math.round(tokens / 1000)}K`;
}

type Filter = "all" | "free" | "reasoning" | "vision" | "tools";

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: "all", label: "All" },
  { id: "reasoning", label: "Reasoning" },
  { id: "vision", label: "Vision" },
  { id: "tools", label: "Tools" },
  { id: "free", label: "Free" },
];

export function ModelPicker({
  value,
  onChange,
  onResolve,
  disabled,
  placement = "up",
  prominent = false,
}: {
  value: string;
  onChange: (id: string) => void;
  onResolve?: (model: Model | null) => void;
  disabled?: boolean;
  placement?: "up" | "down";
  prominent?: boolean;
}) {
  const [models, setModels] = useState<Model[]>([]);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [cursor, setCursor] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadOpenRouterModels().then(setModels, (caught: Error) => setError(caught.message));
  }, []);

  const selected = useMemo(() => models.find((model) => model.id === value) || null, [models, value]);

  useEffect(() => {
    onResolve?.(selected);
  }, [selected, onResolve]);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const filtered = useMemo(() => {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    const list = models.filter((model) => {
      if (filter === "free" && !model.isFree) return false;
      if (filter === "reasoning" && !model.supportsReasoning) return false;
      if (filter === "vision" && !model.inputModalities?.includes("image")) return false;
      if (filter === "tools" && !model.supportsTools) return false;
      if (!terms.length) return true;
      return terms.every((term) => `${model.id} ${model.name} ${model.provider}`.toLowerCase().includes(term));
    });
    return list.slice(0, 200);
  }, [models, query, filter]);

  useEffect(() => setCursor(0), [query, filter]);
  useEffect(() => {
    listRef.current?.children[cursor]?.scrollIntoView({ block: "nearest" });
  }, [cursor]);

  const label = selected ? shortModelName(selected.name) : value ? value.split("/").pop() : "Choose model";

  function choose(model: Model) {
    onChange(model.id);
    setOpen(false);
    setQuery("");
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
        className={
          prominent
            ? "inline-flex h-7 items-center gap-1.5 rounded-[5px] border border-[var(--line-strong)] bg-[var(--raised)] px-2 text-[13px] font-semibold text-[var(--fg)] hover:border-[var(--fg)] disabled:opacity-50"
            : "inline-flex h-7 items-center gap-1.5 rounded-[5px] px-2 text-[13px] font-medium text-[var(--fg-2)] hover:bg-[var(--hover)] hover:text-[var(--fg)] disabled:opacity-50"
        }
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="max-w-[18rem] truncate">{label}</span>
        <ChevronIcon size={14} className={open ? "rotate-180" : ""} />
      </button>

      {open ? (
        <div
          className={`absolute z-30 w-[28rem] max-w-[92vw] overflow-hidden rounded-[7px] border border-[var(--line-strong)] bg-[var(--raised)] shadow-[var(--pop-shadow)] ${
            placement === "down" ? "left-0 top-[calc(100%+6px)]" : "bottom-full right-0 mb-2"
          }`}
        >
          <div className="flex items-center gap-2 border-b border-[var(--line)] px-3">
            <SearchIcon size={16} className="text-[var(--muted)]" />
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "ArrowDown") {
                  event.preventDefault();
                  setCursor((index) => Math.min(index + 1, filtered.length - 1));
                } else if (event.key === "ArrowUp") {
                  event.preventDefault();
                  setCursor((index) => Math.max(index - 1, 0));
                } else if (event.key === "Enter" && filtered[cursor]) {
                  event.preventDefault();
                  choose(filtered[cursor]);
                } else if (event.key === "Escape") {
                  setOpen(false);
                }
              }}
              placeholder={`Search ${models.length || ""} OpenRouter models…`}
              className="h-10 flex-1 bg-transparent text-[13.5px] placeholder:text-[var(--subtle)]"
            />
          </div>

          <div className="flex items-center gap-1 border-b border-[var(--line)] bg-[var(--rail)] px-2.5 py-1.5">
            {FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`px-2 py-0.5 font-[family-name:var(--font-code)] text-[11px] ${
                  filter === item.id
                    ? "bg-[var(--fg)] font-semibold text-[var(--canvas)]"
                    : "text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--fg)]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div ref={listRef} role="listbox" className="max-h-80 overflow-y-auto p-1">
            {error ? <p className="px-3 py-2 text-[13px] text-[var(--err)]">{error}</p> : null}
            {!error && !filtered.length ? (
              <p className="px-3 py-2 text-[13px] text-[var(--subtle)]">{models.length ? "No matching models" : "Loading models…"}</p>
            ) : null}
            {filtered.map((model, index) => {
              const hasVision = model.inputModalities?.includes("image");
              return (
                <button
                  key={model.id}
                  type="button"
                  role="option"
                  aria-selected={model.id === value}
                  onMouseEnter={() => setCursor(index)}
                  onClick={() => choose(model)}
                  className={`flex w-full items-center gap-2.5 border-l-2 px-2.5 py-2 text-left ${
                    model.id === value
                      ? "border-l-[var(--fg)] bg-[var(--active)]"
                      : index === cursor
                        ? "border-l-transparent bg-[var(--hover)]"
                        : "border-l-transparent"
                  }`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-[13.5px] font-semibold text-[var(--fg)]">{shortModelName(model.name)}</span>
                      <span className="shrink-0 font-[family-name:var(--font-code)] text-[10.5px] text-[var(--muted)]">{model.provider}</span>
                    </span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-1.5 font-[family-name:var(--font-code)] text-[11px] text-[var(--muted)]">
                      <span>{formatContextLabel(model.contextLength)} ctx</span>
                      <span>·</span>
                      <span>
                        {model.isFree ? "FREE" : `${formatModelPrice(model.promptPrice)} / ${formatModelPrice(model.completionPrice)}`}
                      </span>
                      {model.supportsReasoning ? <span className="border border-[var(--line-strong)] px-1 text-[10px] text-[var(--fg-2)]">Reasoning</span> : null}
                      {hasVision ? <span className="border border-[var(--line-strong)] px-1 text-[10px] text-[var(--fg-2)]">Vision</span> : null}
                      {model.supportsTools ? <span className="border border-[var(--line-strong)] px-1 text-[10px] text-[var(--fg-2)]">Tools</span> : null}
                    </span>
                  </span>
                  {model.id === value ? <CheckIcon size={16} className="shrink-0 text-[var(--fg)]" /> : null}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}

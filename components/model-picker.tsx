"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../lib/api";
import type { Model } from "../lib/types";
import { CheckIcon, ChevronIcon, SearchIcon } from "./icons";

let modelsPromise: Promise<Model[]> | null = null;

function loadModels() {
  modelsPromise ??= api<{ models: Model[] }>("/standard-ui/api/models")
    .then((body) => body.models)
    .catch((error) => {
      modelsPromise = null;
      throw error;
    });
  return modelsPromise;
}

/** "Anthropic: Claude Fable 5" → "Claude Fable 5" for the compact trigger. */
export function shortModelName(name: string) {
  return name.replace(/^[^:]+:\s*/, "");
}

function price(value: number) {
  return value ? `$${value < 1 ? value.toFixed(2) : value.toFixed(value < 10 ? 1 : 0)}` : "free";
}

function contextLabel(tokens: number) {
  if (!tokens) return "";
  return tokens >= 1_000_000 ? `${(tokens / 1_000_000).toFixed(tokens % 1_000_000 ? 1 : 0)}M` : `${Math.round(tokens / 1000)}K`;
}

export function ModelPicker({ value, onChange, disabled }: { value: string; onChange: (id: string) => void; disabled?: boolean }) {
  const [models, setModels] = useState<Model[]>([]);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadModels().then(setModels, (caught: Error) => setError(caught.message));
  }, []);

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
    const list = terms.length
      ? models.filter((model) => terms.every((term) => `${model.id} ${model.name}`.toLowerCase().includes(term)))
      : models;
    return list.slice(0, 200);
  }, [models, query]);

  useEffect(() => setCursor(0), [query]);
  useEffect(() => {
    listRef.current?.children[cursor]?.scrollIntoView({ block: "nearest" });
  }, [cursor]);

  const selected = models.find((model) => model.id === value);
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
        className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[13.5px] text-[var(--muted)] transition hover:bg-[var(--hover)] hover:text-[var(--fg)] disabled:opacity-50"
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="max-w-[16rem] truncate">{label}</span>
        <ChevronIcon size={13} />
      </button>

      {open ? (
        <div className="absolute bottom-full right-0 z-30 mb-2 w-[26rem] overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--raised)] shadow-[var(--pop-shadow)]">
          <div className="flex items-center gap-2 border-b border-[var(--line)] px-3">
            <SearchIcon size={15} className="text-[var(--subtle)]" />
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
              placeholder={`Search ${models.length || ""} OpenRouter models`}
              className="h-11 flex-1 bg-transparent text-[14px] placeholder:text-[var(--subtle)]"
            />
          </div>
          <div ref={listRef} role="listbox" className="max-h-80 overflow-y-auto p-1.5">
            {error ? <p className="px-3 py-2 text-[13px] text-[var(--err)]">{error}</p> : null}
            {!error && !filtered.length ? (
              <p className="px-3 py-2 text-[13px] text-[var(--subtle)]">{models.length ? "No matching models" : "Loading models…"}</p>
            ) : null}
            {filtered.map((model, index) => (
              <button
                key={model.id}
                type="button"
                role="option"
                aria-selected={model.id === value}
                onMouseEnter={() => setCursor(index)}
                onClick={() => choose(model)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left ${index === cursor ? "bg-[var(--hover)]" : ""}`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] text-[var(--fg)]">{shortModelName(model.name)}</span>
                  <span className="block truncate text-[12px] text-[var(--subtle)]">
                    {model.id} · {contextLabel(model.contextLength)} ctx · {price(model.promptPrice)}/{price(model.completionPrice)} per 1M
                  </span>
                </span>
                {model.id === value ? <CheckIcon size={15} className="shrink-0 text-[var(--accent)]" /> : null}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

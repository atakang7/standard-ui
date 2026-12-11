"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { BackendOption, ModelEndpointDetail, ModelOption } from "../../lib/types";

// ─── Formatting ───────────────────────────────────────────────────────────────

function formatPricePerMillion(pricePerToken: number | undefined) {
  if (pricePerToken === undefined || !Number.isFinite(pricePerToken)) return null;
  return pricePerToken === 0 ? "free" : "$" + formatPriceNumber(pricePerToken * 1_000_000);
}

function formatPriceNumber(value: number) {
  if (value >= 100) return value.toFixed(0);
  if (value >= 1) return value.toFixed(2);
  return value.toFixed(3).replace(/0+$/, "").replace(/\.$/, "");
}

function formatContext(contextWindow: number | undefined) {
  if (!contextWindow || contextWindow <= 0) return null;
  if (contextWindow >= 1_000_000) return trimNumber(contextWindow / 1_000_000) + "M ctx";
  if (contextWindow >= 1000) return trimNumber(contextWindow / 1000) + "K ctx";
  return contextWindow + " ctx";
}

function trimNumber(value: number) {
  return value.toFixed(value < 10 ? 1 : 0).replace(/\.0$/, "");
}

function formatModelLabel(model: ModelOption) {
  return model.name || model.meta || model.id;
}

function formatModelSub(model: ModelOption) {
  if (model.name && model.id !== model.name) return model.id;
  if (model.meta && model.meta !== model.id) return model.meta;
  return "";
}

function providerOf(model: ModelOption) {
  return model.provider || "other";
}

// ─── Component ───────────────────────────────────────────────────────────────

export type ModelPickerTheme = {
  control: string;
  backendChip: string;
};


type ModelPickerProps = {
  theme: ModelPickerTheme;
  isDark: boolean;
  backends: BackendOption[];
  selectedBackend: string;
  models: ModelOption[];
  selectedModel: string;
  selectedEndpoint: string;
  disabled: boolean;
  onRefreshModels: () => void;
  onSelectModel: (modelId: string) => void;
  onSelectEndpoint: (endpointTag: string) => void;
};

export function ModelPicker({
  theme,
  isDark,
  backends,
  selectedBackend,
  models,
  selectedModel,
  selectedEndpoint,
  disabled,
  onRefreshModels,
  onSelectModel,
  onSelectEndpoint,
}: ModelPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);
  const [endpoints, setEndpoints] = useState<ModelEndpointDetail[]>([]);
  const [endpointsLoading, setEndpointsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<"model" | "provider">("model");
  const [selectedModelForProvider, setSelectedModelForProvider] = useState("");
  const rootRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const selectedModelOption = models.find((model) => model.id === selectedModel) ?? null;
  const chatBackends = backends.filter((backend) => backend.id !== "axon");
  const isWorkMode = selectedBackend === "axon";

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return models;
    return models.filter((model) => {
      const haystack = [model.id, model.name ?? "", model.meta ?? "", model.provider ?? ""]
        .join(" ")
        .toLowerCase();
      return needle.split(/\s+/).every((part) => haystack.includes(part));
    });
  }, [models, query]);

  useEffect(() => {
    setHighlight(0);
  }, [query]);

  // Load inference-provider endpoints for the selected model (OpenRouter).
  useEffect(() => {
    if (!open || !selectedModel || isWorkMode) return;
    let cancelled = false;
    setEndpointsLoading(true);
    fetch(`/api/models?backend=${encodeURIComponent(selectedBackend)}&model=${encodeURIComponent(selectedModel)}&endpoints=1`)
      .then((response) => (response.ok ? response.json() : { endpoints: [] }))
      .then((payload: { endpoints?: ModelEndpointDetail[] }) => {
        if (!cancelled) setEndpoints(payload.endpoints ?? []);
      })
      .catch(() => {
        if (!cancelled) setEndpoints([]);
      })
      .finally(() => {
        if (!cancelled) setEndpointsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, selectedBackend, selectedModel, isWorkMode]);

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: MouseEvent | TouchEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const node = searchRef.current;
    node?.focus();
    node?.select();
    onRefreshModels();
  }, [open, onRefreshModels]);

  useEffect(() => {
    if (highlight < 0) return;
    const listNode = listRef.current?.querySelector<HTMLElement>("[data-selected-highlight='1']");
    listNode?.scrollIntoView({ block: "nearest" });
  }, [highlight]);

  function openMenu() {
    if (disabled || isWorkMode) return;
    setQuery("");
    setOpen(true);
  }

  function pick(modelId: string) {
    onSelectModel(modelId);
    if (modelId !== selectedModel) setEndpointsLoading(true);
    // Keep the menu open so the inference-provider row becomes selectable.
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (!open) {
      if (event.key === "Enter" || event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        openMenu();
      }
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlight((current) => Math.min(current + 1, filtered.length - 1));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlight((current) => Math.max(current - 1, 0));
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const model = filtered[highlight];
      if (model) pick(model.id);
    }
  }

  if (isWorkMode) {
    const projectLabel = selectedModelOption?.meta?.split(" — ")[0] || selectedModelOption?.name || "Project";
    return <span className={theme.backendChip}>Axon · {projectLabel}</span>;
  }

  const menuSurfaceClass = isDark
    ? "border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
    : "border-[var(--border-hairline)] bg-white text-[var(--text-primary)]";
  const searchInputClass = isDark
    ? "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)] placeholder:text-[var(--text-subtle)]"
    : "border-[var(--border-hairline)] bg-[var(--bg-rail)] text-[var(--text-primary)] placeholder:text-[var(--text-subtle)]";
  const chipClass = isDark
    ? "border-[var(--border-hairline)] text-[var(--text-muted)] hover:bg-[var(--border-hairline)] hover:text-[var(--text-primary)]"
    : "border-[var(--border-hairline)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]";
  const chipActiveClass = isDark
    ? "border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]"
    : "border-[var(--accent)] bg-[var(--accent)] text-white";
  const rowBaseClass = isDark
    ? "hover:bg-[var(--bg-hover)]"
    : "hover:bg-[var(--bg-rail)]";
  const rowActiveClass = isDark ? "bg-[var(--accent-soft)]" : "bg-[var(--bg-hover)]";
  const dividerClass = "border-[var(--border-hairline)]";
  const mutedClass = "text-[var(--text-muted)]";
  const strongClass = "text-[var(--text-primary)]";

  return (
    <div ref={rootRef} className="relative min-w-0" data-model-picker="1">
      <button
        type="button"
        className={theme.control + " flex max-w-[52vw] min-w-0 items-center gap-2 sm:max-w-[26rem]"}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={onKeyDown}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        data-ignore-global-keys="1"
      >
        <span className="flex min-w-0 items-baseline gap-1.5 truncate text-left">
          <span className="truncate">
            {selectedModelOption ? formatModelLabel(selectedModelOption) : "Select model…"}
          </span>
          <span className={"hidden truncate text-[12px] sm:inline " + mutedClass}>
            {selectedModelOption
              ? [priceContextSummary(selectedModelOption), selectedEndpoint
                ? `via ${endpoints.find((e) => e.id === selectedEndpoint)?.providerName ?? selectedEndpoint}`
                : ""]
                  .filter(Boolean)
                  .join(" · ")
              : ""}
          </span>
        </span>
        <svg viewBox="0 0 12 12" className="ml-auto h-3 w-3 shrink-0 opacity-60" aria-hidden="true">
          <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>

      {open ? (
        <div
          className={
            "absolute bottom-full left-0 z-50 mb-1 w-[min(30rem,88vw)] overflow-hidden rounded-xl border shadow-xl " +
            menuSurfaceClass
          }
          style={{ maxHeight: "min(50vh, 28rem)" } as CSSProperties}
        >
          <div className="flex items-center gap-1 px-2 pt-2">
            <button
              type="button"
              className={"rounded-lg px-3 py-1 text-[11px] font-medium transition " +
                (activeTab === "model" ? chipActiveClass : chipClass + " border")}
              onClick={() => setActiveTab("model")}
            >
              Model
            </button>
            <button
              type="button"
              className={"rounded-lg px-3 py-1 text-[11px] font-medium transition " +
                (activeTab === "provider" ? chipActiveClass : chipClass + " border")}
              onClick={() => { setActiveTab("provider"); setSelectedModelForProvider(selectedModel); }}
            >
              Provider
            </button>
          </div>

          {activeTab === "model" ? (
          <div className="p-2">
            <input
              ref={searchRef}
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Search models…"
              className={"h-9 w-full rounded-lg border px-3 text-sm outline-none " + searchInputClass}
              data-ignore-global-keys="1"
            />
          </div>
          ) : null}

          <div ref={listRef} className="overflow-y-auto pb-1" style={{ maxHeight: "calc(min(50vh, 28rem) - 4.5rem)" }}>
            {activeTab === "provider" ? (
              <ProviderTab
                endpoints={endpoints}
                endpointsLoading={endpointsLoading}
                selectedEndpoint={selectedEndpoint}
                onSelectEndpoint={(tag) => { onSelectEndpoint(tag); }}
                chipActiveClass={chipActiveClass}
                chipClass={chipClass}
                rowBaseClass={rowBaseClass}
                rowActiveClass={rowActiveClass}
                dividerClass={dividerClass}
                mutedClass={mutedClass}
                strongClass={strongClass}
                isDark={isDark}
              />
            ) : (
            <>
            {filtered.length === 0 ? (
              <p className={"px-3 py-6 text-center text-sm " + mutedClass}>No models match.</p>
            ) : null}
            {filtered.map((model, index) => {
              const isSelected = model.id === selectedModel;
              const isHighlighted = index === highlight;
              const sub = formatModelSub(model);
              return (
                <button
                  key={model.id}
                  type="button"
                  data-selected-highlight={isHighlighted ? "1" : undefined}
                  className={"flex w-full items-start gap-3 px-3 py-2 text-left transition " + rowBaseClass +
                    (isSelected ? " " + rowActiveClass : "")}
                  onMouseEnter={() => setHighlight(index)}
                  onClick={() => pick(model.id)}
                >
                  <span className="min-w-0 flex-1">
                    <span className={"block truncate text-sm font-medium " + strongClass}>
                      {formatModelLabel(model)}
                    </span>
                    {sub ? (
                      <span className={"block truncate text-[11px] " + mutedClass}>{sub}</span>
                    ) : null}
                  </span>
                  <span className={"shrink-0 pt-0.5 text-right text-[11px] leading-tight " + mutedClass}>
                    {modelDetailChips(model, isDark)}
                  </span>
                </button>
              );
            })}
            </>
            )}
          </div>

          <div className={"border-t px-3 py-1.5 text-[10px] " + dividerClass + " " + mutedClass}>
            {activeTab === "provider"
              ? endpoints.length + " inference providers for this model · ranked by value, speed & cache"
              : filtered.length + " of " + models.length + " models · prices per 1M tokens"}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function priceContextSummary(model: ModelOption) {
  const parts: string[] = [];
  const input = formatPricePerMillion(model.pricing?.prompt);
  const output = formatPricePerMillion(model.pricing?.completion);
  if (input || output) {
    parts.push("$" + (input ? input.replace("$", "") : "?") + " / " + (output ? output.replace("$", "") : "?") + " per 1M");
  }
  const ctx = formatContext(model.contextWindow);
  if (ctx) parts.push(ctx);
  return parts.join(" · ") || model.provider || "";
}

function modelDetailChips(model: ModelOption, isDark: boolean) {
  const chip = isDark
    ? "rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 font-medium"
    : "rounded bg-[var(--bg-rail)] px-1.5 py-0.5 font-medium";
  const input = formatPricePerMillion(model.pricing?.prompt);
  const output = formatPricePerMillion(model.pricing?.completion);
  const ctx = formatContext(model.contextWindow);
  const provider = model.provider ? providerOf(model) : "";
  return (
    <span className="flex flex-col items-end gap-0.5">
      {input !== null || output !== null ? (
        <span className={chip}>
          {input ?? "?"} in · {output ?? "?"} out
        </span>
      ) : null}
      {ctx ? <span className={chip}>{ctx}</span> : null}
      {provider && !model.name ? <span className={chip}>{provider}</span> : null}
    </span>
  );
}

type ProviderTabProps = {
  endpoints: ModelEndpointDetail[];
  endpointsLoading: boolean;
  selectedEndpoint: string;
  onSelectEndpoint: (tag: string) => void;
  chipActiveClass: string;
  chipClass: string;
  rowBaseClass: string;
  rowActiveClass: string;
  dividerClass: string;
  mutedClass: string;
  strongClass: string;
  isDark: boolean;
};

function ProviderTab({
  endpoints,
  endpointsLoading,
  selectedEndpoint,
  onSelectEndpoint,
  rowBaseClass,
  rowActiveClass,
  dividerClass,
  mutedClass,
  strongClass,
  isDark,
}: ProviderTabProps) {
  const selected = endpoints.find((e) => e.id === selectedEndpoint);

  const badge = (label: string) =>
    isDark
      ? "rounded bg-[#f0ece3] px-1.5 py-0.5 text-[10px] font-semibold text-[#2b2925]"
      : "rounded bg-[#30302e] px-1.5 py-0.5 text-[10px] font-semibold text-white";

  const statChip = (text: string) =>
    isDark ? "rounded bg-[var(--bg-elevated)] px-1.5 py-0.5" : "rounded bg-[var(--bg-rail)] px-1.5 py-0.5";

  const rows: ModelEndpointDetail[] = endpoints;

  return (
    <div className="px-1">
      {endpointsLoading && endpoints.length === 0 ? (
        <p className={"px-3 py-6 text-center text-sm " + mutedClass}>Loading providers…</p>
      ) : null}
      {!endpointsLoading && endpoints.length === 0 ? (
        <p className={"px-3 py-6 text-center text-sm " + mutedClass}>
          No provider stats for this model.
        </p>
      ) : null}

      <div className={"mx-2 mb-2 rounded-lg border px-3 py-2 " + dividerClass}>
        <p className={"text-[10px] font-semibold uppercase tracking-[0.08em] " + mutedClass}>
          {selected ? "Currently selected · " + selected.providerName : "Recommended providers"}
        </p>
        <p className={"text-[11px] " + mutedClass}>
          {selected
            ? formatPricePerMillion(selected.pricing?.prompt) + " in · " + formatPricePerMillion(selected.pricing?.completion) + " out per 1M" +
              (selected.throughputLast30m?.p50 ? " · " + trimNumber(selected.throughputLast30m.p50) + " t/s" : "") +
              (selected.latencyLast30m?.p50 ? " · " + trimNumber(selected.latencyLast30m.p50) + " ms p50" : "")
            : "Pick one to pin it. Badges show best overall, cache, speed and value."}
        </p>
      </div>

      {rows.map((entry) => {
        const isActive = selectedEndpoint === entry.id;
        const priceIn = formatPricePerMillion(entry.pricing?.prompt);
        const priceOut = formatPricePerMillion(entry.pricing?.completion);
        const cacheRead = entry.pricing?.cacheRead !== undefined ? formatPricePerMillion(entry.pricing.cacheRead) : null;
        const tput = entry.throughputLast30m?.p50 ? trimNumber(entry.throughputLast30m.p50) : null;
        const lat = entry.latencyLast30m?.p50 ? trimNumber(entry.latencyLast30m.p50) : null;
        const uptime = entry.uptimeLast30m !== undefined ? Math.round(entry.uptimeLast30m) + "%" : null;
        const badges = [
              entry.bestOverall ? "Best overall" : "",
              entry.bestCache ? "Best cache" : "",
              entry.bestSpeed ? "Fastest" : "",
              entry.bestValue ? "Best value" : "",
            ].filter(Boolean);
        return (
          <button
            key={entry.id || "default"}
            type="button"
            className={"flex w-full items-start gap-3 px-3 py-2 text-left transition " + rowBaseClass +
              (isActive ? " " + rowActiveClass : "")}
            onClick={() => onSelectEndpoint(entry.id)}
          >
            <span className="min-w-0 flex-1">
              <span className={"flex flex-wrap items-center gap-1.5 " + strongClass}>
                <span className="text-sm font-medium">{entry.providerName}</span>
                {badges.map((b) => (
                  <span key={b} className={badge(b)}>{b}</span>
                ))}
                {isActive ? <span className={badge("selected")} style={{ opacity: 0.7 }}>✓</span> : null}
              </span>
              <span className={"mt-0.5 block truncate text-[11px] " + mutedClass}>
                {[
                      cacheRead !== null ? `cache-read $${cacheRead}/1M` : "",
                      tput ? `${tput} t/s out` : "",
                      lat ? `${lat} ms p50` : "",
                      uptime ? `uptime ${uptime}` : "",
                      entry.supportsImplicitCaching ? "implicit cache" : "",
                    ].filter(Boolean).join(" · ")}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

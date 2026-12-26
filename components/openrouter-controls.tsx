"use client";

import { useEffect, useRef, useState } from "react";
import type { Model, OpenRouterSettings } from "../lib/types";
import { CloseIcon } from "./icons";

type Tab = "think" | "sampling" | "routing" | "system";

const TABS: Array<{ id: Tab; label: string }> = [
  { id: "think", label: "Think & Web" },
  { id: "sampling", label: "Sampling" },
  { id: "routing", label: "Routing" },
  { id: "system", label: "System" },
];

const EFFORTS: Array<{ id: NonNullable<OpenRouterSettings["reasoningEffort"]>; label: string }> = [
  { id: "", label: "Auto" },
  { id: "none", label: "Off" },
  { id: "minimal", label: "Min" },
  { id: "low", label: "Low" },
  { id: "medium", label: "Med" },
  { id: "high", label: "High" },
  { id: "xhigh", label: "XHi" },
  { id: "max", label: "Max" },
];

const VERBOSITIES: Array<{ id: NonNullable<OpenRouterSettings["verbosity"]>; label: string }> = [
  { id: "", label: "Auto" },
  { id: "low", label: "Low" },
  { id: "medium", label: "Med" },
  { id: "high", label: "High" },
  { id: "max", label: "Max" },
];

const SORTS: Array<{ id: NonNullable<OpenRouterSettings["providerSort"]>; label: string }> = [
  { id: "", label: "Default" },
  { id: "price", label: "Price" },
  { id: "throughput", label: "Speed" },
  { id: "latency", label: "Latency" },
];

const DATA_POLICIES: Array<{ id: NonNullable<OpenRouterSettings["providerDataCollection"]>; label: string }> = [
  { id: "", label: "Default" },
  { id: "allow", label: "Allow" },
  { id: "deny", label: "Deny" },
];

const WEB_ENGINES: Array<{ id: NonNullable<OpenRouterSettings["webEngine"]>; label: string }> = [
  { id: "", label: "Auto" },
  { id: "native", label: "Native" },
  { id: "exa", label: "Exa" },
];

export function countActiveSettings(s: OpenRouterSettings, systemPrompt: string): number {
  let n = systemPrompt.trim() ? 1 : 0;
  if (s.reasoningEffort) n++;
  if (s.reasoningMaxTokens) n++;
  if (s.reasoningExclude) n++;
  if (s.webSearch) n++;
  if (s.responseHealing) n++;
  if (s.verbosity) n++;
  if (s.maxTokens) n++;
  if (s.middleOut) n++;
  if (s.jsonMode) n++;
  if (s.stop?.trim()) n++;
  for (const k of ["temperature", "topP", "topK", "minP", "topA", "frequencyPenalty", "presencePenalty", "repetitionPenalty", "seed"] as const) {
    if (typeof s[k] === "number" && Number.isFinite(s[k])) n++;
  }
  if (s.providerSort) n++;
  if (s.providerOrder?.trim()) n++;
  if (s.providerOnly?.trim()) n++;
  if (s.providerIgnore?.trim()) n++;
  if (s.providerQuantizations?.trim()) n++;
  if (s.providerAllowFallbacks === false) n++;
  if (s.providerRequireParameters) n++;
  if (s.providerDataCollection) n++;
  if (s.providerZdr) n++;
  if (s.fallbackModels?.trim()) n++;
  return n;
}

export function activeSummaryTags(s: OpenRouterSettings): string[] {
  const tags: string[] = [];
  if (s.reasoningEffort) tags.push(`think:${s.reasoningEffort}`);
  if (s.reasoningMaxTokens) tags.push(`think≤${s.reasoningMaxTokens}`);
  if (s.webSearch) tags.push("web");
  if (s.verbosity) tags.push(`verb:${s.verbosity}`);
  if (typeof s.temperature === "number") tags.push(`t=${s.temperature}`);
  if (s.jsonMode) tags.push("json");
  if (s.middleOut) tags.push("middle-out");
  if (s.providerSort) tags.push(`sort:${s.providerSort}`);
  if (s.providerZdr) tags.push("zdr");
  return tags;
}

function numVal(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : undefined;
}

const inputCls =
  "h-7 w-full rounded-[4px] border border-[var(--line-strong)] bg-[var(--canvas)] px-2 font-[family-name:var(--font-code)] text-[11.5px] text-[var(--fg)] placeholder:text-[var(--subtle)]";

function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: Array<{ id: T; label: string }>;
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-0.5 rounded-[5px] border border-[var(--line-strong)] bg-[var(--canvas)] p-0.5">
      {options.map((opt) => (
        <button
          key={opt.id || "_default"}
          type="button"
          onClick={() => onChange(opt.id)}
          className={`flex-1 rounded-[3px] px-1.5 py-0.5 font-[family-name:var(--font-code)] text-[10.5px] ${
            value === opt.id
              ? "bg-[var(--fg)] font-semibold text-[var(--canvas)]"
              : "text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--fg)]"
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

function NumField({
  label,
  value,
  placeholder,
  step = "0.1",
  min,
  max,
  supported,
  onChange,
}: {
  label: string;
  value?: number;
  placeholder: string;
  step?: string;
  min?: number;
  max?: number;
  supported?: boolean;
  onChange: (next: number | undefined) => void;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="flex items-center justify-between text-[11px] text-[var(--fg-2)]">
        <span>{label}</span>
        {supported ? <span className="h-1.5 w-1.5 rounded-[2px] bg-[var(--ok)]" title="Supported by this model" /> : null}
      </span>
      <input
        type="number"
        step={step}
        min={min}
        max={max}
        value={value ?? ""}
        placeholder={placeholder}
        onChange={(e) => onChange(numVal(e.target.value))}
        className={inputCls}
      />
    </label>
  );
}

function CheckRow({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (next: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-2 rounded-[4px] px-1.5 py-1 hover:bg-[var(--hover)]">
      <span className="min-w-0">
        <span className="block text-[12px] text-[var(--fg)]">{label}</span>
        {hint ? <span className="block text-[10.5px] text-[var(--muted)]">{hint}</span> : null}
      </span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-3.5 w-3.5 shrink-0 accent-[var(--fg)]"
      />
    </label>
  );
}

export function OpenRouterControls({
  open,
  onClose,
  settings,
  onChange,
  onReset,
  systemPrompt,
  onSystemPrompt,
  modelMeta,
}: {
  open: boolean;
  onClose: () => void;
  settings: OpenRouterSettings;
  onChange: (patch: Partial<OpenRouterSettings>) => void;
  onReset: () => void;
  systemPrompt: string;
  onSystemPrompt: (value: string) => void;
  modelMeta: Model | null;
}) {
  const [tab, setTab] = useState<Tab>("think");
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const onClick = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) onClose();
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open, onClose]);

  if (!open) return null;

  const params = new Set(modelMeta?.supportedParameters ?? []);
  const has = (p: string) => params.size === 0 || params.has(p);
  const activeCount = countActiveSettings(settings, systemPrompt);

  return (
    <div
      ref={panelRef}
      className="absolute right-3.5 top-[48px] z-30 w-[390px] max-w-[calc(100vw-24px)] overflow-hidden rounded-[7px] border border-[var(--line-strong)] bg-[var(--raised)] shadow-[var(--pop-shadow)]"
    >
      <div className="flex items-center justify-between border-b border-[var(--line)] bg-[var(--rail)] px-3 py-2">
        <div className="flex items-center gap-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-[4px] px-2 py-1 text-[11.5px] font-medium ${
                tab === t.id ? "bg-[var(--active)] font-semibold text-[var(--fg)]" : "text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--fg)]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          {activeCount > 0 ? (
            <button
              type="button"
              onClick={onReset}
              className="rounded-[4px] px-1.5 py-0.5 font-[family-name:var(--font-code)] text-[10.5px] text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--fg)]"
              title="Reset all overrides to provider defaults"
            >
              Reset
            </button>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--fg)]"
            aria-label="Close OpenRouter controls"
          >
            <CloseIcon size={14} />
          </button>
        </div>
      </div>

      <div className="max-h-[70vh] overflow-y-auto p-3">
        {tab === "think" ? (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-[11px] text-[var(--fg-2)]">
                <span>Reasoning effort</span>
                <span className="font-[family-name:var(--font-code)] text-[10px] text-[var(--muted)]">
                  {modelMeta?.supportsReasoning ? "supported" : "model default"}
                </span>
              </div>
              <Segmented
                options={EFFORTS}
                value={settings.reasoningEffort ?? ""}
                onChange={(reasoningEffort) => onChange({ reasoningEffort })}
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <NumField
                label="Thinking max tokens"
                value={settings.reasoningMaxTokens}
                placeholder="auto"
                step="256"
                min={0}
                supported={modelMeta?.supportsReasoning}
                onChange={(reasoningMaxTokens) => onChange({ reasoningMaxTokens })}
              />
              <NumField
                label="Max output tokens"
                value={settings.maxTokens}
                placeholder={modelMeta?.maxCompletionTokens ? String(modelMeta.maxCompletionTokens) : "8000"}
                step="512"
                min={1}
                supported={has("max_tokens")}
                onChange={(maxTokens) => onChange({ maxTokens })}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] text-[var(--fg-2)]">Verbosity</span>
              <Segmented
                options={VERBOSITIES}
                value={settings.verbosity ?? ""}
                onChange={(verbosity) => onChange({ verbosity })}
              />
            </div>

            <div className="border-t border-[var(--line)] pt-2">
              <CheckRow
                label="Web search (:online)"
                hint="Ground replies with live web results"
                checked={Boolean(settings.webSearch)}
                onChange={(webSearch) => onChange({ webSearch })}
              />
              {settings.webSearch ? (
                <div className="mt-1.5 grid grid-cols-2 gap-2 px-1.5 pb-1">
                  <div className="flex flex-col gap-1">
                    <span className="text-[11px] text-[var(--fg-2)]">Search engine</span>
                    <Segmented
                      options={WEB_ENGINES}
                      value={settings.webEngine ?? ""}
                      onChange={(webEngine) => onChange({ webEngine })}
                    />
                  </div>
                  <NumField
                    label="Max results"
                    value={settings.webMaxResults}
                    placeholder="5"
                    step="1"
                    min={1}
                    max={20}
                    onChange={(webMaxResults) => onChange({ webMaxResults })}
                  />
                </div>
              ) : null}
              <CheckRow
                label="Exclude reasoning trace"
                hint="Reason internally without returning thoughts"
                checked={Boolean(settings.reasoningExclude)}
                onChange={(reasoningExclude) => onChange({ reasoningExclude })}
              />
              <CheckRow
                label="Middle-out compression"
                hint="Auto-trim middle turns when nearing context limit"
                checked={Boolean(settings.middleOut)}
                onChange={(middleOut) => onChange({ middleOut })}
              />
              <CheckRow
                label="JSON object mode"
                hint="Force valid JSON response_format"
                checked={Boolean(settings.jsonMode)}
                onChange={(jsonMode) => onChange({ jsonMode })}
              />
              <CheckRow
                label="Response healing"
                hint="Repair malformed JSON outputs server-side"
                checked={Boolean(settings.responseHealing)}
                onChange={(responseHealing) => onChange({ responseHealing })}
              />
            </div>
          </div>
        ) : null}

        {tab === "sampling" ? (
          <div className="flex flex-col gap-2.5">
            <p className="text-[11px] text-[var(--muted)]">
              Leave blank to use the upstream provider&apos;s native default. Green dots mark parameters declared by this model.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <NumField label="Temperature" value={settings.temperature} placeholder="default" step="0.1" min={0} max={2} supported={has("temperature")} onChange={(temperature) => onChange({ temperature })} />
              <NumField label="Top P" value={settings.topP} placeholder="default" step="0.05" min={0} max={1} supported={has("top_p")} onChange={(topP) => onChange({ topP })} />
              <NumField label="Top K" value={settings.topK} placeholder="default" step="1" min={0} supported={has("top_k")} onChange={(topK) => onChange({ topK })} />
              <NumField label="Min P" value={settings.minP} placeholder="default" step="0.05" min={0} max={1} supported={has("min_p")} onChange={(minP) => onChange({ minP })} />
              <NumField label="Top A" value={settings.topA} placeholder="default" step="0.05" min={0} max={1} supported={has("top_a")} onChange={(topA) => onChange({ topA })} />
              <NumField label="Seed" value={settings.seed} placeholder="random" step="1" supported={has("seed")} onChange={(seed) => onChange({ seed })} />
              <NumField label="Frequency penalty" value={settings.frequencyPenalty} placeholder="0" step="0.1" min={-2} max={2} supported={has("frequency_penalty")} onChange={(frequencyPenalty) => onChange({ frequencyPenalty })} />
              <NumField label="Presence penalty" value={settings.presencePenalty} placeholder="0" step="0.1" min={-2} max={2} supported={has("presence_penalty")} onChange={(presencePenalty) => onChange({ presencePenalty })} />
              <NumField label="Repetition penalty" value={settings.repetitionPenalty} placeholder="1" step="0.05" min={0} max={2} supported={has("repetition_penalty")} onChange={(repetitionPenalty) => onChange({ repetitionPenalty })} />
              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-[var(--fg-2)]">Stop sequences</span>
                <input
                  value={settings.stop ?? ""}
                  placeholder="comma, separated"
                  onChange={(e) => onChange({ stop: e.target.value })}
                  className={inputCls}
                />
              </label>
            </div>
          </div>
        ) : null}

        {tab === "routing" ? (
          <div className="flex flex-col gap-2.5">
            <div className="flex flex-col gap-1">
              <span className="text-[11px] text-[var(--fg-2)]">Sort providers by</span>
              <Segmented options={SORTS} value={settings.providerSort ?? ""} onChange={(providerSort) => onChange({ providerSort })} />
            </div>

            <div className="flex flex-col gap-1">
              <span className="text-[11px] text-[var(--fg-2)]">Data collection</span>
              <Segmented options={DATA_POLICIES} value={settings.providerDataCollection ?? ""} onChange={(providerDataCollection) => onChange({ providerDataCollection })} />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-[var(--fg-2)]">Provider order</span>
                <input
                  value={settings.providerOrder ?? ""}
                  placeholder="anthropic, bedrock"
                  onChange={(e) => onChange({ providerOrder: e.target.value })}
                  className={inputCls}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-[var(--fg-2)]">Quantizations</span>
                <input
                  value={settings.providerQuantizations ?? ""}
                  placeholder="fp8, bf16, int8"
                  onChange={(e) => onChange({ providerQuantizations: e.target.value })}
                  className={inputCls}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-[var(--fg-2)]">Only providers</span>
                <input
                  value={settings.providerOnly ?? ""}
                  placeholder="allowlist slugs"
                  onChange={(e) => onChange({ providerOnly: e.target.value })}
                  className={inputCls}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-[var(--fg-2)]">Ignore providers</span>
                <input
                  value={settings.providerIgnore ?? ""}
                  placeholder="blocklist slugs"
                  onChange={(e) => onChange({ providerIgnore: e.target.value })}
                  className={inputCls}
                />
              </label>
            </div>

            <label className="flex flex-col gap-1">
              <span className="text-[11px] text-[var(--fg-2)]">Fallback models</span>
              <input
                value={settings.fallbackModels ?? ""}
                placeholder="openai/gpt-4o, google/gemini-2.5-pro"
                onChange={(e) => onChange({ fallbackModels: e.target.value })}
                className={inputCls}
              />
            </label>

            <div className="border-t border-[var(--line)] pt-1.5">
              <CheckRow
                label="Zero Data Retention (ZDR)"
                hint="Route only to ZDR-compliant endpoints"
                checked={Boolean(settings.providerZdr)}
                onChange={(providerZdr) => onChange({ providerZdr })}
              />
              <CheckRow
                label="Require all parameters"
                hint="Only use providers supporting every active param"
                checked={Boolean(settings.providerRequireParameters)}
                onChange={(providerRequireParameters) => onChange({ providerRequireParameters })}
              />
              <CheckRow
                label="Allow fallbacks"
                hint="Automatically fail over if primary provider errors"
                checked={settings.providerAllowFallbacks !== false}
                onChange={(allow) => onChange({ providerAllowFallbacks: allow })}
              />
            </div>
          </div>
        ) : null}

        {tab === "system" ? (
          <div className="flex flex-col gap-2">
            <span className="text-[11px] text-[var(--muted)]">
              Prepended as the system message on every turn in this chat.
            </span>
            <textarea
              value={systemPrompt}
              onChange={(e) => onSystemPrompt(e.target.value)}
              rows={6}
              placeholder="You are a concise, precise assistant…"
              className="w-full resize-y rounded-[5px] border border-[var(--line-strong)] bg-[var(--canvas)] px-2.5 py-2 text-[13px] leading-5 text-[var(--fg)] placeholder:text-[var(--subtle)]"
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}

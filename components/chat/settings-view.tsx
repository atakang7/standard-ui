"use client";

import { useState } from "react";
import type { ProviderTheme } from "./providers";
import type { AppearanceMode } from "../../lib/types";
import {
  STREAM_FORMAT_OPTIONS,
  stringifyHeaders,
  useProviderIntegrations,
  type ProviderModelsSource,
  type ProviderStreamFormat,
} from "../../hooks/use-provider-integrations";
import { AxonProjectsSettings } from "./axon-projects-settings";

type AppearanceChoice = {
  id: AppearanceMode;
  label: string;
  note: string;
};

type SettingsSection = "general" | "axon" | "integrations";

const APPEARANCE_CHOICES: AppearanceChoice[] = [
  { id: "light", label: "Light", note: "Always use the light interface." },
  { id: "system", label: "System", note: "Match your system appearance." },
  { id: "dark", label: "Dark", note: "Always use the dark interface." },
];

type SettingsViewProps = {
  theme: ProviderTheme;
  appearanceMode: AppearanceMode;
  streamReadabilityPace: number;
  onAppearanceModeSelect: (mode: AppearanceMode) => void;
  onStreamReadabilityPaceChange: (value: number) => void;
  onProvidersChanged?: () => void;
};

export function SettingsView({
  theme,
  appearanceMode,
  streamReadabilityPace,
  onAppearanceModeSelect,
  onStreamReadabilityPaceChange,
  onProvidersChanged,
}: SettingsViewProps) {
  const isDark = theme.isDark;
  const [section, setSection] = useState<SettingsSection>("general");
  const {
    providers,
    providersError,
    providerName,
    setProviderName,
    providerBaseUrl,
    setProviderBaseUrl,
    modelsPath,
    setModelsPath,
    chatPath,
    setChatPath,
    modelsSource,
    setModelsSource,
    streamFormat,
    setStreamFormat,
    headersInput,
    setHeadersInput,
    staticModelsInput,
    setStaticModelsInput,
    providerSaveState,
    providerSaveMessage,
    providerCountLabel,
    handleSaveProvider,
    handleDeleteProvider,
  } = useProviderIntegrations({ onProvidersChanged });

  return (
    <section className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6">
      <div className="mx-auto grid w-full max-w-5xl gap-6 md:grid-cols-[220px_minmax(0,1fr)]">
        <aside className="space-y-0.5">
          <button
            type="button"
            className={
              "w-full rounded-lg px-3 py-1.5 text-left text-[13px] font-medium transition " +
              (section === "axon"
                ? isDark
                  ? "bg-[#1F2A3C] text-[#F1F3F4]"
                  : "bg-white text-[#1F1F1F] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                : isDark
                  ? "text-[#9AA0A6] hover:bg-[#1F2023] hover:text-[#F1F3F4]"
                  : "text-[#5F6368] hover:bg-[#E6E6E4] hover:text-[#1F1F1F]")
            }
            onClick={() => setSection("axon")}
            aria-current={section === "axon" ? "page" : undefined}
          >
            Workspaces
          </button>
          <button
            type="button"
            className={
              "w-full rounded-lg px-3 py-1.5 text-left text-[13px] font-medium transition " +
              (section === "general"
                ? isDark
                  ? "bg-[#1F2A3C] text-[#F1F3F4]"
                  : "bg-white text-[#1F1F1F] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                : isDark
                  ? "text-[#9AA0A6] hover:bg-[#1F2023] hover:text-[#F1F3F4]"
                  : "text-[#5F6368] hover:bg-[#E6E6E4] hover:text-[#1F1F1F]")
            }
            onClick={() => setSection("general")}
            aria-current={section === "general" ? "page" : undefined}
          >
            General
          </button>
          <button
            type="button"
            className={
              "w-full rounded-lg px-3 py-1.5 text-left text-[13px] font-medium transition " +
              (section === "integrations"
                ? isDark
                  ? "bg-[#1F2A3C] text-[#F1F3F4]"
                  : "bg-white text-[#1F1F1F] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                : isDark
                  ? "text-[#9AA0A6] hover:bg-[#1F2023] hover:text-[#F1F3F4]"
                  : "text-[#5F6368] hover:bg-[#E6E6E4] hover:text-[#1F1F1F]")
            }
            onClick={() => setSection("integrations")}
            aria-current={section === "integrations" ? "page" : undefined}
          >
            Integrations
          </button>
        </aside>

        <div
          className={
            "rounded-2xl border px-5 py-5 sm:px-6 " +
            (isDark ? "border-[#2A2B2F] bg-[#18181A]" : "border-[#E2E2E0] bg-white")
          }
        >
          {section === "general" ? (
            <>
              <h3 className={"text-[16px] font-medium tracking-[-0.01em] " + (isDark ? "text-[#F1F3F4]" : "text-[#1F1F1F]")}>
                Appearance
              </h3>
              <p className={"mt-1 text-[13px] " + (isDark ? "text-[#9AA0A6]" : "text-[#5F6368]")}>
                Select the color mode for your interface.
              </p>

              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                {APPEARANCE_CHOICES.map((choice) => {
                  const selected = appearanceMode === choice.id;
                  return (
                    <button
                      key={choice.id}
                      type="button"
                      className={
                        "rounded-xl border p-3 text-left transition " +
                        (selected
                          ? isDark
                            ? "border-[#8AB4F8] bg-[#1F2A3C]"
                            : "border-[#1A73E8] bg-[#E8F0FE]"
                          : isDark
                            ? "border-[#2A2B2F] bg-[#1F2023] hover:bg-[#282A2E]"
                            : "border-[#E2E2E0] bg-[#F5F5F4] hover:bg-[#EFEFED]")
                      }
                      onClick={() => onAppearanceModeSelect(choice.id)}
                      aria-pressed={selected}
                    >
                      <div
                        className={
                          "mb-3 rounded-lg border p-2 " +
                          (choice.id === "dark"
                            ? "border-[#2A2B2F] bg-[#131314]"
                            : choice.id === "light"
                              ? "border-[#E2E2E0] bg-[#F5F5F4]"
                              : isDark
                                ? "border-[#2A2B2F] bg-[#18181A]"
                                : "border-[#E2E2E0] bg-[#EFEFED]")
                        }
                      >
                        <div
                          className={
                            "h-1.5 w-12 rounded-full " +
                            (choice.id === "dark" ? "bg-[#5F6368]" : "bg-[#C4C7C5]")
                          }
                        />
                        <div
                          className={
                            "mt-2 h-5 rounded-md border " +
                            (choice.id === "dark"
                              ? "border-[#2A2B2F] bg-[#1F2023]"
                              : "border-[#E2E2E0] bg-white")
                          }
                        />
                      </div>
                      <p className={"text-[13px] font-medium " + (isDark ? "text-[#F1F3F4]" : "text-[#1F1F1F]")}>
                        {choice.label}
                      </p>
                      <p className={"mt-0.5 text-[12px] leading-5 " + (isDark ? "text-[#9AA0A6]" : "text-[#5F6368]")}>
                        {choice.note}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div
                className={
                  "mt-5 rounded-xl border px-4 py-4 " +
                  (isDark ? "border-[#2A2B2F] bg-[#1F2023]" : "border-[#E2E2E0] bg-[#F5F5F4]")
                }
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className={"text-[13px] font-medium " + (isDark ? "text-[#F1F3F4]" : "text-[#1F1F1F]")}>
                    Streaming readability pace
                  </h4>
                  <span className={"text-[12px] tabular-nums " + (isDark ? "text-[#9AA0A6]" : "text-[#5F6368]")}>
                    {Math.round(streamReadabilityPace * 100)}%
                  </span>
                </div>
                <p className={"mt-1 text-[12px] " + (isDark ? "text-[#9AA0A6]" : "text-[#5F6368]")}>
                  Lower values slow on-screen token reveal for easier reading.
                </p>
                <input
                  type="range"
                  min={45}
                  max={110}
                  step={1}
                  value={Math.round(streamReadabilityPace * 100)}
                  onChange={(event) => {
                    const next = Math.max(45, Math.min(110, Number(event.target.value) || 99));
                    onStreamReadabilityPaceChange(next / 100);
                  }}
                  className="mt-3 w-full accent-[#1A73E8] dark:accent-[#8AB4F8]"
                  aria-label="Streaming readability pace"
                />
                <div className={"mt-1 flex items-center justify-between text-[11px] " + (isDark ? "text-[#757B82]" : "text-[#8E8E8E]")}>
                  <span>Slower</span>
                  <span>Balanced</span>
                  <span>Faster</span>
                </div>
              </div>
            </>
          ) : section === "axon" ? (
            <AxonProjectsSettings isDark={isDark} onProjectsChanged={onProvidersChanged} />
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className={"text-[16px] font-medium tracking-[-0.01em] " + (isDark ? "text-[#F1F3F4]" : "text-[#1F1F1F]")}>
                    Third-party Integrations
                  </h3>
                  <p className={"mt-1 text-[13px] " + (isDark ? "text-[#9AA0A6]" : "text-[#5F6368]")}>
                    Add provider plugins without code changes.
                  </p>
                </div>
                <span
                  className={
                    "rounded-full border px-2.5 py-0.5 text-[11px] font-medium " +
                    (isDark ? "border-[#2A2B2F] text-[#9AA0A6]" : "border-[#E2E2E0] text-[#5F6368]")
                  }
                >
                  {providerCountLabel}
                </span>
              </div>

              <div className="mt-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3 text-[12px] leading-5 text-[var(--text-muted)]">
                Chat endpoint should accept JSON: `model`, `messages`, `settings`, `stream`.
                <br />
                Stream should return NDJSON or SSE chunk events based on selected stream format.
              </div>

              {providersError ? (
                <p className="mt-3 text-[13px] text-[var(--danger)]">{providersError}</p>
              ) : null}

              <div className="mt-4 space-y-2">
                {providers.length ? (
                  providers.map((provider) => (
                    <article
                      key={provider.id}
                      className="flex flex-col gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3 sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                          {provider.name}
                        </p>
                        <p className="mt-0.5 truncate text-[12px] text-[var(--text-muted)]">
                          ID: {provider.id}
                        </p>
                        <p className="mt-0.5 truncate text-[12px] text-[var(--text-muted)]">
                          {provider.baseUrl}
                          {provider.chatPath}
                        </p>
                        <p className="mt-0.5 truncate text-[12px] text-[var(--text-muted)]">
                          Models: {provider.modelsSource} · Stream: {provider.streamFormat}
                        </p>
                        {provider.modelsSource === "static" && provider.staticModels?.length ? (
                          <p className="mt-1 truncate text-[12px] text-[var(--text-muted)]">
                            Static models: {provider.staticModels.map((model) => model.id).join(", ")}
                          </p>
                        ) : null}
                      </div>

                      <button
                        type="button"
                        className="self-start rounded-lg border border-[var(--danger-border)] px-2.5 py-1 text-[12px] font-medium text-[var(--danger)] transition hover:bg-[var(--danger-bg)]"
                        onClick={() => handleDeleteProvider(provider.id, provider.name)}
                      >
                        Delete
                      </button>
                    </article>
                  ))
                ) : (
                  <p className="text-[13px] text-[var(--text-muted)]">
                    No integrations configured yet.
                  </p>
                )}
              </div>

              <form className="mt-6 grid gap-3 sm:grid-cols-2" onSubmit={handleSaveProvider}>
                <label className="space-y-1.5 sm:col-span-1">
                  <span className="text-[12px] font-medium text-[var(--text-secondary)]">Name</span>
                  <input
                    type="text"
                    value={providerName}
                    onChange={(event) => setProviderName(event.target.value)}
                    placeholder="Outlier Bridge"
                    required
                    className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-subtle)] outline-none transition focus:border-[var(--accent)]"
                  />
                </label>

                <label className="space-y-1.5 sm:col-span-1">
                  <span className="text-[12px] font-medium text-[var(--text-secondary)]">Base URL</span>
                  <input
                    type="url"
                    value={providerBaseUrl}
                    onChange={(event) => setProviderBaseUrl(event.target.value)}
                    placeholder="https://your-proxy.example.com"
                    required
                    className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-subtle)] outline-none transition focus:border-[var(--accent)]"
                  />
                </label>

                <label className="space-y-1.5 sm:col-span-1">
                  <span className="text-[12px] font-medium text-[var(--text-secondary)]">Models path</span>
                  <input
                    type="text"
                    value={modelsPath}
                    onChange={(event) => setModelsPath(event.target.value)}
                    placeholder="/models"
                    className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-subtle)] outline-none transition focus:border-[var(--accent)]"
                  />
                </label>

                <label className="space-y-1.5 sm:col-span-1">
                  <span className="text-[12px] font-medium text-[var(--text-secondary)]">Chat path</span>
                  <input
                    type="text"
                    value={chatPath}
                    onChange={(event) => setChatPath(event.target.value)}
                    placeholder="/chat/stream"
                    className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-subtle)] outline-none transition focus:border-[var(--accent)]"
                  />
                </label>

                <label className="space-y-1.5 sm:col-span-1">
                  <span className="text-[12px] font-medium text-[var(--text-secondary)]">Models source</span>
                  <select
                    value={modelsSource}
                    onChange={(event) => setModelsSource(event.target.value as ProviderModelsSource)}
                    className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-[13px] text-[var(--text-primary)] outline-none transition focus:border-[var(--accent)]"
                  >
                    <option value="remote">Remote endpoint</option>
                    <option value="static">Static list</option>
                  </select>
                </label>

                <label className="space-y-1.5 sm:col-span-1">
                  <span className="text-[12px] font-medium text-[var(--text-secondary)]">Stream format</span>
                  <select
                    value={streamFormat}
                    onChange={(event) => setStreamFormat(event.target.value as ProviderStreamFormat)}
                    className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-[13px] text-[var(--text-primary)] outline-none transition focus:border-[var(--accent)]"
                  >
                    {STREAM_FORMAT_OPTIONS.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {STREAM_FORMAT_OPTIONS.find((option) => option.id === streamFormat)?.note}
                  </p>
                </label>

                <label className="space-y-1.5 sm:col-span-2">
                  <span className="text-[12px] font-medium text-[var(--text-secondary)]">Headers JSON</span>
                  <textarea
                    rows={5}
                    value={headersInput}
                    onChange={(event) => setHeadersInput(event.target.value)}
                    placeholder={stringifyHeaders()}
                    className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-subtle)] outline-none transition focus:border-[var(--accent)]"
                  />
                </label>

                {modelsSource === "static" ? (
                  <label className="space-y-1.5 sm:col-span-2">
                    <span className="text-[12px] font-medium text-[var(--text-secondary)]">Static models</span>
                    <textarea
                      rows={4}
                      value={staticModelsInput}
                      onChange={(event) => setStaticModelsInput(event.target.value)}
                      placeholder={"gpt-4.1\nclaude-opus-4-6 | Premium tier"}
                      className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-subtle)] outline-none transition focus:border-[var(--accent)]"
                    />
                    <p className="text-[11px] text-[var(--text-muted)]">
                      One model per line. Use `id | meta` for optional labels.
                    </p>
                  </label>
                ) : null}

                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={providerSaveState === "saving"}
                    className="rounded-lg bg-[var(--text-primary)] px-4 py-2 text-[13px] font-medium text-[var(--bg-canvas)] transition hover:opacity-90 disabled:opacity-50"
                  >
                    {providerSaveState === "saving" ? "Saving..." : "Save integration"}
                  </button>
                  {providerSaveMessage ? (
                    <p
                      className={
                        "mt-2 text-[12px] " +
                        (providerSaveState === "error" ? "text-[var(--danger)]" : "text-[var(--status-working)]")
                      }
                    >
                      {providerSaveMessage}
                    </p>
                  ) : null}
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

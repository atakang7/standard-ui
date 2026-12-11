"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { PlusIcon, TrashIcon } from "./ui-icons";

export type ConnectorType = "builtin" | "http" | "cli" | "mcp";
export type ConnectorStatus = "connected" | "degraded" | "disconnected";
export type PolicyAction = "allow" | "confirm" | "deny";

export type ConnectorPolicy = {
  action: PolicyAction;
  rule: string;
};

export type Connector = {
  id: string;
  name: string;
  type: ConnectorType;
  status: ConnectorStatus;
  description: string;
  scopes: string[];
  policies: ConnectorPolicy[];
  config?: { endpoint?: string; command?: string };
  discovered?: Array<{ label: string; value: string }>;
  builtin?: boolean;
  updatedAt: string;
};

type ConnectorPreset = {
  label: string;
  name: string;
  type: Exclude<ConnectorType, "builtin">;
  description: string;
  scopes: string[];
  policies: ConnectorPolicy[];
  placeholderEndpoint?: string;
  placeholderCommand?: string;
};

const PRESETS: ConnectorPreset[] = [
  {
    label: "HTTP / Webhook",
    name: "Custom API",
    type: "http",
    description: "Callable HTTP tool endpoint.",
    scopes: ["api:read", "api:write"],
    policies: [
      { action: "allow", rule: "Read-only queries" },
      { action: "confirm", rule: "Mutating or external actions" },
    ],
    placeholderEndpoint: "https://api.example.com/oai-tool",
  },
  {
    label: "MCP Server",
    name: "MCP Server",
    type: "mcp",
    description: "Model Context Protocol tool server.",
    scopes: ["mcp:tools"],
    policies: [
      { action: "allow", rule: "Invoke read tools" },
      { action: "confirm", rule: "Invoke write or external tools" },
    ],
    placeholderEndpoint: "http://localhost:3100/mcp",
  },
  {
    label: "Email",
    name: "Email",
    type: "http",
    description: "Inbox search, drafts, and outbound email.",
    scopes: ["mail:read", "mail:draft", "mail:send"],
    policies: [
      { action: "allow", rule: "Read inbox and create drafts" },
      { action: "confirm", rule: "Send outbound emails" },
      { action: "deny", rule: "Permanently delete emails" },
    ],
    placeholderEndpoint: "http://localhost:3200/email",
  },
  {
    label: "Social",
    name: "Socials",
    type: "http",
    description: "Social profiles, posts, and messages.",
    scopes: ["social:read", "social:post"],
    policies: [
      { action: "allow", rule: "Read feed, mentions, and analytics" },
      { action: "confirm", rule: "Publish public posts or replies" },
    ],
    placeholderEndpoint: "http://localhost:3200/socials",
  },
  {
    label: "Website / Deploy",
    name: "Website",
    type: "http",
    description: "Site content, previews, and production deploys.",
    scopes: ["site:preview", "site:deploy"],
    policies: [
      { action: "allow", rule: "Build previews and inspect status" },
      { action: "confirm", rule: "Deploy to production" },
    ],
    placeholderEndpoint: "https://api.vercel.com/v1/integrations/deploy/...",
  },
  {
    label: "CLI Tool",
    name: "CLI Tool",
    type: "cli",
    description: "Local CLI tool available to agents.",
    scopes: ["cli:exec"],
    policies: [
      { action: "allow", rule: "Run read-only status/query commands" },
      { action: "confirm", rule: "Run mutating commands" },
    ],
    placeholderCommand: "gh",
  },
];

function statusDot(status: ConnectorStatus) {
  if (status === "connected") return "bg-[var(--status-working)]";
  if (status === "degraded") return "bg-[var(--status-done)]";
  return "bg-[var(--status-idle)]";
}

function policyBadge(action: PolicyAction) {
  if (action === "allow") return "text-[var(--status-working)]";
  if (action === "confirm") return "text-[var(--status-done)]";
  return "text-[var(--danger)]";
}

function formatPoliciesText(policies: ConnectorPolicy[]) {
  return policies.map((p) => `${p.action}: ${p.rule}`).join("\n");
}

function parsePoliciesText(raw: string): ConnectorPolicy[] {
  return raw
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const match = /^(allow|confirm|deny)\s*:\s*(.+)$/i.exec(line);
      if (match) {
        return {
          action: match[1].toLowerCase() as PolicyAction,
          rule: match[2].trim(),
        };
      }
      return { action: "confirm" as const, rule: line };
    });
}

export function ConnectorsPanel({
  onCountChange,
}: {
  onCountChange?: (connected: number, total: number) => void;
}) {
  const [connectors, setConnectors] = useState<Connector[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);

  const [name, setName] = useState("");
  const [type, setType] = useState<Exclude<ConnectorType, "builtin">>("http");
  const [status, setStatus] = useState<ConnectorStatus>("connected");
  const [description, setDescription] = useState("");
  const [endpoint, setEndpoint] = useState("");
  const [command, setCommand] = useState("");
  const [scopesText, setScopesText] = useState("");
  const [policiesText, setPoliciesText] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const syncList = useCallback(
    (list: Connector[]) => {
      setConnectors(list);
      onCountChange?.(list.filter((c) => c.status === "connected").length, list.length);
    },
    [onCountChange]
  );

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/orchestrator/connectors", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { connectors?: Connector[] };
      syncList(Array.isArray(data.connectors) ? data.connectors : []);
    } finally {
      setLoading(false);
    }
  }, [syncList]);

  useEffect(() => {
    void load();
  }, [load]);

  function applyPreset(preset: ConnectorPreset) {
    setEditingId(undefined);
    setName(preset.name);
    setType(preset.type);
    setStatus("disconnected");
    setDescription(preset.description);
    setEndpoint(preset.placeholderEndpoint || "");
    setCommand(preset.placeholderCommand || "");
    setScopesText(preset.scopes.join(", "));
    setPoliciesText(formatPoliciesText(preset.policies));
    setError("");
    setShowForm(true);
  }

  function openNew() {
    applyPreset(PRESETS[0]);
    setName("");
    setEndpoint("");
  }

  function openEdit(c: Connector) {
    setEditingId(c.id);
    setName(c.name);
    setType(c.type === "builtin" ? "http" : c.type);
    setStatus(c.status);
    setDescription(c.description);
    setEndpoint(c.config?.endpoint || "");
    setCommand(c.config?.command || "");
    setScopesText(c.scopes.join(", "));
    setPoliciesText(formatPoliciesText(c.policies));
    setError("");
    setShowForm(true);
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/orchestrator/connectors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingId,
          name: name.trim(),
          type,
          status,
          description: description.trim(),
          scopes: scopesText
            .split(/[,\n]+/)
            .map((s) => s.trim())
            .filter(Boolean),
          policies: parsePoliciesText(policiesText),
          config:
            type === "cli"
              ? { command: command.trim() || undefined }
              : { endpoint: endpoint.trim() || undefined },
        }),
      });
      const data = (await res.json()) as { connectors?: Connector[]; error?: string };
      if (!res.ok) throw new Error(data.error || "Unable to save connector.");
      if (Array.isArray(data.connectors)) syncList(data.connectors);
      setShowForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save connector.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      const res = await fetch(`/api/orchestrator/connectors?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) return;
      const data = (await res.json()) as { connectors?: Connector[] };
      if (Array.isArray(data.connectors)) syncList(data.connectors);
    } catch {
      // ignore
    }
  }

  const inputClass =
    "w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-subtle)] outline-none focus:border-[var(--accent)]";

  return (
    <aside
      className="flex w-[330px] shrink-0 flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-rail)]"
      aria-label="Connectors and policies"
    >
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-[var(--border-hairline)] px-3">
        <span className="text-[12px] font-medium text-[var(--text-primary)]">Connectors &amp; Policies</span>
        <button
          type="button"
          onClick={() => (showForm ? setShowForm(false) : openNew())}
          className="inline-flex h-6 items-center gap-1 rounded-md px-2 text-[11px] font-medium text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          aria-label="Add connector"
        >
          <PlusIcon className="h-3 w-3" />
          <span>Add</span>
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3">
        {showForm ? (
          <form
            onSubmit={handleSave}
            className="space-y-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-medium text-[var(--text-primary)]">
                {editingId ? "Edit connector" : "New connector"}
              </span>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                Cancel
              </button>
            </div>

            {!editingId ? (
              <div className="flex flex-wrap gap-1">
                {PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            ) : null}

            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Connector name (e.g. GitHub, Gmail, Vercel)"
              required
              className={inputClass}
            />

            <div className="grid grid-cols-2 gap-2">
              <select
                value={type}
                onChange={(e) => setType(e.target.value as Exclude<ConnectorType, "builtin">)}
                className={inputClass}
                aria-label="Connector type"
              >
                <option value="http">HTTP / Webhook</option>
                <option value="mcp">MCP Server</option>
                <option value="cli">CLI Tool</option>
              </select>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ConnectorStatus)}
                className={inputClass}
                aria-label="Connector status"
              >
                <option value="connected">Connected</option>
                <option value="degraded">Degraded</option>
                <option value="disconnected">Disconnected</option>
              </select>
            </div>

            {type === "cli" ? (
              <input
                value={command}
                onChange={(e) => setCommand(e.target.value)}
                placeholder="CLI command (e.g. gh, vercel, aws)"
                className={inputClass + " font-mono"}
              />
            ) : (
              <input
                value={endpoint}
                onChange={(e) => setEndpoint(e.target.value)}
                placeholder="Endpoint URL (e.g. http://localhost:3100/mcp)"
                className={inputClass + " font-mono"}
              />
            )}

            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short description"
              className={inputClass}
            />

            <input
              value={scopesText}
              onChange={(e) => setScopesText(e.target.value)}
              placeholder="Scopes (e.g. mail:read, mail:send)"
              className={inputClass + " font-mono"}
            />

            <textarea
              rows={3}
              value={policiesText}
              onChange={(e) => setPoliciesText(e.target.value)}
              placeholder={"allow: Read inbox\nconfirm: Send outbound emails\ndeny: Delete messages"}
              className={inputClass + " font-mono"}
            />

            {error ? <p className="text-[11px] text-[var(--danger)]">{error}</p> : null}

            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-lg bg-[var(--text-primary)] py-1.5 text-[12px] font-medium text-[var(--bg-canvas)] transition hover:opacity-90 disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save connector"}
            </button>
          </form>
        ) : null}

        {loading ? (
          <p className="px-1 text-[12px] text-[var(--text-muted)]">Loading connectors…</p>
        ) : (
          connectors.map((c) => (
            <details
              key={c.id}
              open={c.id === "workspaces"}
              className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)]"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5 transition hover:bg-[var(--bg-hover)]">
                <div className="flex min-w-0 items-center gap-2">
                  <span className={`h-2 w-2 shrink-0 rounded-full ${statusDot(c.status)}`} />
                  <span className="truncate text-[13px] font-medium text-[var(--text-primary)]">{c.name}</span>
                  <span className="rounded bg-[var(--bg-hover)] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[var(--text-muted)]">
                    {c.type}
                  </span>
                </div>
                <span className="shrink-0 text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]">
                  {c.status}
                </span>
              </summary>

              <div className="space-y-2.5 border-t border-[var(--border-hairline)] px-3 py-3 text-[12px]">
                {c.description ? <p className="leading-5 text-[var(--text-muted)]">{c.description}</p> : null}

                {c.scopes.length > 0 ? (
                  <div>
                    <p className="mb-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                      Scopes
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {c.scopes.map((scope) => (
                        <span
                          key={scope}
                          className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]"
                        >
                          {scope}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}

                {c.policies.length > 0 ? (
                  <div>
                    <p className="mb-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                      Policies
                    </p>
                    <ul className="space-y-1.5">
                      {c.policies.map((p, idx) => (
                        <li key={idx} className="flex items-start gap-2 leading-5">
                          <span className={`shrink-0 font-mono text-[11px] font-semibold uppercase ${policyBadge(p.action)}`}>
                            {p.action}
                          </span>
                          <span className="text-[var(--text-secondary)]">{p.rule}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {c.discovered && c.discovered.length > 0 ? (
                  <div>
                    <p className="mb-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                      Indexed ({c.discovered.length})
                    </p>
                    <div className="max-h-28 space-y-1 overflow-y-auto font-mono text-[11px] text-[var(--text-secondary)]">
                      {c.discovered.map((d, idx) => (
                        <div key={idx} className="truncate" title={d.value}>
                          {d.label}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                {!c.builtin ? (
                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={() => openEdit(c)}
                      className="text-[11px] font-medium text-[var(--accent)] hover:underline"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(c.id)}
                      className="inline-flex h-5 w-5 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--danger)]"
                      aria-label={`Delete ${c.name}`}
                      title={`Delete ${c.name}`}
                    >
                      <TrashIcon className="h-3 w-3" />
                    </button>
                  </div>
                ) : null}
              </div>
            </details>
          ))
        )}

        {!loading && connectors.length === 1 && !showForm ? (
          <div className="rounded-xl border border-dashed border-[var(--border-hairline)] p-3 text-center">
            <p className="text-[11px] text-[var(--text-muted)]">
              Add connectors (HTTP, MCP, CLI) with scopes &amp; policies to expand Orchestrator reach.
            </p>
            <button
              type="button"
              onClick={openNew}
              className="mt-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
            >
              + Add connector
            </button>
          </div>
        ) : null}
      </div>
    </aside>
  );
}

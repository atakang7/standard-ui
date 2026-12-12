"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../lib/api";
import { orchestratorTurn } from "../lib/turns";
import type { OrchestratorMessage, Turn } from "../lib/types";
import { Composer } from "./composer";
import { NetworkIcon } from "./icons";
import { ModelPicker } from "./model-picker";
import { Transcript } from "./transcript";

const MODEL_KEY = "oai_orchestrator_model";

type StreamEvent =
  | { type: "session"; id: string; title: string }
  | { type: "status"; text: string }
  | { type: "note"; text: string }
  | { type: "tool_call"; id: string; name: string; args: unknown }
  | { type: "tool_result"; id: string; ok: boolean; data?: unknown; error?: string }
  | { type: "reply"; text: string }
  | { type: "error"; message: string }
  | { type: "done" };

/** Orchestrator chat: an OpenRouter model that drives Axon agents across projects through tools. */
export function OrchestratorView({ sessionId, onSession }: { sessionId?: string; onSession: (id: string) => void }) {
  const [messages, setMessages] = useState<OrchestratorMessage[]>([]);
  const [live, setLive] = useState<OrchestratorMessage | null>(null);
  const [status, setStatus] = useState("");
  const [model, setModel] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const ownSession = useRef<string | undefined>(undefined);

  useEffect(() => setModel(localStorage.getItem(MODEL_KEY) || "anthropic/claude-sonnet-4.5"), []);

  useEffect(() => {
    if (sessionId && sessionId === ownSession.current) return;
    ownSession.current = sessionId;
    setLive(null);
    if (!sessionId) {
      setMessages([]);
      return;
    }
    api<{ session: { messages: OrchestratorMessage[] } }>(`/standard-ui/api/orchestrator/sessions?id=${encodeURIComponent(sessionId)}`)
      .then((body) => setMessages(body.session.messages))
      .catch(() => setMessages([]));
  }, [sessionId]);

  const stop = useCallback(() => abortRef.current?.abort(), []);

  async function send(prompt: string) {
    const user: OrchestratorMessage = { id: `u-${Date.now()}`, role: "user", content: prompt };
    const draft: OrchestratorMessage = { id: `a-${Date.now()}`, role: "assistant", content: "", notes: [], tools: [] };
    setMessages((current) => [...current, user]);
    setLive(draft);
    setStatus("Planning");
    const controller = new AbortController();
    abortRef.current = controller;

    const update = (change: (message: OrchestratorMessage) => OrchestratorMessage) => {
      Object.assign(draft, change({ ...draft }));
      setLive({ ...draft });
    };

    try {
      const response = await fetch("/standard-ui/api/orchestrator", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model, sessionId: ownSession.current, prompt }),
        signal: controller.signal,
      });
      if (!response.ok || !response.body) throw new Error((await response.json().catch(() => ({}))).error || `Request failed (${response.status})`);
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const event = JSON.parse(line) as StreamEvent;
          if (event.type === "session") {
            ownSession.current = event.id;
            onSession(event.id);
          } else if (event.type === "status") setStatus(event.text);
          else if (event.type === "note") update((m) => ({ ...m, notes: [...(m.notes ?? []), event.text] }));
          else if (event.type === "tool_call") {
            setStatus(`Running ${event.name}`);
            update((m) => ({ ...m, tools: [...(m.tools ?? []), { id: event.id, name: event.name, args: event.args, status: "running" }] }));
          } else if (event.type === "tool_result") {
            update((m) => ({
              ...m,
              tools: (m.tools ?? []).map((tool) =>
                tool.id === event.id ? { ...tool, status: event.ok ? "ok" : "error", data: event.data, error: event.error } : tool,
              ),
            }));
          } else if (event.type === "reply") update((m) => ({ ...m, content: event.text }));
          else if (event.type === "error") update((m) => ({ ...m, error: event.message }));
        }
      }
    } catch (caught) {
      const aborted = controller.signal.aborted;
      update((m) => ({ ...m, error: aborted ? "Interrupted" : caught instanceof Error ? caught.message : String(caught) }));
    } finally {
      abortRef.current = null;
      setMessages((current) => [...current, { ...draft }]);
      setLive(null);
      setStatus("");
    }
  }

  const busy = Boolean(live);
  const turns: Turn[] = useMemo(
    () => [...messages.map((m) => orchestratorTurn(m)), ...(live ? [orchestratorTurn(live, true)] : [])],
    [messages, live],
  );

  const composer = (
    <Composer
      busy={busy}
      placeholder={turns.length ? "Reply to the orchestrator…" : "Delegate work across your projects…"}
      onSend={send}
      onStop={stop}
      left={
        <span className="inline-flex h-8 items-center gap-1.5 px-2.5 text-[13px] text-[var(--muted)]">
          <NetworkIcon size={14} />
          Orchestrator
        </span>
      }
      right={
        <ModelPicker
          value={model}
          disabled={busy}
          onChange={(id) => {
            setModel(id);
            localStorage.setItem(MODEL_KEY, id);
          }}
        />
      }
    />
  );

  if (!turns.length) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-8 pb-24">
        <div className="text-center">
          <h1 className="flex items-center justify-center gap-3 font-[family-name:var(--font-display)] text-[32px]">
            <span className="text-[var(--accent)]">✻</span>
            Orchestrator
          </h1>
          <p className="mt-2 text-[14px] text-[var(--muted)]">Plans the work and runs Axon agents in your projects.</p>
        </div>
        <div className="w-full">{composer}</div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Transcript turns={turns} busy={busy} status={status} />
      <div className="pb-5">{composer}</div>
    </div>
  );
}

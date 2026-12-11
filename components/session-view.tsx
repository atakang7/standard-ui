"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, post } from "../lib/api";
import { axonTurns } from "../lib/turns";
import type { Project, WorkspaceSnapshot } from "../lib/types";
import { Composer } from "./composer";
import { FolderIcon } from "./icons";
import { ModelPicker } from "./model-picker";
import { Transcript } from "./transcript";

const BUSY_POLL_MS = 400;
const IDLE_POLL_MS = 3000;

function workspaceUrl(projectId: string) {
  return `/api/axon/workspace?projectId=${encodeURIComponent(projectId)}&agentId=main`;
}

function formatTokens(value = 0) {
  return value >= 1000 ? `${(value / 1000).toFixed(1)}k` : String(value);
}

/** Live Axon session for one project folder. Pushes commands, polls snapshots by revision. */
export function SessionView({ project, onSnapshot }: { project: Project; onSnapshot: (projectId: string, snapshot: WorkspaceSnapshot) => void }) {
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot | null>(null);
  const [error, setError] = useState("");
  const [pendingPrompt, setPendingPrompt] = useState("");
  const revision = useRef(-1);

  const apply = useCallback(
    (next: WorkspaceSnapshot) => {
      if (next.revision === revision.current) return;
      revision.current = next.revision;
      setSnapshot(next);
      onSnapshot(project.id, next);
    },
    [project.id, onSnapshot],
  );

  const command = useCallback(
    async (message: Record<string, unknown>) => {
      setError("");
      try {
        apply(await post<WorkspaceSnapshot>("/api/axon/workspace", { projectId: project.id, agentId: "main", message }));
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : String(caught));
      }
    },
    [apply, project.id],
  );

  useEffect(() => {
    revision.current = -1;
    setSnapshot(null);
    setError("");
  }, [project.id]);

  const busy = Boolean(snapshot?.state.busy);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        apply(await api<WorkspaceSnapshot>(workspaceUrl(project.id)));
      } catch (caught) {
        if (!stopped) setError(caught instanceof Error ? caught.message : String(caught));
      }
      if (!stopped) timer = setTimeout(tick, busy || pendingPrompt ? BUSY_POLL_MS : IDLE_POLL_MS);
    };
    void tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [apply, project.id, busy, pendingPrompt]);

  const turns = useMemo(() => {
    const list = axonTurns(snapshot?.state.messages ?? []);
    const last = list.filter((turn) => turn.role === "user").pop();
    if (pendingPrompt && last?.text !== pendingPrompt) {
      list.push({ id: "pending", role: "user", text: pendingPrompt, blocks: [], running: false });
    }
    return list;
  }, [snapshot, pendingPrompt]);

  useEffect(() => {
    if (busy) setPendingPrompt("");
  }, [busy]);

  const meta = snapshot?.state.meta;
  const usage = meta?.usage;
  const empty = !turns.length;

  async function send(text: string) {
    setPendingPrompt(text);
    await command({ type: "ask", prompt: text });
  }

  const composer = (
    <Composer
      busy={busy}
      disabled={!snapshot}
      placeholder={empty ? "What should we build?" : "Reply to Axon…"}
      onSend={send}
      onStop={() => void command({ type: "cancel" })}
      left={
        <span className="inline-flex h-8 min-w-0 items-center gap-1.5 rounded-lg px-2.5 text-[13px] text-[var(--muted)]" title={project.path}>
          <FolderIcon size={14} />
          <span className="truncate">{project.name}</span>
        </span>
      }
      right={
        <ModelPicker
          value={meta?.model ?? ""}
          disabled={busy}
          onChange={(model) => void command({ type: "selectModel", provider: "openrouter", model })}
        />
      }
    />
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {empty ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-8 pb-24">
          <h1 className="flex items-center gap-3 font-[family-name:var(--font-display)] text-[32px] text-[var(--fg)]">
            <span className="text-[var(--accent)]">✻</span>
            {project.name}
          </h1>
          <div className="w-full">{composer}</div>
          {error ? <p className="text-[13px] text-[var(--err)]">{error}</p> : null}
        </div>
      ) : (
        <>
          <Transcript turns={turns} busy={busy || Boolean(pendingPrompt)} status={meta?.status} />
          <div className="pb-3">
            {error || meta?.error ? (
              <p className="mx-auto mb-2 max-w-3xl px-7 text-[13px] text-[var(--err)]">{error || meta?.error}</p>
            ) : null}
            {composer}
            <div className="mx-auto mt-2 flex max-w-3xl justify-between px-8 text-[11.5px] text-[var(--subtle)]">
              <span className="truncate font-[family-name:var(--font-code)]">{project.path}</span>
              {usage ? (
                <span className="shrink-0 tabular-nums">
                  {formatTokens(usage.prompt)} in · {formatTokens(usage.completion)} out · ${(usage.cost ?? 0).toFixed(4)}
                </span>
              ) : null}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

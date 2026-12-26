"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../lib/api";
import { streamLines } from "../lib/ndjson";
import { chatTurn } from "../lib/turns";
import type { ChatMessage, Turn } from "../lib/types";
import { Composer } from "./composer";
import { ModelPicker } from "./model-picker";
import { Transcript } from "./transcript";

const MODEL_KEY = "oai_chat_model";
const DEFAULT_MODEL = "anthropic/claude-sonnet-5.5";

/** An answer that takes longer than this is not coming. */
const ANSWER_MS = 10 * 60_000;

type StreamEvent =
  | { type: "session"; id: string }
  | { type: "thinking"; text: string }
  | { type: "text"; text: string }
  | { type: "error"; message: string };

/** A plain chat with any OpenRouter model, stored in Local (default) or ClickHouse. */
export function ChatView({
  sessionId,
  backend = "local",
  onSession,
}: {
  sessionId?: string;
  backend?: "local" | "clickhouse";
  onSession: (id: string) => void;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [live, setLive] = useState<ChatMessage | null>(null);
  const [model, setModel] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const session = useRef<string | undefined>(undefined);
  const [loading, setLoading] = useState(Boolean(sessionId));
  const [waiting, setWaiting] = useState(false);

  useEffect(() => setModel(localStorage.getItem(MODEL_KEY) || DEFAULT_MODEL), []);

  useEffect(() => {
    if (!sessionId || sessionId === session.current) return;
    session.current = sessionId;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let left = false;
    const load = () =>
      api<{ session: { messages: ChatMessage[] } }>(`/standard-ui/api/chat/sessions?id=${encodeURIComponent(sessionId)}&backend=${backend}`)
        .then(({ session: { messages: stored } }) => {
          if (left) return;
          setMessages(stored);
          // Opened again while the model still writes: the answer is stored when it ends.
          const last = stored[stored.length - 1];
          const unanswered = last?.role === "user" && Date.now() - Date.parse(last.createdAt || "") < ANSWER_MS;
          setWaiting(unanswered);
          if (unanswered) timer = setTimeout(load, 1500);
        })
        .catch(() => {
          session.current = undefined; // deleted: the next message starts a new chat
        })
        .finally(() => {
          if (!left) setLoading(false);
        });
    void load();
    return () => {
      left = true;
      clearTimeout(timer);
      session.current = undefined;
    };
  }, [sessionId, backend]);

  const stop = useCallback(() => abortRef.current?.abort(), []);

  async function send(prompt: string) {
    let draft: ChatMessage = { id: `a-${Date.now()}`, role: "assistant", content: "" };
    const update = (change: Partial<ChatMessage>) => {
      draft = { ...draft, ...change };
      setLive(draft);
    };
    setMessages((current) => [...current, { id: `u-${Date.now()}`, role: "user", content: prompt }]);
    setLive(draft);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      await streamLines<StreamEvent>("/standard-ui/api/chat", { model, sessionId: session.current, prompt, backend }, controller.signal, (event) => {
        if (event.type === "session") {
          session.current = event.id;
          onSession(event.id);
        } else if (event.type === "thinking") update({ thinking: (draft.thinking ?? "") + event.text });
        else if (event.type === "text") update({ content: draft.content + event.text });
        else update({ error: event.message });
      });
    } catch (caught) {
      update({ error: controller.signal.aborted ? "Interrupted" : caught instanceof Error ? caught.message : String(caught) });
    } finally {
      abortRef.current = null;
      setMessages((current) => [...current, draft]);
      setLive(null);
    }
  }

  const busy = Boolean(live) || waiting;
  const turns: Turn[] = useMemo(() => [...messages.map((item) => chatTurn(item)), ...(live ? [chatTurn(live, true)] : [])], [messages, live]);

  const composer = (
    <Composer
      busy={busy}
      placeholder={turns.length ? "Reply…" : "Ask anything…"}
      onSend={send}
      onStop={stop}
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
    return <div className="flex flex-1 flex-col justify-center pb-24">{loading ? null : composer}</div>;
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Transcript turns={turns} busy={busy} status={live?.content ? "Writing" : "Thinking"} />
      <div className="pb-5">{composer}</div>
    </div>
  );
}

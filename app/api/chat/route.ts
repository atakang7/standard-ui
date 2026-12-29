import type { ChatMessage, OpenRouterSettings } from "../../../lib/types";
import { getChatStore } from "../_lib/chat-sessions";
import { streamChat, type ChatTurn } from "../_lib/openrouter";
import { titleFrom } from "../_lib/session-store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** One turn of a plain chat: the model's answer, streamed as NDJSON and stored when it ends. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    model?: string;
    sessionId?: string;
    prompt?: string;
    backend?: string;
    retry?: boolean;
    systemPrompt?: string;
    settings?: OpenRouterSettings;
  };
  const model = String(body.model || "").trim();
  const prompt = String(body.prompt || "").trim();
  const systemPrompt = String(body.systemPrompt || "").trim();
  const settings = body.settings && typeof body.settings === "object" ? body.settings : undefined;
  if (!model || !prompt) return Response.json({ error: "Model and prompt are required." }, { status: 400 });
  const store = getChatStore(body.backend);

  const message = (role: ChatMessage["role"], rest: Partial<ChatMessage>): ChatMessage => ({
    id: `${role[0]}-${Date.now().toString(36)}`,
    role,
    content: "",
    ...rest,
    createdAt: new Date().toISOString(),
  });

  const known = (body.sessionId && (await store.get(body.sessionId))) || (await store.create(titleFrom(prompt)));
  // Trying again takes the place of the attempt that failed.
  let earlier = known.messages;
  if (body.retry) {
    const answered = earlier.at(-1)?.role === "assistant" ? earlier.at(-1) : undefined;
    const asked = earlier.at(answered ? -2 : -1);
    if (asked?.role === "user" && asked.content === prompt && (!answered || answered.error)) earlier = earlier.slice(0, answered ? -2 : -1);
  }
  const session = await store.save({ ...known, messages: [...earlier, message("user", { content: prompt })] });
  const turns: ChatTurn[] = [
    ...(systemPrompt ? [{ role: "system" as const, content: systemPrompt }] : []),
    ...session.messages.filter((item) => item.content.trim()).map(({ role, content }) => ({ role, content })),
  ];

  const stopped = new AbortController();
  request.signal.addEventListener("abort", () => stopped.abort());
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (payload: Record<string, unknown>) => {
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));
        } catch {
          // client went away
        }
      };
      let content = "";
      let thinking = "";
      let error = "";
      let meta: ChatMessage["meta"];
      emit({ type: "session", id: session.id });
      try {
        for await (const part of streamChat({ model, messages: turns, settings, signal: stopped.signal })) {
          if (part.thinking) emit({ type: "thinking", text: part.thinking });
          if (part.text) emit({ type: "text", text: part.text });
          if (part.meta) {
            meta = part.meta;
            emit({ type: "meta", meta: part.meta });
          }
          thinking += part.thinking;
          content += part.text;
        }
        if (!content.trim()) error = "The model sent an empty answer.";
      } catch (caught) {
        error = stopped.signal.aborted ? "Interrupted" : caught instanceof Error ? caught.message : "The model did not answer.";
      }
      if (error) emit({ type: "error", message: error });
      // Deleted while the model was writing: leave it deleted.
      const latest = await store.get(session.id).catch(() => null);
      if (latest) {
        const answer = message("assistant", { content, thinking: thinking || undefined, error: error || undefined, meta });
        await store.save({ ...latest, messages: [...latest.messages, answer] }).catch(() => undefined);
      }
      try {
        controller.close();
      } catch {
        // already closed by the client
      }
    },
    cancel() {
      stopped.abort();
    },
  });

  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
}

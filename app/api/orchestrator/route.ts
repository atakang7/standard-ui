import { complete, type ChatTurn } from "../_lib/openrouter";
import {
  createOrchestratorSession,
  deriveSessionTitle,
  getOrchestratorSession,
  saveOrchestratorSession,
  type OrchestratorSessionMessage,
  type OrchestratorToolStep,
} from "../_lib/orchestrator-sessions";
import {
  buildOrchestratorSystemPrompt,
  executeOrchestratorTool,
  extractToolCalls,
  stripToolCalls,
} from "../_lib/orchestrator-tools";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_STEPS = 12;

/** Runs one orchestrator turn: model ⇄ tools until the model answers without tool calls. Streams NDJSON. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { model?: string; sessionId?: string; prompt?: string };
  const model = String(body.model || "").trim();
  const prompt = String(body.prompt || "").trim();
  if (!model || !prompt) return Response.json({ error: "Model and prompt are required." }, { status: 400 });

  let session =
    (body.sessionId && (await getOrchestratorSession(body.sessionId))) ||
    (await createOrchestratorSession(deriveSessionTitle(prompt)));
  const userRecord: OrchestratorSessionMessage = {
    id: `u-${Date.now().toString(36)}`,
    role: "user",
    content: prompt,
    createdAt: new Date().toISOString(),
  };
  session = await saveOrchestratorSession({ ...session, messages: [...session.messages, userRecord] });

  const history: ChatTurn[] = session.messages
    .filter((m) => m.content.trim())
    .map((m) => ({ role: m.role, content: m.content }));
  const encoder = new TextEncoder();
  const signal = request.signal;
  const started = session;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (payload: Record<string, unknown>) => {
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));
        } catch {
          // client went away
        }
      };
      const notes: string[] = [];
      const tools: OrchestratorToolStep[] = [];
      let reply = "";
      let error = "";
      emit({ type: "session", id: started.id, title: started.title });

      try {
        const system = await buildOrchestratorSystemPrompt();
        const turns: ChatTurn[] = [{ role: "system", content: system }, ...history];
        for (let step = 1; step <= MAX_STEPS && !signal.aborted; step += 1) {
          emit({ type: "status", text: step === 1 ? "Planning" : `Step ${step}` });
          const text = await complete({ model, messages: turns, signal });
          const calls = extractToolCalls(text);
          const prose = stripToolCalls(text);
          if (!calls.length) {
            reply = prose || text.trim();
            emit({ type: "reply", text: reply });
            break;
          }
          if (prose) {
            notes.push(prose);
            emit({ type: "note", text: prose });
          }
          const results = await Promise.all(
            calls.map(async (call, index) => {
              const id = `tc-${step}-${index}-${Date.now().toString(36)}`;
              const entry: OrchestratorToolStep = { id, name: call.name, args: call.args, status: "running" };
              tools.push(entry);
              emit({ type: "tool_call", id, name: call.name, args: call.args });
              const result = await executeOrchestratorTool(call, signal);
              Object.assign(entry, { status: result.ok ? "ok" : "error", data: result.data, error: result.error });
              emit({ type: "tool_result", id, ok: result.ok, data: result.data, error: result.error });
              return `<tool_result name="${call.name}">${JSON.stringify(result)}</tool_result>`;
            }),
          );
          turns.push({ role: "assistant", content: text }, { role: "user", content: results.join("\n") });
          if (step === MAX_STEPS) {
            reply = "Stopped after the maximum number of orchestration steps.";
            emit({ type: "reply", text: reply });
          }
        }
      } catch (caught) {
        error = caught instanceof Error ? caught.message : "Orchestrator failed.";
        emit({ type: "error", message: error });
      } finally {
        const latest = (await getOrchestratorSession(started.id)) ?? started;
        await saveOrchestratorSession({
          ...latest,
          messages: [
            ...latest.messages,
            {
              id: `a-${Date.now().toString(36)}`,
              role: "assistant",
              content: reply,
              notes: notes.length ? notes : undefined,
              tools: tools.length ? tools : undefined,
              error: error || undefined,
              createdAt: new Date().toISOString(),
            },
          ],
        }).catch(() => undefined);
        emit({ type: "done" });
        controller.close();
      }
    },
  });

  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}

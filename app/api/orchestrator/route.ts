import { NextResponse } from "next/server";
import { parseBackendError, streamChatFromBackend } from "../_lib/backends";
import {
  acquireBridgeLock,
  askChatGptViaChrome,
  closeChatGptTab,
  closeOtherOrchestratorTabs,
  releaseBridgeLock,
  validateChatGptSessionTab,
} from "../_lib/chatgpt-bridge";
import {
  createOrchestratorSession,
  deriveSessionTitle,
  getOrchestratorSession,
  saveOrchestratorSession,
  type OrchestratorSession,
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

type HistoryMessage = { role: "user" | "assistant"; content: string };

type OrchestratorRequest = {
  backend?: string;
  model?: string;
  endpoint?: string;
  sessionId?: string;
  sessionKey?: string;
  messages?: HistoryMessage[];
};

const MAX_STEPS = 12;

function buildRecoveryRecap(messages: OrchestratorSessionMessage[]): string {
  const recent = messages.slice(-8);
  if (!recent.length) return "";
  const lines = recent.map((m) => {
    const body = m.content.trim().slice(0, 600);
    return `${m.role === "user" ? "User" : "Assistant"}: ${body}`;
  });
  return `Previous session recap (restored after ChatGPT tab reset):\n${lines.join("\n")}`;
}

async function collectModelTurn(options: {
  backendId: string;
  model: string;
  endpoint?: string;
  systemPrompt: string;
  messages: HistoryMessage[];
  signal: AbortSignal;
}): Promise<string> {
  const stream = await streamChatFromBackend({
    backendId: options.backendId,
    model: options.model,
    endpoint: options.endpoint,
    messages: options.messages,
    settings: { systemPrompt: options.systemPrompt },
    signal: options.signal,
  });

  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let fullText = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const evt = JSON.parse(trimmed) as {
          type?: string;
          text?: string;
          error?: string;
          message?: string | { role?: string; content?: string };
        };
        if (evt.message && typeof evt.message === "object" && typeof evt.message.content === "string") {
          fullText += evt.message.content;
        } else if (evt.type === "delta" && typeof evt.text === "string") {
          fullText += evt.text;
        } else if (evt.type === "error" || typeof evt.error === "string") {
          const msg =
            typeof evt.error === "string"
              ? evt.error
              : typeof evt.message === "string"
                ? evt.message
                : "Model turn failed.";
          throw new Error(msg);
        }
      } catch (err) {
        if (err instanceof Error && err.message !== "Unexpected end of JSON input") {
          throw err;
        }
      }
    }
  }
  return fullText;
}

export async function POST(request: Request) {
  let body: OrchestratorRequest;
  try {
    body = (await request.json()) as OrchestratorRequest;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const backendId = String(body.backend || "").trim();
  const model = String(body.model || "").trim();
  const endpoint = String(body.endpoint || "").trim() || undefined;
  const isChatGptChrome = backendId === "chatgpt-chrome";
  const requestedSessionId = String(body.sessionId || body.sessionKey || "").trim();

  const inputMessages = Array.isArray(body.messages)
    ? body.messages
        .filter((m) => (m?.role === "user" || m?.role === "assistant") && typeof m?.content === "string")
        .map((m) => ({ role: m.role, content: m.content.trim() }))
        .filter((m) => m.content.length > 0)
    : [];

  if (!isChatGptChrome && (!backendId || !model)) {
    return NextResponse.json({ error: "Choose a provider and model for the Orchestrator." }, { status: 400 });
  }
  if (!inputMessages.length) {
    return NextResponse.json({ error: "Message is required." }, { status: 400 });
  }

  // Load or create persistent Orchestrator session
  let session: OrchestratorSession | null = requestedSessionId
    ? await getOrchestratorSession(requestedSessionId)
    : null;

  if (session && session.status === "ended") {
    return NextResponse.json(
      { error: "This Orchestrator session has ended. Start a new session to continue." },
      { status: 400 }
    );
  }

  if (!session) {
    session = await createOrchestratorSession({
      title: deriveSessionTitle(inputMessages[inputMessages.length - 1]?.content || ""),
      driver: isChatGptChrome ? "chatgpt-chrome" : "api",
    });
  } else if (!session.messages.length && inputMessages[0]?.content) {
    session = await saveOrchestratorSession({
      ...session,
      title: deriveSessionTitle(inputMessages[0].content),
    });
  }

  // Enforce single active ChatGPT bridge mentor
  if (isChatGptChrome) {
    const lockRes = acquireBridgeLock(session.id, session.tabId);
    if (!lockRes.ok) {
      return NextResponse.json(
        {
          error: `Another ChatGPT bridge orchestrator is already running (session ${lockRes.active.sessionId}). Wait for it to finish before starting another.`,
        },
        { status: 409 }
      );
    }
  }

  const latestUserInput = inputMessages[inputMessages.length - 1];
  const userMessageRecord: OrchestratorSessionMessage = {
    id: `u-${Date.now().toString(36)}`,
    role: "user",
    content: latestUserInput.content,
    createdAt: new Date().toISOString(),
  };

  const priorPersistedMessages = [...session.messages];
  session = await saveOrchestratorSession({
    ...session,
    messages: [...priorPersistedMessages, userMessageRecord],
  });

  const encoder = new TextEncoder();
  const signal = request.signal;
  const activeSession = session;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let currentSession = activeSession;
      const emit = (payload: Record<string, unknown>) => {
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));
        } catch {
          // stream closed
        }
      };

      const notes: string[] = [];
      const tools: OrchestratorToolStep[] = [];
      let finalReply = "";
      let errorText = "";

      const workingMessages: HistoryMessage[] = [...inputMessages];
      let bridgeCanContinue = false;
      let needsRecoverySeed = false;

      try {
        emit({ type: "session", session: currentSession });

        // Validate existing ChatGPT session tab & message hash BEFORE sending
        if (isChatGptChrome) {
          if (currentSession.tabId && currentSession.transcriptHash) {
            emit({ type: "status", text: "Validating ChatGPT session hash…" });
            const check = await validateChatGptSessionTab({
              tabId: currentSession.tabId,
              expectedUrl: currentSession.chatgptUrl,
              expectedHash: currentSession.transcriptHash,
            });
            if (check.valid) {
              bridgeCanContinue = true;
              await closeOtherOrchestratorTabs(currentSession.tabId);
            } else {
              emit({
                type: "status",
                text: `ChatGPT session lost (${check.reason}) — opening clean synced thread…`,
              });
              if (currentSession.tabId) {
                await closeChatGptTab(currentSession.tabId);
              }
              await closeOtherOrchestratorTabs();
              bridgeCanContinue = false;
              needsRecoverySeed = priorPersistedMessages.length > 0;
            }
          } else {
            // Brand new ChatGPT session: ensure no orphan orchestrator tabs remain
            await closeOtherOrchestratorTabs();
            bridgeCanContinue = false;
            needsRecoverySeed = priorPersistedMessages.length > 0;
          }
        }

        for (let step = 1; step <= MAX_STEPS; step += 1) {
          if (signal.aborted) break;
          emit({
            type: "status",
            text: isChatGptChrome
              ? step === 1
                ? bridgeCanContinue
                  ? "Sending to synced ChatGPT session…"
                  : "Starting ChatGPT session…"
                : `Sending tool results to ChatGPT (step ${step})…`
              : step === 1
                ? "Planning…"
                : `Step ${step}…`,
          });

          const systemPrompt = await buildOrchestratorSystemPrompt();
          let turnText: string;

          if (isChatGptChrome) {
            const latestMsg = workingMessages[workingMessages.length - 1]?.content || "";
            const shouldContinue = step > 1 ? true : bridgeCanContinue;
            let bridgePrompt = latestMsg;
            if (!shouldContinue) {
              const recap = needsRecoverySeed ? `\n\n${buildRecoveryRecap(priorPersistedMessages)}` : "";
              bridgePrompt = `${systemPrompt}${recap}\n\n---\n\nUser request:\n${latestMsg}`;
            }

            const bridgeResult = await askChatGptViaChrome({
              prompt: bridgePrompt,
              sessionKey: currentSession.id,
              continueThread: shouldContinue,
            });

            turnText = bridgeResult.reply;
            bridgeCanContinue = true;
            needsRecoverySeed = false;

            currentSession = await saveOrchestratorSession({
              ...currentSession,
              tabId: bridgeResult.tabId ?? currentSession.tabId,
              chatgptUrl: bridgeResult.threadUrl ?? currentSession.chatgptUrl,
              transcriptHash: bridgeResult.transcriptHash || currentSession.transcriptHash,
              turnCount: bridgeResult.turnCount || currentSession.turnCount,
            });
            emit({ type: "session", session: currentSession });
          } else {
            turnText = await collectModelTurn({
              backendId,
              model,
              endpoint,
              systemPrompt,
              messages: workingMessages,
              signal,
            });
          }

          const toolCalls = extractToolCalls(turnText);
          const prose = stripToolCalls(turnText);

          if (!toolCalls.length) {
            finalReply = prose || turnText.trim();
            if (finalReply) emit({ type: "delta", text: finalReply });
            emit({ type: "done" });
            break;
          }

          if (prose) {
            notes.push(prose);
            emit({ type: "note", text: prose });
          }

          const callEntries = toolCalls.map((call, idx) => ({
            id: `tc-${step}-${idx}-${Date.now().toString(36)}`,
            call,
          }));

          for (const entry of callEntries) {
            tools.push({
              id: entry.id,
              name: entry.call.name,
              args: entry.call.args,
              status: "running",
            });
            emit({ type: "tool_call", id: entry.id, name: entry.call.name, args: entry.call.args });
          }

          const results = await Promise.all(
            callEntries.map(async (entry) => {
              const result = await executeOrchestratorTool(entry.call, signal);
              const idx = tools.findIndex((t) => t.id === entry.id);
              if (idx >= 0) {
                tools[idx] = {
                  ...tools[idx],
                  status: result.ok ? "ok" : "error",
                  data: result.data,
                  error: result.error,
                };
              }
              emit({
                type: "tool_result",
                id: entry.id,
                name: entry.call.name,
                ok: result.ok,
                data: result.data,
                error: result.error,
              });
              return { entry, result };
            })
          );

          workingMessages.push({ role: "assistant", content: turnText });
          const feedback = results
            .map(
              ({ entry, result }) =>
                `<tool_result name="${entry.call.name}">${JSON.stringify(result)}</tool_result>`
            )
            .join("\n");
          workingMessages.push({ role: "user", content: feedback });

          if (step === MAX_STEPS) {
            finalReply = "Reached the maximum orchestration step limit.";
            emit({ type: "delta", text: finalReply });
            emit({ type: "done" });
          }
        }
      } catch (error) {
        const parsed = parseBackendError(error);
        const detail = parsed.details ? ` (${parsed.details})` : "";
        errorText = `${parsed.error || "Orchestrator failed."}${detail}`;
        emit({ type: "error", message: errorText });
      } finally {
        if (isChatGptChrome) {
          releaseBridgeLock(currentSession.id);
        }

        // Persist assistant message cleanly to disk
        if (finalReply || notes.length || tools.length || errorText) {
          const assistantRecord: OrchestratorSessionMessage = {
            id: `a-${Date.now().toString(36)}`,
            role: "assistant",
            content: finalReply,
            notes: notes.length ? notes : undefined,
            tools: tools.length ? tools : undefined,
            error: errorText || undefined,
            createdAt: new Date().toISOString(),
          };
          try {
            const saved = await saveOrchestratorSession({
              ...currentSession,
              messages: [...currentSession.messages, assistantRecord],
            });
            emit({ type: "session", session: saved });
          } catch {
            // ignore save error on closed stream
          }
        }

        try {
          controller.close();
        } catch {
          // already closed
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

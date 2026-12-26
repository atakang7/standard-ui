import type { AxonMessage, Block, ChatMessage, OrchestratorMessage, ToolStatus, Turn } from "./types";

function toolStatus(raw?: string): ToolStatus {
  if (raw === "error") return "error";
  if (raw === "running") return "running";
  return "done";
}

/** Axon messages carry ordered events (thinking, text, tool) plus a trailing text buffer. */
export function axonTurns(messages: AxonMessage[]): Turn[] {
  return messages.map((message) => {
    if (message.role === "user") {
      return { id: message.id, role: "user", text: message.content, blocks: [], running: false };
    }
    const blocks: Block[] = (message.events ?? []).flatMap((event): Block[] => {
      if (event.kind === "thinking" && event.text?.trim()) return [{ kind: "thinking", id: event.id, text: event.text }];
      if (event.kind === "text" && event.text?.trim()) return [{ kind: "text", id: event.id, text: event.text }];
      if (event.kind === "tool") {
        return [{ kind: "tool", id: event.id, name: event.name || "tool", args: event.args, result: event.result, status: toolStatus(event.status), steps: event.steps }];
      }
      return [];
    });
    if (message.content.trim()) blocks.push({ kind: "text", id: `${message.id}-text`, text: message.content });
    return { id: message.id, role: "assistant", text: "", blocks, running: message.status === "running" };
  });
}

export function chatTurn(message: ChatMessage, running = false): Turn {
  if (message.role === "user") return { id: message.id, role: "user", text: message.content, blocks: [], running: false };
  const blocks: Block[] = [];
  if (message.thinking?.trim()) blocks.push({ kind: "thinking", id: `${message.id}-thinking`, text: message.thinking });
  if (message.content.trim()) blocks.push({ kind: "text", id: `${message.id}-text`, text: message.content });
  if (message.error) blocks.push({ kind: "error", id: `${message.id}-error`, text: message.error });
  return { id: message.id, role: "assistant", text: "", blocks, running, meta: message.meta };
}

export function orchestratorTurn(message: OrchestratorMessage, running = false): Turn {
  if (message.role === "user") return { id: message.id, role: "user", text: message.content, blocks: [], running: false };
  const blocks: Block[] = [
    ...(message.notes ?? []).map((text, index): Block => ({ kind: "text", id: `${message.id}-note-${index}`, text })),
    ...(message.tools ?? []).map((tool): Block => ({
      kind: "tool",
      id: tool.id,
      name: tool.name,
      args: tool.args,
      result: tool.error ?? tool.data,
      status: tool.status === "ok" ? "done" : tool.status,
    })),
  ];
  if (message.content.trim()) blocks.push({ kind: "text", id: `${message.id}-reply`, text: message.content });
  if (message.error) blocks.push({ kind: "error", id: `${message.id}-error`, text: message.error });
  return { id: message.id, role: "assistant", text: "", blocks, running };
}

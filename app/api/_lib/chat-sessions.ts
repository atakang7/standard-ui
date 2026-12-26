import type { ChatMessage } from "../../../lib/types";
import { clickHouseChatStore } from "./chat-clickhouse";
import { sessionStore } from "./session-store";

export type ChatBackend = "local" | "clickhouse";

/** Local JSON chat store: default backend for OAI chat-only sessions. */
export const chatSessions = sessionStore<ChatMessage>("chat", "chat");

export function normalizeChatBackend(value: unknown): ChatBackend {
  return value === "clickhouse" ? "clickhouse" : "local";
}

export function getChatStore(backend?: unknown) {
  return normalizeChatBackend(backend) === "clickhouse" ? clickHouseChatStore : chatSessions;
}

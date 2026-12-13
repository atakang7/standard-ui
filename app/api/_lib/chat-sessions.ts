import type { ChatMessage } from "../../../lib/types";
import { sessionStore } from "./session-store";

/** Plain model chats: no project, no agent, no tools. */
export const chatSessions = sessionStore<ChatMessage>("chat", "chat");

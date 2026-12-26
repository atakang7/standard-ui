import type { ChatMessage } from "../../../lib/types";
import type { StoredSession } from "./session-store";

const DEFAULT_URL = "https://lab.atakangul.com/clickhouse/";
const SOURCE = "oai-chat";
const LIST_TTL_MS = 3000;

type Tombstone = { id: string; deleted?: boolean };
type Summary = Omit<StoredSession<ChatMessage>, "messages"> & { messageCount: number };

let cachedList: Summary[] | null = null;
let cachedListAt = 0;

function chConfig() {
  const url = (
    process.env.OAI_CLICKHOUSE_URL ||
    process.env.CLICKHOUSE_URL ||
    process.env.AXON_CLICKHOUSE_URL ||
    DEFAULT_URL
  ).trim();
  const user = (process.env.OAI_CLICKHOUSE_USER || process.env.CLICKHOUSE_USER || "collector").trim() || "collector";
  const password = (
    process.env.OAI_CLICKHOUSE_PASSWORD ||
    process.env.CLICKHOUSE_PASSWORD ||
    process.env.AXON_CLICKHOUSE_PASSWORD ||
    ""
  ).trim();
  return { url: url.replace(/\/+$/, ""), user, password };
}

function escapeParam(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\t/g, "\\t").replace(/\n/g, "\\n");
}

function formatStarted(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  const valid = Number.isNaN(d.getTime()) ? new Date() : d;
  return valid.toISOString().replace("T", " ").replace("Z", "");
}

async function chQuery(query: string, params: Record<string, string> = {}, body?: string): Promise<string> {
  const { url, user, password } = chConfig();
  const search = new URLSearchParams({ query });
  for (const [k, v] of Object.entries(params)) {
    search.set(`param_${k}`, escapeParam(v));
  }
  const auth = Buffer.from(`${user}:${password}`, "utf8").toString("base64");
  const response = await fetch(`${url}/?${search.toString()}`, {
    method: body !== undefined ? "POST" : "GET",
    headers: {
      Authorization: `Basic ${auth}`,
      ...(body !== undefined ? { "Content-Type": "application/json; charset=utf-8" } : {}),
    },
    body,
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`ClickHouse error (${response.status}): ${text.trim().slice(0, 200)}`);
  }
  return text;
}

function invalidateCache() {
  cachedList = null;
  cachedListAt = 0;
}

const safeId = (raw: string) => String(raw || "").trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);

export const clickHouseChatStore = {
  async list(): Promise<Summary[]> {
    const now = Date.now();
    if (cachedList && now - cachedListAt < LIST_TTL_MS) return cachedList;
    const raw = await chQuery(
      "SELECT id, argMax(body, collected_at) AS body FROM ailog.raw WHERE source = {s:String} GROUP BY id FORMAT JSONEachRow",
      { s: SOURCE },
    );
    const items: Summary[] = [];
    for (const line of raw.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const row = JSON.parse(trimmed) as { id?: string; body?: string };
        if (!row.body) continue;
        const parsed = JSON.parse(row.body) as StoredSession<ChatMessage> & Tombstone;
        if (parsed.deleted || !parsed.id) continue;
        const { messages, ...rest } = parsed;
        items.push({
          ...rest,
          messageCount: Array.isArray(messages) ? messages.length : 0,
        });
      } catch {
        // skip malformed row
      }
    }
    items.sort((a, b) => Date.parse(b.updatedAt || b.createdAt || "") - Date.parse(a.updatedAt || a.createdAt || ""));
    cachedList = items;
    cachedListAt = now;
    return items;
  },

  async get(id: string): Promise<StoredSession<ChatMessage> | null> {
    const clean = safeId(id);
    if (!clean) return null;
    const raw = await chQuery(
      "SELECT body FROM ailog.raw WHERE source = {s:String} AND id = {i:String} ORDER BY collected_at DESC LIMIT 1 FORMAT RawBLOB",
      { s: SOURCE, i: clean },
    );
    const trimmed = raw.trim();
    if (!trimmed) return null;
    try {
      const parsed = JSON.parse(trimmed) as StoredSession<ChatMessage> & Tombstone;
      if (parsed.deleted) return null;
      parsed.messages = Array.isArray(parsed.messages) ? parsed.messages : [];
      return parsed;
    } catch {
      return null;
    }
  },

  async save(session: StoredSession<ChatMessage>): Promise<StoredSession<ChatMessage>> {
    const next: StoredSession<ChatMessage> = { ...session, updatedAt: new Date().toISOString() };
    const row = JSON.stringify({
      source: SOURCE,
      id: safeId(next.id),
      started: formatStarted(next.createdAt),
      body: JSON.stringify(next),
    });
    await chQuery("INSERT INTO ailog.raw (source, id, started, body) FORMAT JSONEachRow", {}, `${row}\n`);
    invalidateCache();
    return next;
  },

  async create(title: string): Promise<StoredSession<ChatMessage>> {
    const now = new Date().toISOString();
    const id = `chat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    return this.save({ id, title, createdAt: now, updatedAt: now, messages: [] });
  },

  async remove(id: string): Promise<void> {
    const clean = safeId(id);
    if (!clean) return;
    const now = new Date().toISOString();
    const row = JSON.stringify({
      source: SOURCE,
      id: clean,
      started: formatStarted(now),
      body: JSON.stringify({ id: clean, deleted: true, updatedAt: now }),
    });
    await chQuery("INSERT INTO ailog.raw (source, id, started, body) FORMAT JSONEachRow", {}, `${row}\n`);
    invalidateCache();
  },
};

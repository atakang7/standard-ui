// Shrinks chat messages before they go to the browser: long tool arguments
// and results are clipped, and pasted pictures are swapped for preview URLs
// served from a bounded in-memory store.
import { createHash } from "node:crypto";

const MAX_PREVIEW_ENTRIES = 48;
const MAX_PREVIEW_BYTES = 32 * 1024 * 1024;
const TOOL_TEXT_LIMIT = 1500;

// Tool arguments can hold whole files; a collapsed row needs only their start.
export function clip(value: any): any {
  if (typeof value === "string") return value.length > TOOL_TEXT_LIMIT ? value.slice(0, TOOL_TEXT_LIMIT) + `… (${value.length - TOOL_TEXT_LIMIT} more chars)` : value;
  if (Array.isArray(value)) return value.map(clip);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, clip(v)]));
  return value;
}

export function slimEvent(event: any): any {
  if (!event || event.kind !== "tool") return event;
  return { ...event, args: clip(event.args), result: clip(event.result) };
}

// Pasted pictures are served by URL, so a chat's text loads without them. Bounded LRU to prevent RAM leaks.
const previews = new Map<string, { mime: string; body: Buffer }>();
let previewBytes = 0;

export function readPreview(id: string) {
  const hit = previews.get(id);
  if (!hit) return null;
  previews.delete(id);
  previews.set(id, hit);
  return hit;
}

function previewUrl(value: any): any {
  const match = typeof value === "string" && value.length > 4096 ? /^data:([^;,]+);base64,([A-Za-z0-9+/=\s]*)$/.exec(value) : null;
  if (!match) return value;
  const body = Buffer.from(match[2], "base64");
  const id = createHash("sha256").update(body).digest("hex").slice(0, 32);
  if (!previews.has(id)) {
    previews.set(id, { mime: match[1], body });
    previewBytes += body.byteLength;
    while (previews.size > MAX_PREVIEW_ENTRIES || previewBytes > MAX_PREVIEW_BYTES) {
      const oldest = previews.keys().next().value;
      if (!oldest || oldest === id) break;
      const evicted = previews.get(oldest);
      if (evicted) previewBytes -= evicted.body.byteLength;
      previews.delete(oldest);
    }
  }
  return `/standard-ui/api/axon/preview/${id}`;
}

export const slimMessageCache = new WeakMap<object, any>();

export function slimMessageCached(message: any): any {
  if (!message || typeof message !== "object") return message;
  if (message.status !== "running") {
    const cached = slimMessageCache.get(message);
    if (cached) return cached;
    const out = slimMessage(message);
    slimMessageCache.set(message, out);
    return out;
  }
  return slimMessage(message);
}

export function slimMessage(message: any): any {
  if (!message || typeof message !== "object") return message;
  const out = Array.isArray(message.events) ? { ...message, events: message.events.map(slimEvent) } : { ...message };
  if (Array.isArray(message.attachments)) out.attachments = message.attachments.map((a: any) => (a && a.preview ? { ...a, preview: previewUrl(a.preview) } : a));
  return out;
}

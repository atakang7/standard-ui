import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

export type StoredSession<Message> = { id: string; title: string; createdAt: string; updatedAt: string; messages: Message[] };

/** Conversations as one JSON file each, under `.standard-ui/<folder>/sessions`. */
export function sessionStore<Message>(folder: string, idPrefix: string) {
  const dir = path.join(process.cwd(), ".standard-ui", folder, "sessions");
  const safeId = (raw: string) => String(raw || "").trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
  const fileFor = (id: string) => path.join(dir, `${safeId(id)}.json`);

  async function list() {
    await mkdir(dir, { recursive: true });
    const names = (await readdir(dir)).filter((name) => name.endsWith(".json"));
    const items: Array<Omit<StoredSession<Message>, "messages"> & { messageCount: number }> = [];
    for (const name of names) {
      try {
        const { messages, ...rest } = JSON.parse(await readFile(path.join(dir, name), "utf8")) as StoredSession<Message>;
        if (rest.id) items.push({ ...rest, messageCount: Array.isArray(messages) ? messages.length : 0 });
      } catch {
        // skip unreadable file
      }
    }
    return items.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  }

  async function get(id: string): Promise<StoredSession<Message> | null> {
    if (!safeId(id)) return null;
    try {
      const session = JSON.parse(await readFile(fileFor(id), "utf8")) as StoredSession<Message>;
      session.messages = Array.isArray(session.messages) ? session.messages : [];
      return session;
    } catch {
      return null;
    }
  }

  async function save(session: StoredSession<Message>) {
    await mkdir(dir, { recursive: true });
    const next = { ...session, updatedAt: new Date().toISOString() };
    await writeFile(fileFor(session.id), `${JSON.stringify(next, null, 2)}\n`, "utf8");
    return next;
  }

  async function create(title: string) {
    const now = new Date().toISOString();
    const id = `${idPrefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    return save({ id, title, createdAt: now, updatedAt: now, messages: [] });
  }

  const remove = async (id: string) => {
    if (safeId(id)) await rm(fileFor(id), { force: true });
  };

  return { list, get, save, create, remove };
}

/** A conversation is named after its first words. */
export function titleFrom(prompt: string) {
  const clean = String(prompt || "").replace(/\s+/g, " ").trim();
  return clean.length > 52 ? `${clean.slice(0, 52).trimEnd()}…` : clean;
}

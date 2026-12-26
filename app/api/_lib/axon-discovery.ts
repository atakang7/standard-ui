import { existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

export type RunningAxon = {
  pid: number;
  cwd: string;
  project: string;
  busy: boolean;
  state: string;
  topic: string;
};

const DISCOVERY_TTL_MS = 5000;
const STALE_MS = 90_000;

let cachedAt = 0;
let cachedList: RunningAxon[] = [];

function isPidAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err: any) {
    // EPERM means the process exists but belongs to another user.
    return err?.code === "EPERM";
  }
}

/**
 * Discovers already-running Axon binaries on this host from Axon's live telemetry
 * agent cards (`voice/agents/<pid>.json`), verifying each PID is still alive.
 */
export function discoverRunningAxons(force = false): RunningAxon[] {
  const now = Date.now();
  if (!force && cachedAt && now - cachedAt < DISCOVERY_TTL_MS) {
    return cachedList;
  }

  const dirs = Array.from(
    new Set(
      [
        path.join(homedir(), ".config", "axon", "voice", "agents"),
        process.env.AXON_DATA_DIR ? path.join(process.env.AXON_DATA_DIR, "voice", "agents") : "",
        path.resolve(process.cwd(), ".standard-ui", "axon", "voice", "agents"),
      ]
        .filter(Boolean)
        .map((d) => path.resolve(d)),
    ),
  );

  const byPid = new Map<number, RunningAxon>();

  for (const dir of dirs) {
    if (!existsSync(dir)) continue;
    let names: string[];
    try {
      names = readdirSync(dir);
    } catch {
      continue;
    }
    for (const name of names) {
      if (!name.endsWith(".json")) continue;
      try {
        const raw = JSON.parse(readFileSync(path.join(dir, name), "utf8")) as Record<string, any>;
        const pid = Number(raw.pid ?? raw.PID) || 0;
        const cwd = String(raw.cwd ?? raw.Cwd ?? "").trim();
        if (!pid || !cwd || !existsSync(cwd)) continue;
        const updatedAt = Date.parse(String(raw.updated_at ?? raw.UpdatedAt ?? ""));
        if (Number.isFinite(updatedAt) && now - updatedAt > STALE_MS && !isPidAlive(pid)) continue;
        if (!isPidAlive(pid)) continue;
        byPid.set(pid, {
          pid,
          cwd: path.resolve(cwd),
          project: String(raw.project ?? raw.Project ?? path.basename(cwd)).trim() || path.basename(cwd),
          busy: Boolean(raw.busy ?? raw.Busy),
          state: String(raw.state ?? raw.State ?? "idle"),
          topic: String(raw.topic ?? raw.Topic ?? "").trim(),
        });
      } catch {
        // ignore unreadable or half-written card
      }
    }
  }

  cachedList = Array.from(byPid.values());
  cachedAt = now;
  return cachedList;
}

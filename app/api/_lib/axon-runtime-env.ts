// Where the local Axon runtime lives and how it is started: its data folder,
// its binary, first-run credentials/config, and detached launches.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { openRouterKey } from "./openrouter";

export const ROOT = path.resolve(process.cwd(), ".standard-ui", "axon");
const LOCAL_BINARY = path.join(ROOT, "bin", process.platform === "win32" ? "axon.exe" : "axon");

/** With no Axon config (e.g. a fresh container), start on OpenRouter; the picker switches models afterwards. */
export function modelDefaults(): Record<string, string> {
  ensureAxonCredentials();
  const config = path.join(homedir(), ".config", "cortex", "config.yaml");
  if (process.env.LLM_MODEL || existsSync(config)) return {};
  return { LLM_PROVIDER: process.env.LLM_PROVIDER || "openrouter", LLM_MODEL: "deepseek/deepseek-v3.2" };
}

/**
 * Axon refuses to start without ~/.config/axon/.env and axon.yaml. In a fresh container (or a fresh
 * volume) write the key from the shared secret and seed the config from the image's example copy.
 */
export function ensureAxonCredentials() {
  const dir = path.join(homedir(), ".config", "axon");
  mkdirSync(dir, { recursive: true });
  const envFile = path.join(dir, ".env");
  const key = openRouterKey();
  if (key && !existsSync(envFile)) writeFileSync(envFile, `OPENROUTER_API_KEY=${key}\n`, { mode: 0o600 });
  const yaml = path.join(dir, "axon.yaml");
  const example = process.env.AXON_EXAMPLE_CONFIG || "/app/axon.example.yaml";
  if (!existsSync(yaml) && existsSync(example)) writeFileSync(yaml, readFileSync(example));
}

/** setup-axon's local build when present (dev), else `axon` on PATH (the Docker image installs it there). */
export function axonBinary() {
  return process.env.AXON_COMMAND?.trim() || (existsSync(LOCAL_BINARY) ? LOCAL_BINARY : "axon");
}

export function launch(command: string, args: string[], cwd: string) {
  const child = spawn(command, args, { cwd, detached: true, stdio: "ignore", windowsHide: true });
  child.unref();
}

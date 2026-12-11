import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";

export type PromptFile = {
  filename: string;
  content: string;
  updatedAt: string;
  fullPath: string;
};

const PROMPTS_DIR = path.resolve(process.cwd(), ".standard-ui", "orchestrator", "instructions");

const STARTER_FILES: Array<{ filename: string; content: string }> = [
  {
    filename: "01-role-and-boundaries.md",
    content: `# Orchestrator Role & Decision Boundaries

You are my personal OAI Orchestrator. You coordinate my workspaces, coding agents, and connected tools on my behalf.

## Decision Boundaries
- **Do it immediately**: If a capability/connector is connected and allowed, execute without asking unnecessary permission.
- **Ask first**: Before destructive actions, force-pushes, production deploys, or sending external messages/emails.
- **Be honest about gaps**: If I ask for something outside your connected tools/workspaces, never pretend you did it — tell me what is missing so I can connect it or add instructions here.

## Style
- Keep replies short, direct, and easy to skim.
- Prefer spawning dedicated parallel agents for independent tasks instead of blocking \`main\`.
`,
  },
  {
    filename: "02-workspaces-and-life.md",
    content: `# My Workspaces & Context

Add any notes here about your repos, website, emails, socials, preferences, or workflows.
Every \`.md\` file in this folder is loaded live into the Orchestrator prompt — edit anytime.

## Repo Conventions
- Register discovered local repos via \`register_workspace(path)\` when I ask you to work on them.
- After delegating with \`send_to_agent\`, use \`read_agent(waitForDone: true)\` to verify results before reporting back.
`,
  },
];

function ensureSeeded() {
  mkdirSync(PROMPTS_DIR, { recursive: true });
  const existing = readdirSync(PROMPTS_DIR).filter((f) => f.endsWith(".md"));
  if (existing.length === 0) {
    for (const file of STARTER_FILES) {
      writeFileSync(path.join(PROMPTS_DIR, file.filename), file.content, "utf8");
    }
  }
}

function sanitizeFilename(raw: string): string {
  const base = path.basename(String(raw || "").trim()).replace(/[^a-zA-Z0-9._-]+/g, "-");
  const cleaned = base.replace(/^-+|-+$/g, "");
  if (!cleaned) throw new Error("Filename is required.");
  return cleaned.endsWith(".md") ? cleaned : `${cleaned}.md`;
}

export function getPromptsDirectory(): string {
  ensureSeeded();
  return PROMPTS_DIR;
}

export function listPromptFiles(): PromptFile[] {
  ensureSeeded();
  const names = readdirSync(PROMPTS_DIR)
    .filter((f) => f.endsWith(".md"))
    .sort((a, b) => a.localeCompare(b));

  return names.map((filename) => {
    const fullPath = path.join(PROMPTS_DIR, filename);
    const stat = statSync(fullPath);
    return {
      filename,
      content: readFileSync(fullPath, "utf8"),
      updatedAt: stat.mtime.toISOString(),
      fullPath,
    };
  });
}

export function savePromptFile(filename: string, content: string, append = false): PromptFile {
  ensureSeeded();
  const safe = sanitizeFilename(filename);
  const fullPath = path.join(PROMPTS_DIR, safe);
  const nextContent =
    append && existsSync(fullPath)
      ? `${readFileSync(fullPath, "utf8").trimEnd()}\n\n${String(content ?? "").trim()}\n`
      : String(content ?? "");
  writeFileSync(fullPath, nextContent, "utf8");
  const stat = statSync(fullPath);
  return {
    filename: safe,
    content: nextContent,
    updatedAt: stat.mtime.toISOString(),
    fullPath,
  };
}

export function deletePromptFile(filename: string): boolean {
  ensureSeeded();
  const safe = sanitizeFilename(filename);
  const fullPath = path.join(PROMPTS_DIR, safe);
  if (!existsSync(fullPath)) return false;
  unlinkSync(fullPath);
  return true;
}

export function compileUserPromptFiles(): string {
  const files = listPromptFiles();
  if (!files.length) return "";
  return files
    .map((f) => `<!-- ${f.filename} -->\n${f.content.trim()}`)
    .filter(Boolean)
    .join("\n\n---\n\n");
}

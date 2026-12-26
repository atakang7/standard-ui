import { readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

/** Files and pictures a turn produced, in the shape Axon's webview draws (event.files, event.images). */
export type ToolFile = { path: string; name: string; size: number; openable: boolean };
export type ToolImage = { path: string; name: string; key: string };

const MAX_PER_CALL = 20;
const MAX_PREVIEW_BYTES = 8 * 1024 * 1024;
const IMAGE_TYPES: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif" };
/** Types the browser may show in a tab; everything else downloads. HTML and SVG can run scripts, so never those. */
const INLINE_TYPES: Record<string, string> = {
  ...IMAGE_TYPES,
  ".pdf": "application/pdf",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
  ".csv": "text/plain; charset=utf-8",
  ".json": "text/plain; charset=utf-8",
  ".jsonl": "text/plain; charset=utf-8",
  ".yaml": "text/plain; charset=utf-8",
  ".yml": "text/plain; charset=utf-8",
  ".log": "text/plain; charset=utf-8",
  ".toml": "text/plain; charset=utf-8",
  ".ts": "text/plain; charset=utf-8",
  ".tsx": "text/plain; charset=utf-8",
  ".js": "text/plain; charset=utf-8",
  ".jsx": "text/plain; charset=utf-8",
  ".mjs": "text/plain; charset=utf-8",
  ".cjs": "text/plain; charset=utf-8",
  ".go": "text/plain; charset=utf-8",
  ".py": "text/plain; charset=utf-8",
  ".rs": "text/plain; charset=utf-8",
  ".css": "text/plain; charset=utf-8",
  ".sql": "text/plain; charset=utf-8",
  ".sh": "text/plain; charset=utf-8",
};
const OUTPUT_TYPES = /\.(?:pdf|docx?|xlsx?|pptx?|odt|ods|odp|rtf|csv|tsv|parquet|sqlite|html?|md|txt|json|epub|ics|svg|psd|zip|rar|7z|tar|gz|tgz|iso|exe|msi|apk|aab|dmg|deb|rpm|jar|whl|vsix|mp3|wav|m4a|flac|ogg|mp4|webm|mov|mkv|avi|ttf|otf|ipynb|png|jpe?g|webp|gif)$/i;
const SECRET = /(?:^|[\\/])(?:\.env[^\\/]*|\.ssh|\.git|node_modules)(?:[\\/]|$)/i;
const PATH = /(?:(?<![A-Za-z])[A-Za-z]:[\\/]|\.{0,2}\/|~\/)?[^\s"'`<>|*?:()[\]]+\.[A-Za-z0-9]{1,8}\b/g;
const QUOTED = /(["'`])([^"'`\n]{1,400}\.[A-Za-z0-9]{1,8})\1/g;

const ext = (file: string) => path.extname(file).toLowerCase();
export const isImage = (file: string) => ext(file) in IMAGE_TYPES;
export const inlineType = (file: string) => INLINE_TYPES[ext(file)] || "";

/** Local paths a text names, resolved against each folder. URLs are dropped. */
function findPaths(text: string, folders: string[]): string[] {
  const clean = String(text || "").replace(/\b[a-z][a-z0-9+.-]*:\/\/[^\s"'`<>)\]]+/gi, " ");
  const named = [
    ...(clean.match(PATH) || []).slice(0, 200),
    ...Array.from(clean.matchAll(QUOTED), (match) => match[2]).filter((value) => /\s/.test(value)),
  ];
  const found = new Set<string>();
  for (const raw of named) {
    if (/^[\\/]{2}/.test(raw)) continue;
    const file = raw.replace(/^~(?=[\\/])/, homedir());
    for (const folder of folders) found.add(path.resolve(folder, file));
  }
  return Array.from(found);
}

/** Files named in a text that were created or written since `since`. */
export function producedFiles(text: string, cwd: string, since: number): ToolFile[] {
  const files: ToolFile[] = [];
  for (const file of findPaths(text, [cwd, path.join(homedir(), "Downloads")])) {
    if (files.length >= MAX_PER_CALL) break;
    if (!OUTPUT_TYPES.test(file) || SECRET.test(file)) continue;
    try {
      const stat = statSync(file);
      if (!stat.isFile() || !stat.size || Math.max(stat.mtimeMs, stat.birthtimeMs) < since) continue;
      files.push({ path: file, name: path.basename(file), size: stat.size, openable: Boolean(inlineType(file)) });
    } catch {
      // not on disk
    }
  }
  return files;
}

export function toolImage(file: string, cwd: string): ToolImage | null {
  if (!file || !isImage(file) || /^[\\/]{2}/.test(file)) return null;
  const resolved = path.resolve(cwd, file.replace(/^~(?=[\\/])/, homedir()));
  try {
    const stat = statSync(resolved);
    return stat.isFile() ? { path: resolved, name: path.basename(resolved), key: `${resolved}@${stat.mtimeMs}` } : null;
  } catch {
    return null;
  }
}

export function imagePreview(file: string): string {
  try {
    if (statSync(file).size > MAX_PREVIEW_BYTES) return "";
    return `data:${IMAGE_TYPES[ext(file)]};base64,${readFileSync(file).toString("base64")}`;
  } catch {
    return "";
  }
}

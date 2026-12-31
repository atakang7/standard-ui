// Small path and id helpers shared by the Axon workspace modules.
import { randomBytes } from "node:crypto";
import path from "node:path";

export function isInside(parent: string, candidate: string) {
  const resolvedParent = path.resolve(parent);
  const resolvedCandidate = path.resolve(candidate);
  const relative = process.platform === "win32"
    ? path.relative(resolvedParent.toLowerCase(), resolvedCandidate.toLowerCase())
    : path.relative(resolvedParent, resolvedCandidate);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

export function uid(prefix: string) {
  return `${prefix}-${Date.now()}-${randomBytes(3).toString("hex")}`;
}

export function safeFileName(value: unknown) {
  return path.basename(String(value || "attachment")).replace(/[^a-zA-Z0-9._-]+/g, "-").slice(-120) || "attachment";
}

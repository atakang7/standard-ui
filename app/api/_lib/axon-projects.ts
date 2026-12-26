import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, realpath, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { discoverRunningAxons } from "./axon-discovery";

export type AxonProject = {
  id: string;
  name: string;
  path: string;
  managed?: boolean;
  lastUsedAt?: string;
};

const AXON_ROOT = path.resolve(process.cwd(), ".standard-ui", "axon");
const PROJECTS_FILE = path.join(AXON_ROOT, "projects.json");

/** Scan workbench/ and agents/ mtimes once to find each project's most recent Axon activity. */
async function scanProjectActivityMs(): Promise<Map<string, number>> {
  const latest = new Map<string, number>();
  const bump = (id: string, ms: number) => {
    if (!id || !ms) return;
    if (ms > (latest.get(id) ?? 0)) latest.set(id, ms);
  };
  for (const sub of ["workbench", "agents"]) {
    const dir = path.join(AXON_ROOT, sub);
    const names = await readdir(dir).catch(() => [] as string[]);
    await Promise.all(
      names.map(async (name) => {
        const match = /^([0-9a-f]{20})(?:[#\-.]|$)/i.exec(name);
        if (!match) return;
        const info = await stat(path.join(dir, name)).catch(() => null);
        if (info?.mtimeMs) bump(match[1].toLowerCase(), info.mtimeMs);
      }),
    );
  }
  return latest;
}

function projectId(projectPath: string) {
  return createHash("sha256").update(comparablePath(projectPath)).digest("hex").slice(0, 20);
}

function comparablePath(projectPath: string) {
  return process.platform === "win32" ? projectPath.toLowerCase() : projectPath;
}

function projectName(projectPath: string) {
  return path.basename(projectPath) || projectPath;
}

async function normalizeProjectPath(candidate: string) {
  const resolved = path.resolve(candidate.trim());
  const info = await stat(resolved).catch(() => null);
  if (!info?.isDirectory()) throw new Error(`Project directory does not exist: ${resolved}`);
  return realpath(resolved);
}

let projectsCache: { mtimeMs: number; projects: AxonProject[] } | null = null;

async function readStoredProjects(): Promise<AxonProject[]> {
  try {
    const fileStat = await stat(PROJECTS_FILE);
    if (projectsCache && projectsCache.mtimeMs === fileStat.mtimeMs) {
      return projectsCache.projects;
    }
    const parsed = JSON.parse(await readFile(PROJECTS_FILE, "utf8")) as unknown;
    if (!Array.isArray(parsed)) return [];
    const projects: AxonProject[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== "object") continue;
      const project = entry as AxonProject;
      if (typeof project.id !== "string" || typeof project.name !== "string" || typeof project.path !== "string") continue;
      const normalizedPath = await normalizeProjectPath(project.path).catch(() => null);
      if (!normalizedPath) continue;
      projects.push({ ...project, id: projectId(normalizedPath), path: normalizedPath });
    }
    projectsCache = { mtimeMs: fileStat.mtimeMs, projects };
    return projects;
  } catch {
    projectsCache = null;
    return [];
  }
}

async function writeStoredProjects(projects: AxonProject[]) {
  await mkdir(path.dirname(PROJECTS_FILE), { recursive: true });
  await writeFile(PROJECTS_FILE, JSON.stringify(projects, null, 2), "utf8");
  projectsCache = null;
}

export async function listAxonProjects() {
  const stored = await readStoredProjects();
  const explicitWorkdir = process.env.AXON_WORKDIR?.trim();
  const configuredPath = explicitWorkdir ? await normalizeProjectPath(explicitWorkdir).catch(() => null) : null;
  const projects = [...stored];
  const hasPath = (candidate: string) => projects.some((project) => comparablePath(project.path) === comparablePath(candidate));
  if (configuredPath && !hasPath(configuredPath)) {
    projects.unshift({
      id: projectId(configuredPath),
      name: projectName(configuredPath),
      path: configuredPath,
      managed: false,
    });
  }
  const runningNow = discoverRunningAxons();
  const runningPaths = new Set<string>();
  for (const running of runningNow) {
    const normalized = await normalizeProjectPath(running.cwd).catch(() => null);
    if (!normalized) continue;
    runningPaths.add(comparablePath(normalized));
    if (hasPath(normalized)) continue;
    projects.push({
      id: projectId(normalized),
      name: running.project || projectName(normalized),
      path: normalized,
      managed: false,
      lastUsedAt: new Date().toISOString(),
    });
  }
  const activity = await scanProjectActivityMs();
  const nowIso = new Date().toISOString();
  return projects.map((project) => {
    if (runningPaths.has(comparablePath(project.path))) return { ...project, lastUsedAt: nowIso };
    const storedMs = project.lastUsedAt ? Date.parse(project.lastUsedAt) || 0 : 0;
    const diskMs = activity.get(project.id.toLowerCase()) ?? 0;
    const best = Math.max(storedMs, diskMs);
    return best ? { ...project, lastUsedAt: new Date(best).toISOString() } : project;
  });
}

export async function addAxonProject(candidatePath: string, candidateName?: string) {
  const normalizedPath = await normalizeProjectPath(candidatePath);
  const projects = await readStoredProjects();
  const project: AxonProject = {
    id: projectId(normalizedPath),
    name: candidateName?.trim() || projectName(normalizedPath),
    path: normalizedPath,
    managed: true,
    lastUsedAt: new Date().toISOString(),
  };
  const next = [project, ...projects.filter((entry) => entry.id !== project.id)];
  await writeStoredProjects(next);
  return project;
}

export async function removeAxonProject(id: string) {
  const projects = await readStoredProjects();
  const next = projects.filter((project) => project.id !== id);
  if (next.length === projects.length) return false;
  await writeStoredProjects(next);
  return true;
}

export async function getAxonProject(id: string) {
  const projects = await listAxonProjects();
  return projects.find((project) => project.id === id) ?? null;
}

import { execFile } from "node:child_process";
import { stat } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { addAxonProject, type AxonProject } from "./axon-projects";

const run = promisify(execFile);
const REPOS_DIR = path.resolve(process.cwd(), ".standard-ui", "repos");
const CACHE_MS = 2 * 60 * 1000;

export type GitHubRepo = {
  fullName: string;
  name: string;
  description: string;
  pushedAt: string;
  private: boolean;
  localPath: string;
};

/** GITHUB_TOKEN sees private repos; without it, GITHUB_USER's public repos are listed. */
function token() {
  return process.env.GITHUB_TOKEN?.trim() || process.env.GH_TOKEN?.trim() || "";
}

function user() {
  return process.env.GITHUB_USER?.trim() || "atakang7";
}

function repoPath(name: string) {
  return path.join(REPOS_DIR, name.replace(/[^\w.-]/g, "_"));
}

let cache: { at: number; repos: GitHubRepo[] } | null = null;

/** Repos ranked by last push, most active first. */
export async function listRepos(): Promise<GitHubRepo[]> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.repos;
  const auth = token();
  const url = auth
    ? "https://api.github.com/user/repos?affiliation=owner&sort=pushed&per_page=100"
    : `https://api.github.com/users/${encodeURIComponent(user())}/repos?sort=pushed&per_page=100`;
  const response = await fetch(url, {
    headers: { Accept: "application/vnd.github+json", ...(auth ? { Authorization: `Bearer ${auth}` } : {}) },
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`GitHub repos failed (${response.status}).`);
  const body = (await response.json()) as any[];
  const repos = body
    .filter((repo) => !repo.archived)
    .map((repo) => ({
      fullName: String(repo.full_name),
      name: String(repo.name),
      description: String(repo.description || ""),
      pushedAt: String(repo.pushed_at || ""),
      private: Boolean(repo.private),
      localPath: repoPath(String(repo.name)),
    }))
    .sort((a, b) => b.pushedAt.localeCompare(a.pushedAt));
  cache = { at: Date.now(), repos };
  return repos;
}

/** Clone (or fast-forward) the repo into the app's data folder and register it as a project. */
export async function openRepo(fullName: string): Promise<AxonProject> {
  const repo = (await listRepos()).find((item) => item.fullName === fullName);
  if (!repo) throw new Error(`Unknown repository: ${fullName}`);
  const exists = await stat(path.join(repo.localPath, ".git")).catch(() => null);
  const auth = token();
  const remote = auth ? `https://x-access-token:${auth}@github.com/${fullName}.git` : `https://github.com/${fullName}.git`;
  if (exists) {
    await run("git", ["-C", repo.localPath, "pull", "--ff-only"], { timeout: 60_000 }).catch(() => undefined);
  } else {
    await run("git", ["clone", remote, repo.localPath], { timeout: 180_000 });
  }
  return addAxonProject(repo.localPath, repo.name);
}

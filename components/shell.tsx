"use client";

import { useCallback, useEffect, useState } from "react";
import { api, post } from "../lib/api";
import type { GitHubRepo, OrchestratorSummary, Project, ProjectSession, WorkspaceSnapshot } from "../lib/types";
import { SidebarIcon } from "./icons";
import { OrchestratorView } from "./orchestrator-view";
import { AxonFrame } from "./axon-frame";
import { Sidebar, type View } from "./sidebar";

const THEME_KEY = "standard_llm_appearance_mode_v1";
const VIEW_KEY = "oai_view_v1";

function workspaceCommand(projectId: string, message: Record<string, unknown>) {
  return post<WorkspaceSnapshot>("/standard-ui/api/axon/workspace", { projectId, agentId: "main", message });
}

export function Shell() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [sessions, setSessions] = useState<Record<string, ProjectSession[]>>({});
  const [orchestrations, setOrchestrations] = useState<OrchestratorSummary[]>([]);
  const [view, setView] = useState<View>({ kind: "orchestrator" });
  const [viewKey, setViewKey] = useState(0);
  const [dark, setDark] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [error, setError] = useState("");
  const [repos, setRepos] = useState<GitHubRepo[]>([]);
  const [cloning, setCloning] = useState("");

  const loadProjects = useCallback(async () => {
    const body = await api<{ projects: Project[] }>("/standard-ui/api/axon/projects");
    setProjects(body.projects);
    return body.projects;
  }, []);

  const loadOrchestrations = useCallback(async () => {
    const body = await api<{ sessions: OrchestratorSummary[] }>("/standard-ui/api/orchestrator/sessions").catch(() => ({ sessions: [] }));
    setOrchestrations(body.sessions);
  }, []);

  useEffect(() => {
    setDark(document.documentElement.dataset.colorMode === "dark");
    void loadOrchestrations();
    api<{ repos: GitHubRepo[] }>("/standard-ui/api/github").then((body) => setRepos(body.repos), () => undefined);
    loadProjects()
      .then((list) => {
        const saved = JSON.parse(localStorage.getItem(VIEW_KEY) || "null") as View | null;
        if (saved?.kind === "session" && list.some((project) => project.id === saved.projectId)) setView(saved);
        else if (list[0]) setView({ kind: "session", projectId: list[0].id });
      })
      .catch((caught: Error) => setError(caught.message));
  }, [loadProjects, loadOrchestrations]);

  useEffect(() => {
    if (view.kind === "session") localStorage.setItem(VIEW_KEY, JSON.stringify(view));
  }, [view]);

  const onSnapshot = useCallback((projectId: string, snapshot: WorkspaceSnapshot) => {
    setSessions((current) => ({ ...current, [projectId]: snapshot.projectSessions }));
  }, []);

  // Axon lists every session it knows; each project shows only its own folder's sessions.
  const projectSessions = Object.fromEntries(
    projects.map((project) => {
      const norm = (value = "") => value.replace(/\\/g, "/").toLowerCase();
      const own = (sessions[project.id] ?? []).filter((session) => !session.cwd || norm(session.cwd) === norm(project.path));
      return [project.id, own];
    }),
  );

  async function run(projectId: string, message: Record<string, unknown>) {
    try {
      onSnapshot(projectId, await workspaceCommand(projectId, message));
      setView({ kind: "session", projectId });
      setViewKey((key) => key + 1);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }

  async function openRepo(fullName: string) {
    setCloning(fullName);
    try {
      const { project } = await post<{ project: Project }>("/standard-ui/api/github", { fullName });
      await loadProjects();
      setView({ kind: "session", projectId: project.id });
      setViewKey((key) => key + 1);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setCloning("");
    }
  }

  async function deleteOrchestration(id: string) {
    await api(`/standard-ui/api/orchestrator/sessions?id=${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => undefined);
    await loadOrchestrations();
    if (view.kind === "orchestrator" && view.id === id) setView({ kind: "orchestrator" });
  }

  function toggleTheme() {
    const next = dark ? "light" : "dark";
    document.documentElement.dataset.colorMode = next;
    localStorage.setItem(THEME_KEY, next);
    document.cookie = `${THEME_KEY}=${next}; path=/; max-age=31536000`;
    setDark(!dark);
  }

  const project = view.kind === "session" ? projects.find((item) => item.id === view.projectId) : undefined;

  return (
    <div className="flex h-dvh overflow-hidden bg-[var(--canvas)]">
      {sidebarOpen ? (
        <Sidebar
          view={view}
          projects={projects}
          sessions={projectSessions}
          orchestrations={orchestrations}
          dark={dark}
          onView={(next) => {
            setView(next);
            setViewKey((key) => key + 1);
          }}
          onNewSession={(projectId) => void run(projectId, { type: "newChat" })}
          onSelectSession={(projectId, path) => void run(projectId, { type: "selectSession", path })}
          repos={repos}
          cloning={cloning}
          onOpenRepo={(fullName) => void openRepo(fullName)}
          onDeleteOrchestration={(id) => void deleteOrchestration(id)}
          onToggleTheme={toggleTheme}
          onCollapse={() => setSidebarOpen(false)}
        />
      ) : null}

      <main className="relative flex min-w-0 flex-1 flex-col">
        <header className="flex h-12 shrink-0 items-center gap-2 px-3">
          {!sidebarOpen ? (
            <button type="button" onClick={() => setSidebarOpen(true)} className="rounded-md p-1.5 text-[var(--muted)] hover:bg-[var(--hover)]" aria-label="Show sidebar">
              <SidebarIcon size={16} />
            </button>
          ) : null}
          <span className="truncate text-[13.5px] text-[var(--fg-2)]">
            {project
              ? (sessions[project.id] ?? []).find((session) => session.current)?.title || project.name
              : view.kind === "orchestrator" && view.id
                ? orchestrations.find((item) => item.id === view.id)?.title
                : ""}
          </span>
        </header>

        {error ? (
          <button type="button" onClick={() => setError("")} className="mx-auto mb-2 rounded-lg bg-[var(--err-soft)] px-3 py-1.5 text-[13px] text-[var(--err)]">
            {error}
          </button>
        ) : null}

        {project ? (
          <AxonFrame key={project.id} project={project} dark={dark} onSnapshot={onSnapshot} />
        ) : view.kind === "orchestrator" ? (
          <OrchestratorView
            key={view.id ? `o-${view.id}` : `o-new-${viewKey}`}
            sessionId={view.id}
            onSession={() => void loadOrchestrations()}
          />
        ) : (
          <div className="flex flex-1 items-center justify-center text-[var(--muted)]">Loading…</div>
        )}
      </main>
    </div>
  );
}

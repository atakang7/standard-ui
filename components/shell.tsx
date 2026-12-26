"use client";

import { useCallback, useEffect, useState } from "react";
import { api, post } from "../lib/api";
import type { GitHubRepo, Project, SessionSummary, Thread } from "../lib/types";
import { SidebarIcon } from "./icons";
import { OrchestratorView } from "./orchestrator-view";
import { AxonFrame } from "./axon-frame";
import { ChatView } from "./chat-view";
import { Sidebar, type View } from "./sidebar";

const THEME_KEY = "standard_llm_appearance_mode_v2";
const VIEW_KEY = "oai_view_v1";

const THREADS_MS = 2500;

const listSessions = (kind: "chat" | "orchestrator") =>
  api<{ sessions: SessionSummary[] }>(`/standard-ui/api/${kind}/sessions`).then((body) => body.sessions, () => []);

export function Shell() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [threads, setThreads] = useState<Record<string, Thread[]>>({});
  const [chats, setChats] = useState<SessionSummary[]>([]);
  const [orchestrations, setOrchestrations] = useState<SessionSummary[]>([]);
  const [view, setView] = useState<View>({ kind: "chat" });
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

  const loadOrchestrations = useCallback(async () => setOrchestrations(await listSessions("orchestrator")), []);
  const loadChats = useCallback(async () => setChats(await listSessions("chat")), []);
  const loadThreads = useCallback(
    () => api<{ threads: Record<string, Thread[]> }>("/standard-ui/api/axon/agents").then((body) => setThreads(body.threads), () => undefined),
    [],
  );

  // Threads work on their own, so their state is asked for while the page is looked at.
  useEffect(() => {
    void loadThreads();
    const timer = setInterval(() => document.visibilityState === "visible" && void loadThreads(), THREADS_MS);
    return () => clearInterval(timer);
  }, [loadThreads]);

  useEffect(() => {
    setDark(document.documentElement.dataset.colorMode === "dark");
    void loadOrchestrations();
    void loadChats();
    api<{ repos: GitHubRepo[] }>("/standard-ui/api/github").then((body) => setRepos(body.repos), () => undefined);
    loadProjects()
      .then((list) => {
        const saved = JSON.parse(localStorage.getItem(VIEW_KEY) || "null") as View | null;
        if (saved?.kind === "session" && list.some((project) => project.id === saved.projectId)) setView(saved);
        else if (saved?.kind === "chat" && saved.id) setView(saved);
        else if (list[0]) setView({ kind: "session", projectId: list[0].id });
      })
      .catch((caught: Error) => setError(caught.message));
  }, [loadProjects, loadOrchestrations, loadChats]);

  useEffect(() => {
    if (view.kind !== "orchestrator") localStorage.setItem(VIEW_KEY, JSON.stringify(view));
  }, [view]);

  const openThread = useCallback((projectId: string, agentId: string) => setView({ kind: "session", projectId, agentId }), []);

  /** Another Axon on the project, next to the ones already working there. */
  async function newThread(projectId: string) {
    try {
      const { agentId, agents } = await post<{ agentId: string; agents: Thread[] }>("/standard-ui/api/axon/agents", { projectId });
      setThreads((current) => ({ ...current, [projectId]: agents }));
      openThread(projectId, agentId);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }

  async function closeThread(projectId: string, agentId: string) {
    if (view.kind === "session" && view.projectId === projectId && view.agentId === agentId) setView({ kind: "session", projectId });
    await api(`/standard-ui/api/axon/agents?projectId=${encodeURIComponent(projectId)}&agentId=${encodeURIComponent(agentId)}`, { method: "DELETE" }).catch(() => undefined);
    await loadThreads();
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

  async function deleteSession(kind: "chat" | "orchestrator", id: string) {
    if (view.kind === kind && view.id === id) {
      setView({ kind });
      setViewKey((key) => key + 1);
    }
    await api(`/standard-ui/api/${kind}/sessions?id=${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => undefined);
    await (kind === "chat" ? loadChats() : loadOrchestrations());
  }

  function toggleTheme() {
    const next = dark ? "light" : "dark";
    document.documentElement.dataset.colorMode = next;
    localStorage.setItem(THEME_KEY, next);
    document.cookie = `${THEME_KEY}=${next}; path=/; max-age=31536000`;
    setDark(!dark);
  }

  const project = view.kind === "session" ? projects.find((item) => item.id === view.projectId) : undefined;
  const open = project ? threads[project.id] ?? [] : [];
  // A thread closed elsewhere is gone: its project's main Axon takes its place.
  const wanted = (view.kind === "session" && view.agentId) || "main";
  const agentId = !open.length || open.some((thread) => thread.id === wanted) ? wanted : "main";
  const stored = view.kind === "chat" ? chats : orchestrations;
  const title = project ? open.find((thread) => thread.id === agentId)?.title : view.kind === "session" ? "" : stored.find((item) => item.id === view.id)?.title;

  return (
    <div className="flex h-dvh overflow-hidden bg-[var(--canvas)]">
      {sidebarOpen ? (
        <Sidebar
          view={view}
          projects={projects}
          threads={threads}
          chats={chats}
          orchestrations={orchestrations}
          dark={dark}
          onView={(next) => {
            setView(next);
            setViewKey((key) => key + 1);
          }}
          onNewThread={(projectId) => void newThread(projectId)}
          onCloseThread={(projectId, id) => void closeThread(projectId, id)}
          repos={repos}
          cloning={cloning}
          onOpenRepo={(fullName) => void openRepo(fullName)}
          onDeleteSession={(kind, id) => void deleteSession(kind, id)}
          onToggleTheme={toggleTheme}
          onCollapse={() => setSidebarOpen(false)}
        />
      ) : null}

      <main className="relative flex min-w-0 flex-1 flex-col">
        {project ? (
          !sidebarOpen ? (
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="absolute left-2.5 top-[7px] z-20 inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--muted)] transition hover:bg-[var(--hover)] hover:text-[var(--fg)]"
              aria-label="Show sidebar"
              title="Show sidebar"
            >
              <SidebarIcon size={15} />
            </button>
          ) : null
        ) : (
          <header className="flex h-11 shrink-0 items-center gap-2 border-b border-[var(--line)] px-4">
            {!sidebarOpen ? (
              <button type="button" onClick={() => setSidebarOpen(true)} className="rounded-md p-1.5 text-[var(--muted)] hover:bg-[var(--hover)]" aria-label="Show sidebar">
                <SidebarIcon size={16} />
              </button>
            ) : null}
            <span className="truncate text-[13px] font-medium text-[var(--fg)]">
              {title || (view.kind === "chat" ? "Quick chat" : view.kind === "orchestrator" ? "Orchestrator" : "")}
            </span>
          </header>
        )}

        {error ? (
          <button type="button" onClick={() => setError("")} className="mx-auto my-2 rounded-md bg-[var(--err-soft)] px-3 py-1.5 text-[13px] text-[var(--err)]">
            {error}
          </button>
        ) : null}

        {project ? (
          <AxonFrame key={`${project.id}#${agentId}`} project={project} agentId={agentId} dark={dark} sidebarOpen={sidebarOpen} onOpenThread={openThread} />
        ) : view.kind === "chat" ? (
          <ChatView
            key={`c-${viewKey}`}
            sessionId={view.id}
            onSession={(id) => {
              setView((current) => (current.kind === "chat" && !current.id ? { kind: "chat", id } : current));
              void loadChats();
            }}
          />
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

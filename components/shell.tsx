"use client";

import { Trouble } from "./trouble";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, post } from "../lib/api";
import { normalizePalette, PALETTE_KEY, type PaletteId } from "../lib/palettes";
import type { GitHubRepo, Project, SessionSummary, Thread } from "../lib/types";
import { SidebarIcon } from "./icons";
import { AxonFrame } from "./axon-frame";
import { ChatView } from "./chat-view";
import { FilePanel, type OpenFile } from "./file-panel";
import { Sidebar, type View } from "./sidebar";

const THEME_KEY = "standard_llm_appearance_mode_v2";
const VIEW_KEY = "oai_view_v1";
const CHAT_BACKEND_KEY = "oai_chat_backend_v1";
const PROJECT_ORDER_KEY = "oai_project_order_v1";
const PROJECT_USED_KEY = "oai_project_used_v1";

function readProjectUsed(): Record<string, number> {
  try {
    const raw = JSON.parse(localStorage.getItem(PROJECT_USED_KEY) || "{}");
    return raw && typeof raw === "object" ? (raw as Record<string, number>) : {};
  } catch {
    return {};
  }
}

export type ChatBackend = "local" | "clickhouse";

const THREADS_MS = 3500;

const PHONE = 768;
const SIDEBAR = 256;
/** The chat keeps its full reading column; a file sits beside it only when both fit, and over it otherwise. */
const CHAT_MIN = 800;
const FILE_MIN = 420;
const FILE_MAX = 860;

function readProjectOrder(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(PROJECT_ORDER_KEY) || "[]");
    return Array.isArray(raw) ? raw.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function applyProjectOrder(list: Project[], order: string[]): Project[] {
  if (!order.length) return list;
  const rank = new Map(order.map((id, idx) => [id, idx]));
  return [...list].sort((a, b) => {
    const ra = rank.get(a.id);
    const rb = rank.get(b.id);
    if (ra !== undefined && rb !== undefined) return ra - rb;
    if (ra !== undefined) return -1;
    if (rb !== undefined) return 1;
    return 0;
  });
}

const listChats = (backend: ChatBackend) =>
  api<{ sessions: SessionSummary[] }>(`/standard-ui/api/chat/sessions?backend=${backend}`).then((body) => body.sessions);

export function Shell({ oaiVersion = "", oaiBuild = "" }: { oaiVersion?: string; oaiBuild?: string } = {}) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [threads, setThreads] = useState<Record<string, Thread[]>>({});
  const [chats, setChats] = useState<SessionSummary[]>([]);
  const [view, setView] = useState<View | null>(null);
  const [viewKey, setViewKey] = useState(0);
  const [dark, setDark] = useState(false);
  const [palette, setPalette] = useState<PaletteId>("obsidian");
  const [chatBackend, setChatBackend] = useState<ChatBackend>("local");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [file, setFile] = useState<OpenFile | null>(null);
  const [width, setWidth] = useState(0); // 0 until measured
  const foldedForFile = useRef(false);
  const [trouble, setTrouble] = useState<{ title: string; reason: unknown; retry?: () => void } | null>(null);
  const [repos, setRepos] = useState<GitHubRepo[]>([]);
  const [cloning, setCloning] = useState("");
  const [projectUsed, setProjectUsed] = useState<Record<string, number>>({});

  const touchProject = useCallback((projectId: string) => {
    const now = Date.now();
    setProjectUsed((current) => {
      const next = { ...current, [projectId]: now };
      try { localStorage.setItem(PROJECT_USED_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  }, []);

  const loadProjects = useCallback(async () => {
    const body = await api<{ projects: Project[] }>("/standard-ui/api/axon/projects");
    const ordered = applyProjectOrder(body.projects, readProjectOrder());
    setProjects(ordered);
    return ordered;
  }, []);

  const reorderProjects = useCallback((fromId: string, toId: string, position: "before" | "after") => {
    if (fromId === toId) return;
    setProjects((current) => {
      const fromIndex = current.findIndex((p) => p.id === fromId);
      const toIndex = current.findIndex((p) => p.id === toId);
      if (fromIndex < 0 || toIndex < 0) return current;
      const next = [...current];
      const [moved] = next.splice(fromIndex, 1);
      const targetIndex = next.findIndex((p) => p.id === toId);
      const insertAt = position === "after" ? targetIndex + 1 : targetIndex;
      next.splice(insertAt, 0, moved);
      localStorage.setItem(PROJECT_ORDER_KEY, JSON.stringify(next.map((p) => p.id)));
      return next;
    });
  }, []);

  const loadChats = useCallback(
    async (backend: ChatBackend = chatBackend) => {
      try {
        setChats(await listChats(backend));
        setTrouble(null);
      } catch (caught) {
        setChats([]);
        setTrouble({ title: "Your chats didn’t load.", reason: caught, retry: () => void loadChats(backend) });
      }
    },
    [chatBackend],
  );
  const loadThreads = useCallback(
    () => api<{ threads: Record<string, Thread[]> }>("/standard-ui/api/axon/agents").then((body) => setThreads(body.threads), () => undefined),
    [],
  );

  // Threads work on their own, so their state is asked for while the page is visible.
  useEffect(() => {
    void loadThreads();
    const timer = setInterval(() => document.visibilityState === "visible" && void loadThreads(), THREADS_MS);
    return () => clearInterval(timer);
  }, [loadThreads]);

  useEffect(() => {
    setDark(document.documentElement.dataset.colorMode === "dark");
    setPalette(normalizePalette(document.documentElement.dataset.palette || localStorage.getItem(PALETTE_KEY)));
    setProjectUsed(readProjectUsed());
    const savedBackend: ChatBackend = localStorage.getItem(CHAT_BACKEND_KEY) === "clickhouse" ? "clickhouse" : "local";
    setChatBackend(savedBackend);
    void listChats(savedBackend).then(setChats, (caught: Error) => {
      setChats([]);
      setTrouble({ title: "Your chats didn’t load.", reason: caught, retry: () => void loadChats(savedBackend) });
    });
    api<{ repos: GitHubRepo[] }>("/standard-ui/api/github").then((body) => setRepos(body.repos), () => undefined);
    loadProjects()
      .then((list) => {
        const saved = JSON.parse(localStorage.getItem(VIEW_KEY) || "null") as View | null;
        if (saved?.kind === "session" && list.some((project) => project.id === saved.projectId)) setView(saved);
        else if (saved?.kind === "chat" && saved.id) setView(saved);
        else if (list[0]) setView({ kind: "session", projectId: list[0].id });
        else setView({ kind: "chat" });
      })
      .catch((caught: Error) => {
        setTrouble({ title: "Your projects didn’t load.", reason: caught, retry: () => void loadProjects().then(() => setTrouble(null), () => undefined) });
        setView({ kind: "chat" });
      });
  }, [loadProjects]);

  useEffect(() => {
    if (view) localStorage.setItem(VIEW_KEY, JSON.stringify(view));
    if (view?.kind === "session" && view.projectId) touchProject(view.projectId);
  }, [view, touchProject]);

  // The open chat is being read: clear its dot at once instead of at the next refresh.
  useEffect(() => {
    if (view?.kind !== "session") return;
    const { projectId, agentId = "main" } = view;
    if (!threads[projectId]?.some((thread) => thread.id === agentId && thread.status === "done")) return;
    setThreads((current) => ({
      ...current,
      [projectId]: (current[projectId] ?? []).map((thread) => (thread.id === agentId ? { ...thread, status: "idle" as const } : thread)),
    }));
  }, [view, threads]);

  const openThread = useCallback((projectId: string, agentId: string) => setView({ kind: "session", projectId, agentId }), []);

  /** Another Axon on the project, next to the ones already working there. */
  async function newThread(projectId: string) {
    try {
      const { agentId, agents } = await post<{ agentId: string; agents: Thread[] }>("/standard-ui/api/axon/agents", { projectId });
      setThreads((current) => ({ ...current, [projectId]: agents }));
      setTrouble(null);
      openThread(projectId, agentId);
    } catch (caught) {
      setTrouble({ title: "Couldn’t start a new conversation.", reason: caught, retry: () => void newThread(projectId) });
    }
  }

  async function closeThread(projectId: string, agentId: string) {
    if (view?.kind === "session" && view.projectId === projectId && view.agentId === agentId) setView({ kind: "session", projectId });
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
      setTrouble({ title: `Couldn’t open ${fullName.split("/").pop()}.`, reason: caught, retry: () => void openRepo(fullName) });
    } finally {
      setCloning("");
    }
  }

  async function deleteChat(id: string) {
    if (view?.kind === "chat" && view.id === id) {
      setView({ kind: "chat" });
      setViewKey((key) => key + 1);
    }
    await api(`/standard-ui/api/chat/sessions?id=${encodeURIComponent(id)}&backend=${chatBackend}`, { method: "DELETE" }).catch(() => undefined);
    await loadChats(chatBackend);
  }

  function selectChatBackend(next: ChatBackend) {
    if (next === chatBackend) return;
    setTrouble(null);
    setChatBackend(next);
    localStorage.setItem(CHAT_BACKEND_KEY, next);
    if (view?.kind === "chat") {
      setView({ kind: "chat" });
      setViewKey((key) => key + 1);
    }
    void loadChats(next);
  }

  function toggleTheme() {
    const next = dark ? "light" : "dark";
    document.documentElement.dataset.colorMode = next;
    localStorage.setItem(THEME_KEY, next);
    document.cookie = `${THEME_KEY}=${next}; path=/; max-age=31536000`;
    setDark(!dark);
  }

  function selectPalette(next: PaletteId) {
    document.documentElement.dataset.palette = next;
    localStorage.setItem(PALETTE_KEY, next);
    document.cookie = `${PALETTE_KEY}=${next}; path=/; max-age=31536000`;
    setPalette(next);
  }

  useEffect(() => {
    const measure = () => setWidth(window.innerWidth);
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  const phone = width > 0 && width < PHONE;
  const railShown = phone ? drawerOpen : sidebarOpen;
  const showRail = useCallback((open: boolean) => {
    if (window.innerWidth < PHONE) setDrawerOpen(open);
    else {
      foldedForFile.current = false;
      setSidebarOpen(open);
    }
  }, []);

  function openFile(next: OpenFile) {
    setDrawerOpen(false);
    // The sidebar steps aside when that is what lets the file sit beside the chat; it returns on close.
    if (sidebarOpen && width >= CHAT_MIN + FILE_MIN && width - SIDEBAR < CHAT_MIN + FILE_MIN) {
      foldedForFile.current = true;
      setSidebarOpen(false);
    }
    setFile(next);
  }
  const closeFile = useCallback(() => {
    setFile(null);
    if (foldedForFile.current) {
      foldedForFile.current = false;
      setSidebarOpen(true);
    }
  }, []);

  const room = width - (sidebarOpen ? SIDEBAR : 0) - CHAT_MIN;
  const beside = !phone && room >= FILE_MIN;

  // On a phone, Back closes what is on top instead of leaving the app.
  const covered = phone && (drawerOpen || Boolean(file));
  useEffect(() => {
    if (!covered) return;
    let popped = false;
    const onPop = () => {
      popped = true;
      setDrawerOpen(false);
      closeFile();
    };
    window.history.pushState(window.history.state, "");
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      if (!popped) window.history.back();
    };
  }, [covered, closeFile]);

  const project = view?.kind === "session" ? projects.find((item) => item.id === view.projectId) : undefined;
  const open = project ? threads[project.id] ?? [] : [];
  const wanted = (view?.kind === "session" && view.agentId) || "main";
  const agentId = !open.length || open.some((thread) => thread.id === wanted) ? wanted : "main";
  const fileHome = project ? `${project.id}/${agentId}` : "";
  useEffect(() => closeFile, [fileHome, closeFile]);
  const activeThread = open.find((thread) => thread.id === agentId);
  const title = view?.kind === "chat" ? chats.find((item) => item.id === view.id)?.title : "";

  useEffect(() => {
    if (project) {
      const sub = activeThread?.title && activeThread.title !== "New chat" ? ` · ${activeThread.title}` : "";
      document.title = `${project.name}${sub} — OAI`;
    } else if (view?.kind === "chat") {
      document.title = `${title || "New chat"} — OAI`;
    } else {
      document.title = "OAI";
    }
  }, [project, activeThread?.title, view?.kind, title]);

  const notice = trouble ? <Trouble stacked={railShown} title={trouble.title} reason={trouble.reason} onRetry={trouble.retry} onClose={() => setTrouble(null)} /> : null;

  return (
    <div className="app-root relative flex h-dvh overflow-hidden bg-[var(--canvas)]">
      {phone && drawerOpen ? (
        <button type="button" aria-label="Close sidebar" onClick={() => setDrawerOpen(false)} className="fade-in absolute inset-0 z-40 bg-black/45" />
      ) : null}
      {railShown ? (
        <div className={phone ? "drawer absolute inset-y-0 left-0 z-50 flex shadow-[var(--pop-shadow)]" : `flex shrink-0 ${width ? "" : "max-md:hidden"}`}>
        <Sidebar
          oaiVersion={oaiVersion}
          oaiBuild={oaiBuild}
          view={view}
          projects={projects}
          projectUsed={projectUsed}
          threads={threads}
          chats={chats}
          chatBackend={chatBackend}
          onSelectChatBackend={selectChatBackend}
          dark={dark}
          palette={palette}
          onSelectPalette={selectPalette}
          onView={(next) => {
            setView(next);
            setViewKey((key) => key + 1);
            setDrawerOpen(false);
          }}
          onNewThread={(projectId) => {
            setDrawerOpen(false);
            void newThread(projectId);
          }}
          onCloseThread={(projectId, id) => void closeThread(projectId, id)}
          onReorderProjects={reorderProjects}
          repos={repos}
          cloning={cloning}
          onOpenRepo={(fullName) => void openRepo(fullName).then(() => setDrawerOpen(false))}
          onDeleteChat={(id) => void deleteChat(id)}
          onToggleTheme={toggleTheme}
          onCollapse={() => showRail(false)}
          notice={notice}
        />
        </div>
      ) : null}

      <main className="relative flex min-w-0 flex-1 flex-col">
        {project && (phone || !sidebarOpen) ? (
          <button
            type="button"
            onClick={() => showRail(true)}
            className="absolute left-2.5 top-[6px] z-20 inline-flex h-8 w-8 items-center justify-center rounded-[4px] text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--fg)]"
            aria-label="Show sidebar"
            title="Show sidebar"
          >
            <SidebarIcon size={16} />
          </button>
        ) : null}

        {project ? (
          <AxonFrame project={project} agentId={agentId} dark={dark} palette={palette} sidebarOpen={!phone && sidebarOpen} onOpenThread={openThread} onOpenFile={openFile} />
        ) : view?.kind === "chat" ? (
          <ChatView
            key={`c-${chatBackend}-${viewKey}`}
            sessionId={view.id}
            title={title}
            backend={chatBackend}
            sidebarOpen={!phone && sidebarOpen}
            onOpenSidebar={() => showRail(true)}
            onSession={(id) => {
              setView((current) => (current?.kind === "chat" && !current.id ? { kind: "chat", id } : current));
              void loadChats(chatBackend);
            }}
          />
        ) : (
          <div className="flex flex-1 items-center justify-center gap-2 text-[13px] text-[var(--muted)]">
            <span className="text-[var(--fg)]">■</span>
            Loading workspace…
          </div>
        )}
        {notice && !railShown ? <div className="mx-auto w-full max-w-[768px] shrink-0 px-6 pb-3 max-md:px-3">{notice}</div> : null}
      </main>

      {file && project ? (
        <div
          className={beside ? "file-in shrink-0 border-l border-[var(--rail-line,var(--line))]" : "file-over absolute inset-y-0 right-0 z-30 w-full border-l border-[var(--line)] shadow-[var(--pop-shadow)] md:w-[min(640px,80%)]"}
          style={beside ? { width: Math.min(room, FILE_MAX) } : undefined}
        >
          <FilePanel file={file} onClose={closeFile} />
        </div>
      ) : null}
    </div>
  );
}

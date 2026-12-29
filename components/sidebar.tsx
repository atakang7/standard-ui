"use client";

import { useMemo, useState, type ReactNode } from "react";
import { PALETTES, type PaletteId } from "../lib/palettes";
import type { GitHubRepo, Project, SessionSummary, Thread } from "../lib/types";
import { ChatIcon, ChevronIcon, CloseIcon, FolderIcon, MoonIcon, OaiLogo, PlusIcon, SearchIcon, SidebarIcon, SunIcon, TrashIcon } from "./icons";

export type View = { kind: "session"; projectId: string; agentId?: string } | { kind: "chat"; id?: string };

type SidebarProps = {
  oaiVersion?: string;
  oaiBuild?: string;
  view: View | null;
  projects: Project[];
  projectUsed: Record<string, number>;
  repos: GitHubRepo[];
  cloning: string;
  onOpenRepo: (fullName: string) => void;
  threads: Record<string, Thread[]>;
  chats: SessionSummary[];
  chatBackend: "local" | "clickhouse";
  onSelectChatBackend: (backend: "local" | "clickhouse") => void;
  dark: boolean;
  palette: PaletteId;
  onSelectPalette: (palette: PaletteId) => void;
  onView: (view: View) => void;
  onNewThread: (projectId: string) => void;
  onCloseThread: (projectId: string, agentId: string) => void;
  onReorderProjects: (fromId: string, toId: string, position: "before" | "after") => void;
  onDeleteChat: (id: string) => void;
  onToggleTheme: () => void;
  onCollapse: () => void;
  notice?: ReactNode;
};

/** Sidebar grid: icons start at 16px, text at 39px, trailing marks centre in one column. */
const rowBase = "row group mx-2 flex h-[28px] w-[calc(100%-16px)] items-center gap-2 rounded-[8px] px-2 text-left text-[13px]";
const rowIdle = "text-[var(--fg-2)] hover:bg-[var(--hover)] hover:text-[var(--fg)]";
const rowActive = "row-active bg-[var(--active)] text-[var(--fg)] light:font-medium";
const rowAction = "rounded-[6px] p-1 text-[var(--muted)] opacity-0 focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100 hover:bg-[var(--hover)] hover:text-[var(--fg)]";

const samePath = (a: string, b: string) => a.replace(/\\/g, "/").toLowerCase() === b.replace(/\\/g, "/").toLowerCase();
const matches = (project: Project, repo: GitHubRepo) => samePath(project.path, repo.localPath) || project.name.toLowerCase() === repo.name.toLowerCase();

function relativeTime(iso: string) {
  const minutes = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 1440) return `${Math.round(minutes / 60)}h`;
  return `${Math.round(minutes / 1440)}d`;
}

/** Antigravity's row marks: a ring while working, a blue dot when there is something to read. */
function StatusMark({ status }: { status: Thread["status"] }) {
  if (status === "idle") return null;
  const working = status === "working";
  return (
    <span
      title={working ? "Working" : "Ready"}
      role="img"
      aria-label={working ? "Working" : "Ready"}
      className={`ml-1 shrink-0 rounded-full ${working ? "mr-1.5 h-[11px] w-[11px] border-[1.5px] border-[var(--muted)] border-t-transparent" : "mr-2 h-[7px] w-[7px] bg-[var(--signal,var(--accent))]"}`}
    />
  );
}

function SectionLabel({ children }: { children: string }) {
  return <div className="section-label flex h-[26px] items-center px-4 text-[12px] text-[var(--muted)] light:h-2"><span className="light:sr-only">{children}</span></div>;
}

const STALE_PROJECT_MS = 7 * 24 * 60 * 60 * 1000;

export function Sidebar(props: SidebarProps) {
  const { view, projects, projectUsed, threads, repos, cloning } = props;
  const [reposOpen, setReposOpen] = useState(false);
  const [repoQuery, setRepoQuery] = useState("");
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ id: string; pos: "before" | "after" } | null>(null);
  const [themeOpen, setThemeOpen] = useState(false);
  const activePalette = PALETTES.find((p) => p.id === props.palette) ?? PALETTES[0];

  const activeProject = view?.kind === "session" ? view.projectId : "";

  const { activeProjects, hiddenProjects } = useMemo(() => {
    const cutoff = Date.now() - STALE_PROJECT_MS;
    const active: Project[] = [];
    const hidden: Project[] = [];
    for (const p of projects) {
      const serverMs = p.lastUsedAt ? Date.parse(p.lastUsedAt) || 0 : 0;
      const clientMs = projectUsed[p.id] || 0;
      const lastMs = Math.max(serverMs, clientMs);
      const hasBusy = (threads[p.id] ?? []).some((t) => t.busy || t.status === "working");
      if (p.id === activeProject || hasBusy || lastMs >= cutoff) active.push(p);
      else hidden.push(p);
    }
    return { activeProjects: active, hiddenProjects: hidden };
  }, [projects, projectUsed, threads, activeProject]);

  const remoteRepos = useMemo(
    () => repos.filter((repo) => !projects.some((project) => matches(project, repo))),
    [projects, repos],
  );

  const filteredHidden = useMemo(() => {
    const q = repoQuery.trim().toLowerCase();
    if (!q) return hiddenProjects;
    return hiddenProjects.filter((p) => p.name.toLowerCase().includes(q) || p.path.toLowerCase().includes(q));
  }, [hiddenProjects, repoQuery]);

  const filteredRepos = useMemo(() => {
    const q = repoQuery.trim().toLowerCase();
    if (!q) return remoteRepos;
    return remoteRepos.filter((r) => r.name.toLowerCase().includes(q) || r.fullName.toLowerCase().includes(q));
  }, [remoteRepos, repoQuery]);

  const collapsedCount = hiddenProjects.length + remoteRepos.length;

  const inChatView = view?.kind === "chat";

  return (
    <aside className="rail flex h-full w-[256px] shrink-0 flex-col max-md:w-[min(300px,84vw)] border-r border-[var(--rail-line,var(--line))] bg-[var(--rail)]">
      <div className="flex h-[44px] items-center justify-between pl-4 pr-2.5">
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <span className="inline-flex items-center gap-[5px] text-[14px] font-medium text-[var(--fg)]">
            <OaiLogo size={18} className="shrink-0 text-[var(--accent)]" />
            <span>OAI</span>
          </span>
          {props.oaiVersion ? (
            <span
              className="text-[11px] text-[var(--subtle)] tabular-nums light:hidden"
              title={props.oaiBuild ? `OAI ${props.oaiVersion} · build ${props.oaiBuild}` : `OAI ${props.oaiVersion}`}
            >
              {props.oaiVersion}
            </span>
          ) : null}
        </span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={props.onCollapse}
            className="quiet inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-[var(--fg-2)] hover:bg-[var(--hover)] hover:text-[var(--fg)]"
            aria-label="Hide sidebar"
            title="Hide sidebar"
          >
            <SidebarIcon size={17} />
          </button>
        </div>
      </div>

      <button
        type="button"
        onClick={() => props.onView({ kind: "chat" })}
        className={`new-btn mx-2 mb-1 flex h-[30px] shrink-0 items-center gap-2 rounded-[8px] border border-[var(--line)] px-[7px] text-left text-[13px] text-[var(--fg)] light:border-transparent light:font-medium ${inChatView && !view?.id ? "bg-[var(--raised)]" : "bg-[color-mix(in_srgb,var(--raised)_65%,transparent)] hover:bg-[var(--raised)] light:bg-transparent light:hover:bg-[var(--hover)]"}`}
        title="New OpenRouter chat"
      >
        <PlusIcon size={15} />
        New Conversation
      </button>

      <div className="min-h-0 flex-1 overflow-y-auto pb-2">
        <SectionLabel>Projects</SectionLabel>
        {/* Active projects (used within 7 days) — drag or Alt+↑/↓ to arrange */}
        <div className="flex flex-col">
          {activeProjects.map((project, index) => {
            const list = threads[project.id] ?? [];
            const isActive = project.id === activeProject;
            const current = isActive && view?.kind === "session" ? view.agentId || "main" : "";
            const nested = list.length > 0;
            const isDragging = draggingId === project.id;
            const dropBefore = dropTarget?.id === project.id && dropTarget.pos === "before";
            const dropAfter = dropTarget?.id === project.id && dropTarget.pos === "after";

            return (
              <div
                key={project.id}
                draggable
                onDragStart={(e) => {
                  setDraggingId(project.id);
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", project.id);
                }}
                onDragOver={(e) => {
                  if (!draggingId || draggingId === project.id) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  const rect = e.currentTarget.getBoundingClientRect();
                  const pos = e.clientY < rect.top + rect.height / 2 ? "before" : "after";
                  setDropTarget((prev) => (prev?.id === project.id && prev.pos === pos ? prev : { id: project.id, pos }));
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    setDropTarget((prev) => (prev?.id === project.id ? null : prev));
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const fromId = draggingId || e.dataTransfer.getData("text/plain");
                  if (fromId && fromId !== project.id && dropTarget?.id === project.id) {
                    props.onReorderProjects(fromId, project.id, dropTarget.pos);
                  }
                  setDraggingId(null);
                  setDropTarget(null);
                }}
                onDragEnd={() => {
                  setDraggingId(null);
                  setDropTarget(null);
                }}
                className={`flex flex-col ${isDragging ? "opacity-40" : ""} ${dropBefore ? "border-t-2 border-t-[var(--fg)]" : ""} ${dropAfter ? "border-b-2 border-b-[var(--fg)]" : ""}`}
              >
                <div className={`${rowBase} ${isActive && !nested ? rowActive : rowIdle} row-project cursor-grab pr-1.5 active:cursor-grabbing`}>
                  <FolderIcon size={15} className="shrink-0 text-[var(--muted)]" />
                  <button
                    type="button"
                    className="min-w-0 flex-1 truncate text-left"
                    title={`${project.path} · Drag or Alt+↑/↓ to arrange`}
                    onClick={() => props.onView({ kind: "session", projectId: project.id })}
                    onKeyDown={(e) => {
                      if (e.altKey && e.key === "ArrowUp" && index > 0) {
                        e.preventDefault();
                        props.onReorderProjects(project.id, activeProjects[index - 1].id, "before");
                      } else if (e.altKey && e.key === "ArrowDown" && index < activeProjects.length - 1) {
                        e.preventDefault();
                        props.onReorderProjects(project.id, activeProjects[index + 1].id, "after");
                      }
                    }}
                  >
                    {project.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => props.onNewThread(project.id)}
                    title={`New parallel Axon session in ${project.name}`}
                    className={rowAction}
                    aria-label={`New parallel Axon session in ${project.name}`}
                  >
                    <PlusIcon size={15} />
                  </button>
                </div>

                {nested ? (
                  <div className="flex flex-col">
                    {list.map((thread) => (
                      <div key={thread.id} className={`${rowBase} ${thread.id === current ? rowActive : rowIdle} pl-[31px] pr-1.5`}>
                        <button
                          type="button"
                          title={thread.title}
                          className="min-w-0 flex-1 truncate text-left"
                          onClick={() => props.onView({ kind: "session", projectId: project.id, agentId: thread.id })}
                        >
                          {thread.title}
                        </button>
                        {thread.id === "main" ? null : (
                          <button
                            type="button"
                            onClick={() => props.onCloseThread(project.id, thread.id)}
                            title={thread.busy ? "Stop and close parallel session" : "Close parallel session"}
                            className={`${rowAction} hover:text-[var(--err)]`}
                            aria-label={`Close ${thread.title}`}
                          >
                            <CloseIcon size={14} />
                          </button>
                        )}
                        <StatusMark status={thread.status} />
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        {/* OpenRouter chats */}
        {props.chats.length > 0 ? (
          <div className="mt-2 flex flex-col">
            <SectionLabel>Conversations</SectionLabel>
            {props.chats.slice(0, 14).map((item) => (
              <div key={item.id} className={`${rowBase} ${view?.kind === "chat" && view.id === item.id ? rowActive : rowIdle} pr-1.5`}>
                <ChatIcon size={15} className="shrink-0 text-[var(--muted)]" />
                <button type="button" title={item.title} className="min-w-0 flex-1 truncate text-left" onClick={() => props.onView({ kind: "chat", id: item.id })}>
                  {item.title}
                </button>
                <button type="button" onClick={() => props.onDeleteChat(item.id)} className={`${rowAction} hover:text-[var(--err)]`} aria-label={`Delete ${item.title}`}>
                  <TrashIcon size={14} />
                </button>
              </div>
            ))}
          </div>
        ) : null}

        {/* Inactive (>7d) projects + Remote repos (collapsed behind a single compact trigger) */}
        {collapsedCount > 0 ? (
          <div className="mt-2">
            <button
              type="button"
              onClick={() => setReposOpen((open) => !open)}
              className={`${rowBase} pr-2.5 text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--fg)]`}
              aria-expanded={reposOpen}
              title={hiddenProjects.length ? `${hiddenProjects.length} inactive projects (>7d) · ${remoteRepos.length} GitHub repos` : "Clone a GitHub repository"}
            >
              <FolderIcon size={15} className="shrink-0" />
              <span>More projects</span>
              <span className="ml-auto text-[11.5px] text-[var(--subtle)] tabular-nums light:hidden">{collapsedCount}</span>
              <ChevronIcon size={14} className={`shrink-0 light:ml-auto ${reposOpen ? "" : "-rotate-90"}`} />
            </button>

            {reposOpen ? (
              <div className="mt-1 flex flex-col">
                <div className="mx-2 mb-1 flex items-center gap-2 rounded-[8px] border border-[var(--line)] bg-[var(--raised)] px-[7px]">
                  <SearchIcon size={15} className="shrink-0 text-[var(--subtle)]" />
                  <input
                    value={repoQuery}
                    onChange={(e) => setRepoQuery(e.target.value)}
                    placeholder="Filter…"
                    className="h-7 min-w-0 flex-1 bg-transparent text-[12.5px] text-[var(--fg)] placeholder:text-[var(--subtle)]"
                  />
                </div>
                {filteredHidden.map((project) => (
                  <button
                    key={project.id}
                    type="button"
                    onClick={() => props.onView({ kind: "session", projectId: project.id })}
                    title={`${project.path} (unused for >7d)`}
                    className={`${rowBase} ${rowIdle} text-[var(--fg-2)]`}
                  >
                    <FolderIcon size={15} className="shrink-0 text-[var(--muted)]" />
                    <span className="min-w-0 flex-1 truncate">{project.name}</span>
                    {project.lastUsedAt ? (
                      <span className="text-[11.5px] text-[var(--subtle)] tabular-nums">
                        {relativeTime(project.lastUsedAt)}
                      </span>
                    ) : null}
                  </button>
                ))}
                {filteredRepos.slice(0, 40).map((repo) => {
                  const busy = cloning === repo.fullName;
                  return (
                    <button
                      key={repo.fullName}
                      type="button"
                      disabled={Boolean(cloning)}
                      onClick={() => props.onOpenRepo(repo.fullName)}
                      title={repo.description || repo.fullName}
                      className={`${rowBase} ${rowIdle} text-[var(--muted)]`}
                    >
                      <FolderIcon size={15} className="shrink-0 text-[var(--muted)]" />
                      <span className="min-w-0 flex-1 truncate">{repo.name}</span>
                      <span className="text-[11.5px] text-[var(--subtle)] tabular-nums">
                        {busy ? "cloning" : relativeTime(repo.pushedAt)}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {props.notice ? <div className="shrink-0 px-2 pb-1.5">{props.notice}</div> : null}
      <div className="rail-foot flex h-[44px] items-center gap-1 pl-4 pr-3">
        <div className="flex items-center rounded-[8px] bg-[var(--hover)] p-0.5 text-[11.5px]">
          <button
            type="button"
            onClick={() => props.onSelectChatBackend("local")}
            className={`rounded-[6px] px-2 py-0.5 ${props.chatBackend === "local" ? "bg-[var(--raised)] text-[var(--fg)]" : "text-[var(--muted)] hover:text-[var(--fg)]"}`}
            title="Local chat storage (default)"
          >
            Local
          </button>
          <button
            type="button"
            onClick={() => props.onSelectChatBackend("clickhouse")}
            className={`rounded-[6px] px-2 py-0.5 ${props.chatBackend === "clickhouse" ? "bg-[var(--raised)] text-[var(--fg)]" : "text-[var(--muted)] hover:text-[var(--fg)]"}`}
            title="ClickHouse chat storage"
          >
            CH
          </button>
        </div>

        <div className="relative ml-auto">
          <button
            type="button"
            onClick={() => setThemeOpen((v) => !v)}
            className="inline-flex h-7 items-center gap-1.5 rounded-[8px] px-2 text-[12px] text-[var(--fg-2)] hover:bg-[var(--hover)] hover:text-[var(--fg)]"
            aria-label="Choose theme"
            aria-expanded={themeOpen}
            title={`Theme: ${activePalette.name} — ${activePalette.tagline}`}
          >
            <span className="inline-flex items-center gap-0.5">
              <span className="h-2.5 w-2.5 rounded-[2px] border border-white/15" style={{ backgroundColor: activePalette.swatches[1] }} />
              <span className="h-2.5 w-2.5 rounded-[2px] border border-white/15" style={{ backgroundColor: activePalette.swatches[2] }} />
            </span>
            <span className="max-w-[84px] truncate light:sr-only">{activePalette.name}</span>
          </button>

          {themeOpen ? (
            <div
              role="menu"
              aria-label="Theme showcase"
              className="absolute bottom-9 left-1/2 z-50 w-[232px] -translate-x-1/2 rounded-[12px] border border-[var(--line-strong)] bg-[var(--raised)] p-1.5 shadow-[var(--pop-shadow)]"
            >
              <div className="grid grid-cols-1 gap-0.5">
                {PALETTES.map((p) => {
                  const active = props.palette === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={active}
                      onClick={() => {
                        props.onSelectPalette(p.id);
                        setThemeOpen(false);
                      }}
                      className={`flex items-center justify-between gap-2 rounded-[8px] px-2 py-1.5 text-left ${active ? "bg-[var(--accent-soft)] text-[var(--fg)]" : "text-[var(--fg-2)] hover:bg-[var(--hover)] hover:text-[var(--fg)]"}`}
                    >
                      <span className="min-w-0">
                        <span className="block text-[12px] font-semibold leading-tight">{p.name}</span>
                        <span className="block truncate text-[10px] text-[var(--muted)]">{p.tagline}</span>
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-[3px] border border-white/10 bg-black/25 p-0.5">
                        <span className="h-3 w-3 rounded-[2px]" style={{ backgroundColor: p.swatches[0] }} />
                        <span className="h-3 w-3 rounded-[2px]" style={{ backgroundColor: p.swatches[1] }} />
                        <span className="h-3 w-3 rounded-[2px]" style={{ backgroundColor: p.swatches[2] }} />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>

        <button
          type="button"
          onClick={props.onToggleTheme}
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] text-[var(--fg-2)] hover:bg-[var(--hover)] hover:text-[var(--fg)]"
          aria-label="Toggle theme"
          title={props.dark ? "Switch to light theme" : "Switch to dark theme"}
        >
          {props.dark ? <SunIcon size={16} /> : <MoonIcon size={16} />}
        </button>
      </div>
    </aside>
  );
}

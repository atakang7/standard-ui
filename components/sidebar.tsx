"use client";

import { useMemo, useState } from "react";
import { PALETTES, type PaletteId } from "../lib/palettes";
import type { GitHubRepo, Project, SessionSummary, Thread } from "../lib/types";
import { ChevronIcon, CloseIcon, FolderIcon, MoonIcon, OaiLogo, PlusIcon, SearchIcon, SidebarIcon, SunIcon, TrashIcon } from "./icons";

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
};

const rowBase = "group mx-2 flex h-[32px] w-[calc(100%-16px)] items-center gap-2 rounded-[9px] px-2.5 text-left text-[13.5px]";
const rowIdle = "text-[var(--fg-2)] opacity-70 hover:opacity-100 hover:bg-[var(--hover)] hover:text-[var(--fg)] hover:shadow-[var(--spec-top)] active:shadow-[var(--press-inset)]";
const rowActive = "bg-[var(--active)] text-[var(--fg)] font-semibold opacity-100 shadow-[var(--spec-top-strong)]";
const rowAction = "rounded-[6px] p-1 text-[var(--muted)] opacity-0 focus-visible:opacity-100 group-hover:opacity-100 hover:bg-[var(--hover)] hover:text-[var(--fg)]";

const samePath = (a: string, b: string) => a.replace(/\\/g, "/").toLowerCase() === b.replace(/\\/g, "/").toLowerCase();
const matches = (project: Project, repo: GitHubRepo) => samePath(project.path, repo.localPath) || project.name.toLowerCase() === repo.name.toLowerCase();

function relativeTime(iso: string) {
  const minutes = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 1440) return `${Math.round(minutes / 60)}h`;
  return `${Math.round(minutes / 1440)}d`;
}

const THREAD_STATE = {
  working: { dot: "bg-[#f0b849]", label: "Working" },
  done: { dot: "bg-[var(--ok)]", label: "Ready" },
  idle: { dot: "bg-[var(--line-strong)]", label: "Idle" },
};

function StatusDot({ status }: { status: Thread["status"] }) {
  const { dot, label } = THREAD_STATE[status];
  return <span title={label} role="img" aria-label={label} className={`h-[8px] w-[8px] shrink-0 rounded-[2px] ${dot}`} />;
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
    <aside className="flex h-full w-[248px] shrink-0 flex-col border-r border-[var(--line)] bg-[var(--rail)]">
      <div className="flex h-[44px] items-center justify-between border-b border-[var(--line)] px-3.5">
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 text-[16px] font-bold tracking-[-0.04em] text-[var(--fg)] uppercase">
            <OaiLogo size={20} className="shrink-0 text-[var(--accent)]" />
            <span>OAI</span>
          </span>
          {props.oaiVersion ? (
            <span
              className="rounded-[3px] border border-[var(--line)] bg-[var(--canvas)] px-1 py-px font-[family-name:var(--font-code)] text-[10px] font-medium leading-tight text-[var(--muted)] tabular-nums"
              title={props.oaiBuild ? `OAI ${props.oaiVersion} · build ${props.oaiBuild}` : `OAI ${props.oaiVersion}`}
            >
              {props.oaiVersion}
            </span>
          ) : null}
        </span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => props.onView({ kind: "chat" })}
            className={`inline-flex h-8 w-8 items-center justify-center ${inChatView && !view?.id ? "bg-[var(--active)] text-[var(--fg)]" : "text-[var(--fg-2)] hover:bg-[var(--hover)] hover:text-[var(--fg)]"}`}
            aria-label="New OpenRouter chat"
            title="New OpenRouter chat"
          >
            <PlusIcon size={17} />
          </button>
          <button
            type="button"
            onClick={props.onCollapse}
            className="inline-flex h-8 w-8 items-center justify-center text-[var(--fg-2)] hover:bg-[var(--hover)] hover:text-[var(--fg)]"
            aria-label="Hide sidebar"
            title="Hide sidebar"
          >
            <SidebarIcon size={17} />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto py-1.5">
        {/* Active projects (used within 7 days) — drag or Alt+↑/↓ to arrange */}
        <div className="flex flex-col">
          {activeProjects.map((project, index) => {
            const list = threads[project.id] ?? [];
            const isActive = project.id === activeProject;
            const current = isActive && view?.kind === "session" ? view.agentId || "main" : "";
            const several = list.length > 1;
            const primary = list[0];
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
                <div className={`${rowBase} ${isActive && !several ? rowActive : rowIdle} cursor-grab pr-1.5 active:cursor-grabbing`}>
                  <span className="flex w-[16px] shrink-0 justify-center">
                    {several ? <FolderIcon size={15} className="text-[var(--fg-2)]" /> : <StatusDot status={primary?.status ?? "idle"} />}
                  </span>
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

                {several ? (
                  <div className="ml-3.5 flex flex-col border-l border-[var(--line)] pl-2">
                    {list.map((thread) => (
                      <div key={thread.id} className={`${rowBase} h-[27px] ${thread.id === current ? rowActive : rowIdle} pr-1.5 text-[12.5px]`}>
                        <StatusDot status={thread.status} />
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
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        {/* OpenRouter Chats (separated by a clean hairline, no label) */}
        {props.chats.length > 0 ? (
          <div className="mt-1.5 flex flex-col border-t border-[var(--line)] pt-1.5">
            {props.chats.slice(0, 14).map((item) => (
              <div key={item.id} className={`${rowBase} h-[28px] ${view?.kind === "chat" && view.id === item.id ? rowActive : rowIdle} pr-1.5 text-[13px]`}>
                <span className="flex w-[16px] shrink-0 justify-center text-[11px] font-bold text-[var(--muted)]">◆</span>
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
          <div className="mt-1.5 border-t border-[var(--line)] pt-1.5">
            <button
              type="button"
              onClick={() => setReposOpen((open) => !open)}
              className="flex h-[28px] w-full items-center gap-2 px-3 text-left text-[12.5px] text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--fg)]"
              aria-expanded={reposOpen}
              title={hiddenProjects.length ? `${hiddenProjects.length} inactive projects (>7d) · ${remoteRepos.length} GitHub repos` : "Clone a GitHub repository"}
            >
              <ChevronIcon size={14} className={reposOpen ? "" : "-rotate-90"} />
              <FolderIcon size={15} className="shrink-0" />
              <span className="font-[family-name:var(--font-code)] text-[11.5px] tabular-nums">{collapsedCount}</span>
            </button>

            {reposOpen ? (
              <div className="mt-1 flex flex-col">
                <div className="mx-2.5 mb-1 flex items-center gap-1.5 rounded-[4px] border border-[var(--line-strong)] bg-[var(--canvas)] px-2">
                  <SearchIcon size={12} className="shrink-0 text-[var(--subtle)]" />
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
                    className={`${rowBase} h-[27px] ${rowIdle} text-[12.5px] text-[var(--fg-2)]`}
                  >
                    <StatusDot status="idle" />
                    <span className="min-w-0 flex-1 truncate">{project.name}</span>
                    {project.lastUsedAt ? (
                      <span className="font-[family-name:var(--font-code)] text-[11px] text-[var(--subtle)] tabular-nums">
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
                      className={`${rowBase} h-[27px] ${rowIdle} text-[12.5px] text-[var(--muted)]`}
                    >
                      <FolderIcon size={14} className="shrink-0 text-[var(--muted)]" />
                      <span className="min-w-0 flex-1 truncate">{repo.name}</span>
                      <span className="font-[family-name:var(--font-code)] text-[11px] text-[var(--subtle)] tabular-nums">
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

      <div className="flex h-[38px] items-center justify-between gap-2 border-t border-[var(--line)] px-2.5">
        <div className="flex items-center rounded-[5px] border border-[var(--line-strong)] bg-[var(--canvas)] p-0.5 font-[family-name:var(--font-code)] text-[10.5px]">
          <button
            type="button"
            onClick={() => props.onSelectChatBackend("local")}
            className={`rounded-[3px] px-1.5 py-0.5 ${props.chatBackend === "local" ? "bg-[var(--accent)] font-semibold text-[var(--accent-fg)]" : "text-[var(--muted)] hover:text-[var(--fg)]"}`}
            title="Local chat storage (default)"
          >
            Local
          </button>
          <button
            type="button"
            onClick={() => props.onSelectChatBackend("clickhouse")}
            className={`rounded-[3px] px-1.5 py-0.5 ${props.chatBackend === "clickhouse" ? "bg-[var(--accent)] font-semibold text-[var(--accent-fg)]" : "text-[var(--muted)] hover:text-[var(--fg)]"}`}
            title="ClickHouse chat storage"
          >
            CH
          </button>
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => setThemeOpen((v) => !v)}
            className="inline-flex h-7 items-center gap-1.5 rounded-[4px] border border-[var(--line-strong)] bg-[var(--canvas)] px-2 text-[11px] font-semibold text-[var(--fg-2)] hover:border-[var(--accent)] hover:text-[var(--fg)]"
            aria-label="Choose theme"
            aria-expanded={themeOpen}
            title={`Theme: ${activePalette.name} — ${activePalette.tagline}`}
          >
            <span className="inline-flex items-center gap-0.5">
              <span className="h-2.5 w-2.5 rounded-[2px] border border-white/15" style={{ backgroundColor: activePalette.swatches[1] }} />
              <span className="h-2.5 w-2.5 rounded-[2px] border border-white/15" style={{ backgroundColor: activePalette.swatches[2] }} />
            </span>
            <span className="max-w-[68px] truncate">{activePalette.name}</span>
          </button>

          {themeOpen ? (
            <div
              role="menu"
              aria-label="Theme showcase"
              className="absolute bottom-9 left-1/2 z-50 w-[232px] -translate-x-1/2 rounded-[6px] border border-[var(--line-strong)] bg-[var(--raised)] p-1.5 shadow-[var(--pop-shadow)]"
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
                      className={`flex items-center justify-between gap-2 rounded-[4px] px-2 py-1.5 text-left ${active ? "bg-[var(--accent-soft)] text-[var(--fg)]" : "text-[var(--fg-2)] hover:bg-[var(--hover)] hover:text-[var(--fg)]"}`}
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
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] text-[var(--fg-2)] hover:bg-[var(--hover)] hover:text-[var(--fg)]"
          aria-label="Toggle theme"
          title={props.dark ? "Switch to light theme" : "Switch to dark theme"}
        >
          {props.dark ? <SunIcon size={16} /> : <MoonIcon size={16} />}
        </button>
      </div>
    </aside>
  );
}

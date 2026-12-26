"use client";

import { useMemo, useState } from "react";
import type { GitHubRepo, Project, SessionSummary, Thread } from "../lib/types";
import { ChevronIcon, CloseIcon, FolderIcon, MoonIcon, NetworkIcon, PlusIcon, SearchIcon, SidebarIcon, SunIcon, TrashIcon } from "./icons";

export type View = { kind: "session"; projectId: string; agentId?: string } | { kind: "chat"; id?: string } | { kind: "orchestrator"; id?: string };

type SidebarProps = {
  view: View;
  projects: Project[];
  repos: GitHubRepo[];
  cloning: string;
  onOpenRepo: (fullName: string) => void;
  threads: Record<string, Thread[]>;
  chats: SessionSummary[];
  orchestrations: SessionSummary[];
  dark: boolean;
  onView: (view: View) => void;
  onNewThread: (projectId: string) => void;
  onCloseThread: (projectId: string, agentId: string) => void;
  onDeleteSession: (kind: "chat" | "orchestrator", id: string) => void;
  onToggleTheme: () => void;
  onCollapse: () => void;
};

const rowBase = "group flex h-8 w-full items-center gap-2 border-l-2 border-transparent px-2.5 text-left text-[13px] transition-colors";
const rowIdle = "text-[var(--fg-2)] hover:bg-[var(--hover)] hover:text-[var(--fg)]";
const rowActive = "border-l-[var(--fg)] bg-[var(--active)] text-[var(--fg)] font-medium";
const rowAction = "p-1 text-[var(--muted)] opacity-0 transition focus-visible:opacity-100 group-hover:opacity-100 hover:bg-[var(--hover)] hover:text-[var(--fg)]";

const samePath = (a: string, b: string) => a.replace(/\\/g, "/").toLowerCase() === b.replace(/\\/g, "/").toLowerCase();
const matches = (project: Project, repo: GitHubRepo) => samePath(project.path, repo.localPath) || project.name.toLowerCase() === repo.name.toLowerCase();

function relativeTime(iso: string) {
  const minutes = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 1440) return `${Math.round(minutes / 60)}h`;
  return `${Math.round(minutes / 1440)}d`;
}

const THREAD_STATE = {
  working: { dot: "bg-[#f0b849] pulse", label: "Working" },
  done: { dot: "bg-[var(--ok)]", label: "Ready" },
  idle: { dot: "bg-[var(--line-strong)]", label: "Idle" },
};

function StatusDot({ status }: { status: Thread["status"] }) {
  const { dot, label } = THREAD_STATE[status];
  return <span title={label} role="img" aria-label={label} className={`h-[6px] w-[6px] shrink-0 ${dot}`} />;
}

export function Sidebar(props: SidebarProps) {
  const { view, projects, threads, repos, cloning } = props;
  const [reposOpen, setReposOpen] = useState(false);
  const [repoQuery, setRepoQuery] = useState("");
  const [otherOpen, setOtherOpen] = useState(false);

  const activeProject = view.kind === "session" ? view.projectId : "";

  const remoteRepos = useMemo(
    () => repos.filter((repo) => !projects.some((project) => matches(project, repo))),
    [projects, repos],
  );

  const filteredRepos = useMemo(() => {
    const q = repoQuery.trim().toLowerCase();
    if (!q) return remoteRepos;
    return remoteRepos.filter((r) => r.name.toLowerCase().includes(q) || r.fullName.toLowerCase().includes(q));
  }, [remoteRepos, repoQuery]);

  const hasOtherSessions = props.chats.length > 0 || props.orchestrations.length > 0;
  const inOtherView = view.kind === "chat" || view.kind === "orchestrator";

  return (
    <aside className="flex h-full w-[244px] shrink-0 flex-col border-r border-[var(--line)] bg-[var(--rail)]">
      <div className="flex h-[42px] items-center justify-between border-b border-[var(--line)] px-3.5">
        <span className="font-[family-name:var(--font-code)] text-[12px] font-semibold tracking-[0.08em] text-[var(--fg)] uppercase">Axon</span>
        <button
          type="button"
          onClick={props.onCollapse}
          className="inline-flex h-7 w-7 items-center justify-center text-[var(--muted)] transition hover:bg-[var(--hover)] hover:text-[var(--fg)]"
          aria-label="Hide sidebar"
          title="Hide sidebar"
        >
          <SidebarIcon size={15} />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-0 pb-3">
        <div className="flex h-7 items-center justify-between px-3.5 pt-2 text-[10.5px] font-semibold tracking-[0.08em] text-[var(--subtle)] uppercase">
          <span>Projects</span>
          <span className="font-[family-name:var(--font-code)] font-normal tabular-nums">{projects.length}</span>
        </div>

        <div className="mt-0.5 flex flex-col gap-0.5">
          {projects.map((project) => {
            const list = threads[project.id] ?? [];
            const isActive = project.id === activeProject;
            const current = isActive && view.kind === "session" ? view.agentId || "main" : "";
            const several = list.length > 1;
            const primary = list[0];

            return (
              <div key={project.id} className="flex flex-col gap-0.5">
                <div className={`${rowBase} ${isActive && !several ? rowActive : rowIdle} pr-1`}>
                  <span className="flex w-[14px] shrink-0 justify-center">
                    {several ? <FolderIcon size={13} className="text-[var(--muted)]" /> : <StatusDot status={primary?.status ?? "idle"} />}
                  </span>
                  <button
                    type="button"
                    className="min-w-0 flex-1 truncate text-left"
                    title={project.path}
                    onClick={() => props.onView({ kind: "session", projectId: project.id })}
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
                    <PlusIcon size={13} />
                  </button>
                </div>

                {several ? (
                  <div className="ml-3.5 flex flex-col gap-0.5 border-l border-[var(--line)] pl-2">
                    {list.map((thread) => (
                      <div key={thread.id} className={`${rowBase} h-7 ${thread.id === current ? rowActive : rowIdle} pr-1 text-[12.5px]`}>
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
                            <CloseIcon size={12} />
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

        {remoteRepos.length > 0 ? (
          <div className="mt-4 border-t border-[var(--line)] pt-2">
            <button
              type="button"
              onClick={() => setReposOpen((open) => !open)}
              className="flex h-7 w-full items-center gap-1.5 px-3 text-left text-[11px] font-semibold tracking-[0.06em] text-[var(--muted)] uppercase transition hover:bg-[var(--hover)] hover:text-[var(--fg)]"
              aria-expanded={reposOpen}
            >
              <ChevronIcon size={12} className={`transition-transform ${reposOpen ? "" : "-rotate-90"}`} />
              <span className="flex-1">GitHub repos</span>
              <span className="font-[family-name:var(--font-code)] text-[11px] font-normal text-[var(--subtle)] tabular-nums">{remoteRepos.length}</span>
            </button>

            {reposOpen ? (
              <div className="mt-1.5 flex flex-col gap-1">
                <div className="mx-2.5 flex items-center gap-1.5 border border-[var(--line-strong)] bg-[var(--canvas)] px-2">
                  <SearchIcon size={12} className="shrink-0 text-[var(--subtle)]" />
                  <input
                    value={repoQuery}
                    onChange={(e) => setRepoQuery(e.target.value)}
                    placeholder="Filter repos…"
                    className="h-7 min-w-0 flex-1 bg-transparent text-[12px] text-[var(--fg)] placeholder:text-[var(--subtle)]"
                  />
                </div>
                <div className="flex flex-col gap-0.5">
                  {filteredRepos.slice(0, 40).map((repo) => {
                    const busy = cloning === repo.fullName;
                    return (
                      <button
                        key={repo.fullName}
                        type="button"
                        disabled={Boolean(cloning)}
                        onClick={() => props.onOpenRepo(repo.fullName)}
                        title={repo.description || repo.fullName}
                        className={`${rowBase} h-7 ${rowIdle} text-[12.5px] text-[var(--muted)]`}
                      >
                        <FolderIcon size={12} className="shrink-0 text-[var(--subtle)]" />
                        <span className="min-w-0 flex-1 truncate">{repo.name}</span>
                        <span className={`text-[11px] text-[var(--subtle)] tabular-nums ${busy ? "pulse" : ""}`}>
                          {busy ? "cloning" : relativeTime(repo.pushedAt)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {(otherOpen || inOtherView) && hasOtherSessions ? (
          <div className="mt-4 border-t border-[var(--line)] pt-2">
            <div className="flex h-6 items-center px-2 text-[11px] font-medium tracking-wide text-[var(--subtle)] uppercase">
              Other chats
            </div>
            <div className="mt-0.5 flex flex-col gap-0.5">
              {props.chats.slice(0, 8).map((item) => (
                <div key={item.id} className={`${rowBase} h-7 ${view.kind === "chat" && view.id === item.id ? rowActive : rowIdle} pr-1 text-[12.5px]`}>
                  <button type="button" title={item.title} className="min-w-0 flex-1 truncate text-left" onClick={() => props.onView({ kind: "chat", id: item.id })}>
                    {item.title}
                  </button>
                  <button type="button" onClick={() => props.onDeleteSession("chat", item.id)} className={`${rowAction} hover:text-[var(--err)]`} aria-label={`Delete ${item.title}`}>
                    <TrashIcon size={12} />
                  </button>
                </div>
              ))}
              {props.orchestrations.slice(0, 6).map((item) => (
                <div key={item.id} className={`${rowBase} h-7 ${view.kind === "orchestrator" && view.id === item.id ? rowActive : rowIdle} pr-1 text-[12.5px]`}>
                  <button type="button" title={item.title} className="min-w-0 flex-1 truncate text-left" onClick={() => props.onView({ kind: "orchestrator", id: item.id })}>
                    {item.title}
                  </button>
                  <button type="button" onClick={() => props.onDeleteSession("orchestrator", item.id)} className={`${rowAction} hover:text-[var(--err)]`} aria-label={`Delete ${item.title}`}>
                    <TrashIcon size={12} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      <div className="flex h-10 items-center justify-between border-t border-[var(--line)] px-2">
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => {
              setOtherOpen(true);
              props.onView({ kind: "chat" });
            }}
            className={`inline-flex h-7 items-center gap-1.5 px-2 text-[12px] transition ${view.kind === "chat" ? "bg-[var(--active)] text-[var(--fg)]" : "text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--fg)]"}`}
            title="Quick chat (no project)"
          >
            <PlusIcon size={13} />
            <span>Chat</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setOtherOpen(true);
              props.onView({ kind: "orchestrator" });
            }}
            className={`inline-flex h-7 w-7 items-center justify-center transition ${view.kind === "orchestrator" ? "bg-[var(--active)] text-[var(--fg)]" : "text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--fg)]"}`}
            title="Orchestrator"
            aria-label="Orchestrator"
          >
            <NetworkIcon size={14} />
          </button>
        </div>

        <button
          type="button"
          onClick={props.onToggleTheme}
          className="inline-flex h-7 w-7 items-center justify-center text-[var(--muted)] transition hover:bg-[var(--hover)] hover:text-[var(--fg)]"
          aria-label="Toggle theme"
          title={props.dark ? "Switch to light theme" : "Switch to dark theme"}
        >
          {props.dark ? <SunIcon size={14} /> : <MoonIcon size={14} />}
        </button>
      </div>
    </aside>
  );
}

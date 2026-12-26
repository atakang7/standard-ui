"use client";

import { useMemo, useState } from "react";
import type { GitHubRepo, Project, SessionSummary, Thread } from "../lib/types";
import { ChevronIcon, CloseIcon, FolderIcon, MoonIcon, PlusIcon, SearchIcon, SidebarIcon, SunIcon, TrashIcon } from "./icons";

export type View = { kind: "session"; projectId: string; agentId?: string } | { kind: "chat"; id?: string };

type SidebarProps = {
  view: View | null;
  projects: Project[];
  repos: GitHubRepo[];
  cloning: string;
  onOpenRepo: (fullName: string) => void;
  threads: Record<string, Thread[]>;
  chats: SessionSummary[];
  chatBackend: "local" | "clickhouse";
  onSelectChatBackend: (backend: "local" | "clickhouse") => void;
  dark: boolean;
  onView: (view: View) => void;
  onNewThread: (projectId: string) => void;
  onCloseThread: (projectId: string, agentId: string) => void;
  onDeleteChat: (id: string) => void;
  onToggleTheme: () => void;
  onCollapse: () => void;
};

const rowBase = "group flex h-[36px] w-full items-center gap-2.5 border-l-2 border-transparent px-4 text-left text-[14px]";
const rowIdle = "text-[var(--fg-2)] hover:bg-[var(--hover)] hover:text-[var(--fg)]";
const rowActive = "border-l-[var(--fg)] bg-[var(--active)] text-[var(--fg)] font-semibold";
const rowAction = "p-1.5 text-[var(--muted)] opacity-0 focus-visible:opacity-100 group-hover:opacity-100 hover:bg-[var(--hover)] hover:text-[var(--fg)]";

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
  return <span title={label} role="img" aria-label={label} className={`h-[7px] w-[7px] shrink-0 ${dot}`} />;
}

export function Sidebar(props: SidebarProps) {
  const { view, projects, threads, repos, cloning } = props;
  const [reposOpen, setReposOpen] = useState(false);
  const [repoQuery, setRepoQuery] = useState("");

  const activeProject = view?.kind === "session" ? view.projectId : "";

  const remoteRepos = useMemo(
    () => repos.filter((repo) => !projects.some((project) => matches(project, repo))),
    [projects, repos],
  );

  const filteredRepos = useMemo(() => {
    const q = repoQuery.trim().toLowerCase();
    if (!q) return remoteRepos;
    return remoteRepos.filter((r) => r.name.toLowerCase().includes(q) || r.fullName.toLowerCase().includes(q));
  }, [remoteRepos, repoQuery]);

  const inChatView = view?.kind === "chat";

  return (
    <aside className="flex h-full w-[276px] shrink-0 flex-col border-r border-[var(--line)] bg-[var(--rail)]">
      <div className="flex h-[48px] items-center justify-between border-b border-[var(--line)] px-4">
        <span className="font-[family-name:var(--font-code)] text-[14px] font-bold tracking-[0.14em] text-[var(--fg)] uppercase">OAI</span>
        <button
          type="button"
          onClick={props.onCollapse}
          className="inline-flex h-8 w-8 items-center justify-center text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--fg)]"
          aria-label="Hide sidebar"
          title="Hide sidebar"
        >
          <SidebarIcon size={16} />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-0 pb-4">
        {/* Projects · Axon */}
        <div className="flex h-9 items-center justify-between px-4 pt-2.5 text-[11px] font-semibold tracking-[0.08em] text-[var(--muted)] uppercase">
          <span>Projects · Axon</span>
          <span className="font-[family-name:var(--font-code)] font-normal tabular-nums">{projects.length}</span>
        </div>

        <div className="mt-0.5 flex flex-col gap-0.5">
          {projects.map((project) => {
            const list = threads[project.id] ?? [];
            const isActive = project.id === activeProject;
            const current = isActive && view?.kind === "session" ? view.agentId || "main" : "";
            const several = list.length > 1;
            const primary = list[0];

            return (
              <div key={project.id} className="flex flex-col gap-0.5">
                <div className={`${rowBase} ${isActive && !several ? rowActive : rowIdle} pr-2`}>
                  <span className="flex w-[15px] shrink-0 justify-center">
                    {several ? <FolderIcon size={14} className="text-[var(--muted)]" /> : <StatusDot status={primary?.status ?? "idle"} />}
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
                    <PlusIcon size={14} />
                  </button>
                </div>

                {several ? (
                  <div className="ml-4 flex flex-col gap-0.5 border-l border-[var(--line)] pl-2.5">
                    {list.map((thread) => (
                      <div key={thread.id} className={`${rowBase} h-[32px] ${thread.id === current ? rowActive : rowIdle} pr-2 text-[13px]`}>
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
                            <CloseIcon size={13} />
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

        {/* Chats · OpenRouter (Local default / ClickHouse) */}
        <div className="mt-4 border-t border-[var(--line)] pt-2">
          <div className="flex h-9 items-center justify-between px-4 text-[11px] font-semibold tracking-[0.08em] text-[var(--muted)] uppercase">
            <span>Chats</span>
            <div className="flex items-center gap-1.5">
              <div className="flex items-center border border-[var(--line-strong)] bg-[var(--canvas)] p-0.5 font-[family-name:var(--font-code)] text-[10px] tracking-normal normal-case">
                <button
                  type="button"
                  onClick={() => props.onSelectChatBackend("local")}
                  className={`px-1.5 py-0.5 ${props.chatBackend === "local" ? "bg-[var(--fg)] font-semibold text-[var(--canvas)]" : "text-[var(--muted)] hover:text-[var(--fg)]"}`}
                  title="Store OAI chats locally"
                >
                  Local
                </button>
                <button
                  type="button"
                  onClick={() => props.onSelectChatBackend("clickhouse")}
                  className={`px-1.5 py-0.5 ${props.chatBackend === "clickhouse" ? "bg-[var(--fg)] font-semibold text-[var(--canvas)]" : "text-[var(--muted)] hover:text-[var(--fg)]"}`}
                  title="Store OAI chats in ClickHouse"
                >
                  CH
                </button>
              </div>
              <button
                type="button"
                onClick={() => props.onView({ kind: "chat" })}
                className="inline-flex h-6 w-6 items-center justify-center border border-[var(--line-strong)] bg-[var(--canvas)] text-[var(--fg-2)] hover:border-[var(--fg)] hover:text-[var(--fg)]"
                title="New OpenRouter chat"
                aria-label="New OpenRouter chat"
              >
                <PlusIcon size={13} />
              </button>
            </div>
          </div>

          <div className="mt-1 flex flex-col gap-0.5">
            {props.chats.length === 0 ? (
              <button
                type="button"
                onClick={() => props.onView({ kind: "chat" })}
                className={`${rowBase} h-[34px] ${inChatView && !view?.id ? rowActive : rowIdle} text-[13.5px] text-[var(--muted)]`}
              >
                <PlusIcon size={13} className="shrink-0" />
                <span className="truncate">Start an OpenRouter chat</span>
              </button>
            ) : (
              props.chats.slice(0, 14).map((item) => (
                <div key={item.id} className={`${rowBase} h-[34px] ${view?.kind === "chat" && view.id === item.id ? rowActive : rowIdle} pr-2 text-[13.5px]`}>
                  <button type="button" title={item.title} className="min-w-0 flex-1 truncate text-left" onClick={() => props.onView({ kind: "chat", id: item.id })}>
                    {item.title}
                  </button>
                  <button type="button" onClick={() => props.onDeleteChat(item.id)} className={`${rowAction} hover:text-[var(--err)]`} aria-label={`Delete ${item.title}`}>
                    <TrashIcon size={13} />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* GitHub Repos */}
        {remoteRepos.length > 0 ? (
          <div className="mt-4 border-t border-[var(--line)] pt-2">
            <button
              type="button"
              onClick={() => setReposOpen((open) => !open)}
              className="flex h-8 w-full items-center gap-2 px-4 text-left text-[11px] font-semibold tracking-[0.08em] text-[var(--muted)] uppercase hover:bg-[var(--hover)] hover:text-[var(--fg)]"
              aria-expanded={reposOpen}
            >
              <ChevronIcon size={12} className={reposOpen ? "" : "-rotate-90"} />
              <span className="flex-1">GitHub repos</span>
              <span className="font-[family-name:var(--font-code)] text-[11px] font-normal text-[var(--subtle)] tabular-nums">{remoteRepos.length}</span>
            </button>

            {reposOpen ? (
              <div className="mt-1.5 flex flex-col gap-1">
                <div className="mx-3 flex items-center gap-2 border border-[var(--line-strong)] bg-[var(--canvas)] px-2.5">
                  <SearchIcon size={13} className="shrink-0 text-[var(--subtle)]" />
                  <input
                    value={repoQuery}
                    onChange={(e) => setRepoQuery(e.target.value)}
                    placeholder="Filter repos…"
                    className="h-8 min-w-0 flex-1 bg-transparent text-[13px] text-[var(--fg)] placeholder:text-[var(--subtle)]"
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
                        className={`${rowBase} h-[32px] ${rowIdle} text-[13px] text-[var(--muted)]`}
                      >
                        <FolderIcon size={13} className="shrink-0 text-[var(--subtle)]" />
                        <span className="min-w-0 flex-1 truncate">{repo.name}</span>
                        <span className="font-[family-name:var(--font-code)] text-[11px] text-[var(--subtle)] tabular-nums">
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
      </div>

      <div className="flex h-[46px] items-center justify-between border-t border-[var(--line)] px-3">
        <button
          type="button"
          onClick={() => props.onView({ kind: "chat" })}
          className={`inline-flex h-8 items-center gap-1.5 border px-2.5 text-[13px] font-medium ${
            inChatView
              ? "border-[var(--fg)] bg-[var(--active)] text-[var(--fg)]"
              : "border-[var(--line-strong)] bg-[var(--canvas)] text-[var(--fg-2)] hover:border-[var(--fg)] hover:text-[var(--fg)]"
          }`}
          title="New OpenRouter chat"
        >
          <PlusIcon size={14} />
          <span>New chat</span>
        </button>

        <button
          type="button"
          onClick={props.onToggleTheme}
          className="inline-flex h-8 w-8 items-center justify-center text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--fg)]"
          aria-label="Toggle theme"
          title={props.dark ? "Switch to light theme" : "Switch to dark theme"}
        >
          {props.dark ? <SunIcon size={16} /> : <MoonIcon size={16} />}
        </button>
      </div>
    </aside>
  );
}

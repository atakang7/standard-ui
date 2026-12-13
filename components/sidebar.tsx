"use client";

import { useState } from "react";
import type { GitHubRepo, Project, SessionSummary, Thread } from "../lib/types";
import { CloseIcon, FolderIcon, MoonIcon, NetworkIcon, PlusIcon, SidebarIcon, SunIcon, TrashIcon } from "./icons";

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

const rowBase = "group flex h-7 w-full items-center gap-2 px-2.5 text-left text-[13px]";
const rowIdle = "text-[var(--fg-2)] hover:bg-[var(--hover)]";
const rowActive = "bg-[var(--fg)] text-[var(--canvas)]";

const VISIBLE_PROJECTS = 5;
const VISIBLE_SESSIONS = 8;

type Entry = { key: string; name: string; project?: Project; repo?: GitHubRepo };

const samePath = (a: string, b: string) => a.replace(/\\/g, "/").toLowerCase() === b.replace(/\\/g, "/").toLowerCase();

const matches = (project: Project, repo: GitHubRepo) => samePath(project.path, repo.localPath) || project.name.toLowerCase() === repo.name.toLowerCase();

/** Local-only projects first, then GitHub repos by last push; a cloned repo maps to its project. */
function projectEntries(projects: Project[], repos: GitHubRepo[]): Entry[] {
  const fromRepos = repos.map((repo) => ({
    key: repo.fullName,
    name: repo.name,
    repo,
    project: projects.find((project) => matches(project, repo)),
  }));
  const localOnly = projects
    .filter((project) => !repos.some((repo) => matches(project, repo)))
    .map((project) => ({ key: project.id, name: project.name, project }));
  return [...localOnly, ...fromRepos];
}

function relativeTime(iso: string) {
  const minutes = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 1440) return `${Math.round(minutes / 60)}h`;
  return `${Math.round(minutes / 1440)}d`;
}

function SectionLabel({ children, action }: { children: string; action?: React.ReactNode }) {
  return (
    <div className="flex h-7 items-center justify-between px-2.5 pt-3 text-[12px] font-medium text-[var(--subtle)]">
      {children}
      {action}
    </div>
  );
}

const rowAction = "p-1 opacity-0 focus-visible:opacity-100 group-hover:opacity-100 hover:bg-[var(--active)]";

const THREAD_STATE = {
  working: { dot: "bg-[var(--accent)] pulse", label: "Working" },
  done: { dot: "bg-[var(--ok)]", label: "Finished its last turn" },
  idle: { dot: "bg-[var(--line-strong)]", label: "Idle" },
};

function StatusDot({ status }: { status: Thread["status"] }) {
  const { dot, label } = THREAD_STATE[status];
  return <span title={label} role="img" aria-label={label} className={`h-[7px] w-[7px] shrink-0 ${dot}`} />;
}

/** Stored conversations of one kind, newest first. */
function SessionList({ label, items, kind, view, onView, onDelete }: {
  label: string;
  items: SessionSummary[];
  kind: "chat" | "orchestrator";
  view: View;
  onView: (view: View) => void;
  onDelete: (kind: "chat" | "orchestrator", id: string) => void;
}) {
  const [all, setAll] = useState(false);
  if (!items.length) return null;
  return (
    <>
      <SectionLabel
        action={
          items.length > VISIBLE_SESSIONS ? (
            <button type="button" onClick={() => setAll((value) => !value)} className="text-[11.5px] hover:text-[var(--fg)]">
              {all ? "Show less" : `All ${items.length}`}
            </button>
          ) : undefined
        }
      >
        {label}
      </SectionLabel>
      {(all ? items : items.slice(0, VISIBLE_SESSIONS)).map((item) => (
        <div key={item.id} className={`${rowBase} ${view.kind === kind && view.id === item.id ? rowActive : rowIdle} pr-1`}>
          <button type="button" title={item.title} className="min-w-0 flex-1 truncate text-left" onClick={() => onView({ kind, id: item.id })}>
            {item.title}
          </button>
          <button type="button" onClick={() => onDelete(kind, item.id)} className={`${rowAction} hover:text-[var(--err)]`} aria-label={`Delete ${item.title}`}>
            <TrashIcon size={13} />
          </button>
        </div>
      ))}
    </>
  );
}

export function Sidebar(props: SidebarProps) {
  const { view, projects, threads } = props;
  const [showAll, setShowAll] = useState(false);
  const activeProject = view.kind === "session" ? view.projectId : "";
  const { repos, cloning } = props;
  const entries = projectEntries(projects, repos);
  const visible = showAll ? entries : entries.slice(0, VISIBLE_PROJECTS);

  return (
    <aside className="flex h-full w-[240px] shrink-0 flex-col border-r border-[var(--line)] bg-[var(--rail)]">
      <div className="flex h-11 items-center justify-between px-4">
        <span className="text-[14px] font-semibold tracking-tight">OAI</span>
        <button type="button" onClick={props.onCollapse} className="p-1.5 text-[var(--muted)] hover:bg-[var(--hover)]" aria-label="Hide sidebar">
          <SidebarIcon size={16} />
        </button>
      </div>

      <nav className="flex flex-col gap-0.5 px-2">
        <button
          type="button"
          onClick={() => props.onView({ kind: "chat" })}
          className={`${rowBase} ${view.kind === "chat" && !view.id ? rowActive : rowIdle}`}
        >
          <PlusIcon size={16} className="opacity-60" />
          New chat
        </button>
        <button
          type="button"
          onClick={() => props.onView({ kind: "orchestrator" })}
          className={`${rowBase} ${view.kind === "orchestrator" && !view.id ? rowActive : rowIdle}`}
        >
          <NetworkIcon size={16} className="opacity-60" />
          Orchestrator
        </button>
      </nav>

      <div className="mt-2 min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        <SectionLabel
          action={
            entries.length > VISIBLE_PROJECTS ? (
              <button type="button" onClick={() => setShowAll((value) => !value)} className="text-[11.5px] hover:text-[var(--fg)]">
                {showAll ? "Show less" : `All ${entries.length}`}
              </button>
            ) : undefined
          }
        >
          Projects
        </SectionLabel>
        {visible.map(({ key, name, project, repo }) => {
          if (!project) {
            const busy = cloning === repo!.fullName;
            return (
              <button
                key={key}
                type="button"
                disabled={Boolean(cloning)}
                onClick={() => props.onOpenRepo(repo!.fullName)}
                title={repo!.description || repo!.fullName}
                className={`${rowBase} ${rowIdle} text-[var(--muted)]`}
              >
                <FolderIcon size={14} className="shrink-0 text-[var(--subtle)]" />
                <span className="min-w-0 flex-1 truncate">{name}</span>
                <span className={`text-[11.5px] text-[var(--subtle)] ${busy ? "pulse" : ""}`}>{busy ? "cloning" : relativeTime(repo!.pushedAt)}</span>
              </button>
            );
          }
          const list = threads[project.id] ?? [];
          const isActive = project.id === activeProject;
          const current = isActive && view.kind === "session" ? view.agentId || "main" : "";
          // One Axon is the project itself; its threads are listed once there are more.
          const several = list.length > 1;
          return (
            <div key={key} className="mb-0.5">
              <div className={`${rowBase} ${isActive && !several ? rowActive : rowIdle} pr-1`}>
                <span className="flex w-[14px] shrink-0 justify-center">
                  {several ? <FolderIcon size={14} className="opacity-60" /> : <StatusDot status={list[0]?.status ?? "idle"} />}
                </span>
                <button
                  type="button"
                  className="min-w-0 flex-1 truncate text-left font-medium"
                  title={project.path}
                  onClick={() => props.onView({ kind: "session", projectId: project.id })}
                >
                  {name}
                </button>
                <button
                  type="button"
                  onClick={() => props.onNewThread(project.id)}
                  title="Run another Axon here"
                  className={`${rowAction} hover:text-[var(--fg)]`}
                  aria-label={`Run another Axon in ${name}`}
                >
                  <PlusIcon size={13} />
                </button>
              </div>
              {several
                ? list.map((thread) => (
                    <div key={thread.id} className={`${rowBase} ${thread.id === current ? rowActive : rowIdle} pl-8 pr-1`}>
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
                          title={thread.busy ? "Stop and close; the chat stays in Axon's history" : "Close; the chat stays in Axon's history"}
                          className={`${rowAction} hover:text-[var(--err)]`}
                          aria-label={`Close ${thread.title}`}
                        >
                          <CloseIcon size={13} />
                        </button>
                      )}
                    </div>
                  ))
                : null}
            </div>
          );
        })}

        <SessionList label="Chats" kind="chat" items={props.chats} view={view} onView={props.onView} onDelete={props.onDeleteSession} />
        <SessionList label="Orchestrations" kind="orchestrator" items={props.orchestrations} view={view} onView={props.onView} onDelete={props.onDeleteSession} />
      </div>

      <div className="flex items-center gap-2.5 h-11 border-t border-[var(--line)] px-4">
        <span className="h-[7px] w-[7px] bg-[var(--ok)]" />
        <span className="min-w-0 flex-1 truncate text-[13px] text-[var(--fg-2)]">OpenRouter</span>
        <button type="button" onClick={props.onToggleTheme} className="p-1.5 text-[var(--muted)] hover:bg-[var(--hover)]" aria-label="Toggle theme">
          {props.dark ? <SunIcon size={15} /> : <MoonIcon size={15} />}
        </button>
      </div>
    </aside>
  );
}

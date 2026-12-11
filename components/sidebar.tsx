"use client";

import { useState } from "react";
import type { OrchestratorSummary, Project, ProjectSession } from "../lib/types";
import { ChevronIcon, FolderIcon, MoonIcon, NetworkIcon, PlusIcon, SidebarIcon, SunIcon, TrashIcon } from "./icons";

export type View = { kind: "session"; projectId: string } | { kind: "orchestrator"; id?: string };

type SidebarProps = {
  view: View;
  projects: Project[];
  sessions: Record<string, ProjectSession[]>;
  orchestrations: OrchestratorSummary[];
  dark: boolean;
  onView: (view: View) => void;
  onNewSession: (projectId: string) => void;
  onSelectSession: (projectId: string, path: string) => void;
  onAddProject: () => void;
  onRemoveProject: (id: string) => void;
  onDeleteOrchestration: (id: string) => void;
  onToggleTheme: () => void;
  onCollapse: () => void;
};

const rowBase = "group flex h-8 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13.5px] transition";
const rowIdle = "text-[var(--fg-2)] hover:bg-[var(--hover)]";
const rowActive = "bg-[var(--active)] text-[var(--fg)]";

function SectionLabel({ children, action }: { children: string; action?: React.ReactNode }) {
  return (
    <div className="flex h-7 items-center justify-between px-2.5 pt-3 text-[12px] font-medium text-[var(--subtle)]">
      {children}
      {action}
    </div>
  );
}

export function Sidebar(props: SidebarProps) {
  const { view, projects, sessions, orchestrations } = props;
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const activeProject = view.kind === "session" ? view.projectId : "";

  return (
    <aside className="flex h-full w-[264px] shrink-0 flex-col border-r border-[var(--line)] bg-[var(--rail)]">
      <div className="flex h-12 items-center justify-between px-4">
        <span className="font-[family-name:var(--font-display)] text-[19px] tracking-tight">OAI</span>
        <button type="button" onClick={props.onCollapse} className="rounded-md p-1.5 text-[var(--muted)] hover:bg-[var(--hover)]" aria-label="Hide sidebar">
          <SidebarIcon size={16} />
        </button>
      </div>

      <nav className="flex flex-col gap-0.5 px-2">
        <button
          type="button"
          disabled={!projects.length}
          onClick={() => props.onNewSession(activeProject || projects[0]?.id)}
          className={`${rowBase} ${rowIdle} disabled:opacity-50`}
        >
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--accent)] text-white">
            <PlusIcon size={12} strokeWidth={2.4} />
          </span>
          New session
        </button>
        <button
          type="button"
          onClick={() => props.onView({ kind: "orchestrator" })}
          className={`${rowBase} ${view.kind === "orchestrator" && !view.id ? rowActive : rowIdle}`}
        >
          <NetworkIcon size={16} className="text-[var(--muted)]" />
          Orchestrator
        </button>
      </nav>

      <div className="mt-2 min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        <SectionLabel
          action={
            <button type="button" onClick={props.onAddProject} className="rounded p-0.5 hover:bg-[var(--hover)] hover:text-[var(--fg)]" aria-label="Add project">
              <PlusIcon size={14} />
            </button>
          }
        >
          Projects
        </SectionLabel>
        {!projects.length ? (
          <button type="button" onClick={props.onAddProject} className={`${rowBase} ${rowIdle} text-[var(--muted)]`}>
            <FolderIcon size={15} /> Add a project folder
          </button>
        ) : null}
        {projects.map((project) => {
          const list = sessions[project.id] ?? [];
          const open = !collapsed[project.id];
          const isActive = project.id === activeProject;
          return (
            <div key={project.id} className="mb-0.5">
              <div className={`${rowBase} ${isActive && !list.length ? rowActive : rowIdle} pr-1`}>
                <button
                  type="button"
                  onClick={() => setCollapsed((state) => ({ ...state, [project.id]: open }))}
                  className="text-[var(--subtle)]"
                  aria-label={open ? "Collapse" : "Expand"}
                >
                  <ChevronIcon size={13} className={`transition ${open ? "" : "-rotate-90"}`} />
                </button>
                <button
                  type="button"
                  className="min-w-0 flex-1 truncate text-left font-medium"
                  title={project.path}
                  onClick={() => props.onView({ kind: "session", projectId: project.id })}
                >
                  {project.name}
                </button>
                <button
                  type="button"
                  onClick={() => props.onNewSession(project.id)}
                  className="rounded p-1 text-[var(--subtle)] opacity-0 hover:bg-[var(--active)] hover:text-[var(--fg)] group-hover:opacity-100"
                  aria-label={`New session in ${project.name}`}
                >
                  <PlusIcon size={13} />
                </button>
                {!project.managed ? (
                  <button
                    type="button"
                    onClick={() => props.onRemoveProject(project.id)}
                    className="rounded p-1 text-[var(--subtle)] opacity-0 hover:bg-[var(--active)] hover:text-[var(--err)] group-hover:opacity-100"
                    aria-label={`Remove ${project.name}`}
                  >
                    <TrashIcon size={13} />
                  </button>
                ) : null}
              </div>
              {open
                ? list.map((session) => (
                    <button
                      key={session.path}
                      type="button"
                      onClick={() => props.onSelectSession(project.id, session.path)}
                      className={`${rowBase} ${isActive && session.current ? rowActive : rowIdle} pl-8 text-[13px]`}
                    >
                      <span className="truncate">{session.title || "Untitled session"}</span>
                    </button>
                  ))
                : null}
            </div>
          );
        })}

        {orchestrations.length ? <SectionLabel>Orchestrations</SectionLabel> : null}
        {orchestrations.map((item) => (
          <div key={item.id} className={`${rowBase} ${view.kind === "orchestrator" && view.id === item.id ? rowActive : rowIdle} pr-1`}>
            <button type="button" className="min-w-0 flex-1 truncate text-left" onClick={() => props.onView({ kind: "orchestrator", id: item.id })}>
              {item.title}
            </button>
            <button
              type="button"
              onClick={() => props.onDeleteOrchestration(item.id)}
              className="rounded p-1 text-[var(--subtle)] opacity-0 hover:bg-[var(--active)] hover:text-[var(--err)] group-hover:opacity-100"
              aria-label="Delete orchestration"
            >
              <TrashIcon size={13} />
            </button>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-2.5 border-t border-[var(--line)] px-3 py-2.5">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--fg)] text-[12px] font-semibold text-[var(--canvas)]">A</span>
        <span className="min-w-0 flex-1 truncate text-[13px] text-[var(--fg-2)]">OpenRouter</span>
        <button type="button" onClick={props.onToggleTheme} className="rounded-md p-1.5 text-[var(--muted)] hover:bg-[var(--hover)]" aria-label="Toggle theme">
          {props.dark ? <SunIcon size={15} /> : <MoonIcon size={15} />}
        </button>
      </div>
    </aside>
  );
}

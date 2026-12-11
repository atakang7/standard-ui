"use client";

import { memo } from "react";
import { FolderIcon, PlusIcon, TrashIcon } from "./ui-icons";
import { formatAgentLabel, type AxonAgentInfo, type AxonWorkspace } from "../../hooks/use-axon-workspaces";
import type { AxonSessionSummary } from "./axon-workbench";

type SidebarWorkspacesProps = {
  projects: AxonWorkspace[];
  agentsByProject: Record<string, AxonAgentInfo[]>;
  projectBusy: boolean;
  spawningProjectId: string | null;
  error: string;
  isWorkMode: boolean;
  isSettingsOpen: boolean;
  selectedProjectId: string;
  selectedAgentId: string;
  projectSessions: AxonSessionSummary[];
  activeProjectSessionPath: string;
  onAddWorkspace: () => void;
  onRemoveWorkspace: (projectId: string) => void;
  onSelectAgent: (projectId: string, agentId: string) => void;
  onSpawnAgent: (projectId: string) => void;
  onRemoveAgent: (projectId: string, agentId: string) => void;
  onSelectSession: (sessionPath: string) => void;
};

function statusDotStyle(status: AxonAgentInfo["status"]) {
  if (status === "working") return "bg-[var(--status-working)]";
  if (status === "done") return "bg-[var(--status-done)]";
  return "bg-[var(--status-idle)]";
}

function statusLabel(status: AxonAgentInfo["status"]) {
  if (status === "working") return "working";
  if (status === "done") return "finished";
  return "idle";
}

export const SidebarWorkspaces = memo(function SidebarWorkspaces({
  projects,
  agentsByProject,
  projectBusy,
  spawningProjectId,
  error,
  isWorkMode,
  isSettingsOpen,
  selectedProjectId,
  selectedAgentId,
  onAddWorkspace,
  onRemoveWorkspace,
  onSelectAgent,
  onSpawnAgent,
  onRemoveAgent,
}: SidebarWorkspacesProps) {
  return (
    <section aria-labelledby="sidebar-projects-heading">
      <div className="group/header mb-0.5 flex items-center justify-between px-3 pt-2">
        <p id="sidebar-projects-heading" className="text-[13px] font-medium text-[var(--text-muted)]">
          Projects
        </p>
        <button
          type="button"
          className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-muted)] opacity-0 transition group-hover/header:opacity-100 focus:opacity-100 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40"
          aria-label="New project"
          title="Add workspace folder"
          disabled={projectBusy}
          onClick={onAddWorkspace}
        >
          <PlusIcon className="h-3.5 w-3.5" />
        </button>
      </div>

      {error ? <p className="px-2 pb-1 text-[11px] text-[var(--danger)]">{error}</p> : null}

      <div className="space-y-1">
        {projects.map((project) => {
          const isProjectActive = isWorkMode && selectedProjectId === project.id && !isSettingsOpen;
          const agents = agentsByProject[project.id] ?? [
            { id: "main", alive: false, busy: false, status: "idle" as const },
          ];
          const showChildren = isProjectActive || agents.length > 1;

          return (
            <div key={project.id} className="space-y-0.5">
              <div className="group relative">
                <button
                  type="button"
                  className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[15px] transition ${
                    isProjectActive
                      ? "bg-[var(--bg-active)] text-[var(--text-primary)]"
                      : "text-[var(--text-primary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  }`}
                  onClick={() => onSelectAgent(project.id, "main")}
                  title={project.path}
                >
                  <FolderIcon
                    className={`h-4 w-4 shrink-0 ${
                      "text-[var(--text-muted)]"
                    }`}
                  />
                  <span className={`min-w-0 flex-1 truncate ${project.managed !== false ? "pr-11" : "pr-6"}`}>
                    {project.name}
                  </span>
                </button>

                <div className="absolute right-1 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
                  <button
                    type="button"
                    className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-muted)] opacity-0 transition hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)] group-hover:opacity-100 group-focus-within:opacity-100 disabled:opacity-35"
                    onClick={(event) => {
                      event.stopPropagation();
                      onSpawnAgent(project.id);
                    }}
                    disabled={spawningProjectId === project.id}
                    aria-label={`Start another agent in ${project.name}`}
                    title={`Start another agent in ${project.name}`}
                  >
                    <PlusIcon className="h-3.5 w-3.5" />
                  </button>
                  {project.managed !== false ? (
                    <button
                      type="button"
                      className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-muted)] opacity-0 transition hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)] group-hover:opacity-100 group-focus-within:opacity-100"
                      onClick={(event) => {
                        event.stopPropagation();
                        onRemoveWorkspace(project.id);
                      }}
                      aria-label={`Remove ${project.name}`}
                      title={`Remove ${project.name}`}
                    >
                      <TrashIcon className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              </div>

              {showChildren ? (
                <div className="ml-3.5 space-y-0.5 border-l border-[var(--border-hairline)] pl-2">
                  {agents.map((agent) => {
                    const isAgentActive = isProjectActive && selectedAgentId === agent.id;
                    return (
                      <div key={agent.id} className="group/agent relative flex items-center">
                        <button
                          type="button"
                          onClick={() => onSelectAgent(project.id, agent.id)}
                          aria-current={isAgentActive ? "page" : undefined}
                          className={`flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-[14px] transition ${
                            isAgentActive
                              ? "bg-[var(--bg-active)] font-medium text-[var(--text-primary)]"
                              : "text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          <span
                            aria-label={statusLabel(agent.status)}
                            title={statusLabel(agent.status)}
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusDotStyle(agent.status)}`}
                          />
                          <span className="min-w-0 flex-1 truncate">{formatAgentLabel(agent.id)}</span>
                        </button>
                        {agent.id !== "main" ? (
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              onRemoveAgent(project.id, agent.id);
                            }}
                            aria-label={`Stop ${formatAgentLabel(agent.id)}`}
                            title={`Stop ${formatAgentLabel(agent.id)}`}
                            className="absolute right-0.5 inline-flex h-5 w-5 items-center justify-center rounded text-[11px] text-[var(--text-muted)] opacity-0 transition hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)] group-hover/agent:opacity-100"
                          >
                            ×
                          </button>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </div>
          );
        })}

        {!projects.length ? (
          <p className="px-3 py-1 text-[13px] text-[var(--text-subtle)]">No projects yet</p>
        ) : null}
      </div>
    </section>
  );
});

"use client";

import { memo } from "react";
import type { ChatThread } from "../../lib/types";
import type { AxonAgentInfo, AxonWorkspace } from "../../hooks/use-axon-workspaces";
import type { AxonSessionSummary } from "./axon-workbench";
import type { ProviderTheme } from "./providers";
import { SidebarWorkspaces } from "./sidebar-workspaces";
import { SidebarPlayground } from "./sidebar-playground";
import {
  ChatIcon,
  FolderIcon,
  MoonIcon,
  OrchestratorIcon,
  PlusIcon,
  SettingsIcon,
  SidebarToggleIcon,
  SunIcon,
} from "./ui-icons";

type ChatSidebarProps = {
  className?: string;
  theme: ProviderTheme;
  threads: ChatThread[];
  selectedThreadId: string;
  onSelectChat: (threadId: string) => void;
  onRenameChat: (threadId: string, title: string) => void;
  onDeleteChat: (threadId: string) => void;
  onNewChat: () => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  isSettingsOpen: boolean;
  isOrchestratorOpen?: boolean;
  onOpenSettings: () => void;
  onOpenOrchestrator?: () => void;
  onToggleAppearance?: () => void;
  isWorkMode: boolean;
  projects: AxonWorkspace[];
  agentsByProject: Record<string, AxonAgentInfo[]>;
  projectBusy: boolean;
  spawningProjectId: string | null;
  workspaceError: string;
  selectedProjectId: string;
  selectedAgentId: string;
  projectSessions: AxonSessionSummary[];
  activeProjectSessionPath: string;
  onOpenChat: () => void;
  onAddWorkspace: () => void;
  onRemoveWorkspace: (projectId: string) => void;
  onSelectProjectAgent: (projectId: string, agentId: string) => void;
  onSpawnAgent: (projectId: string) => void;
  onRemoveAgent: (projectId: string, agentId: string) => void;
  onSelectProjectSession: (sessionPath: string) => void;
};

export const ChatSidebar = memo(function ChatSidebar({
  className = "",
  theme,
  threads,
  selectedThreadId,
  onSelectChat,
  onRenameChat,
  onDeleteChat,
  onNewChat,
  isCollapsed,
  onToggleCollapse,
  isSettingsOpen,
  isOrchestratorOpen = false,
  onOpenSettings,
  onOpenOrchestrator,
  onToggleAppearance,
  isWorkMode,
  projects,
  agentsByProject,
  projectBusy,
  spawningProjectId,
  workspaceError,
  selectedProjectId,
  selectedAgentId,
  projectSessions,
  activeProjectSessionPath,
  onOpenChat,
  onAddWorkspace,
  onRemoveWorkspace,
  onSelectProjectAgent,
  onSpawnAgent,
  onRemoveAgent,
  onSelectProjectSession,
}: ChatSidebarProps) {
  const isDark = theme.isDark;
  const railIconBtn =
    "inline-flex h-8 w-full items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]";
  const railIconActive =
    "inline-flex h-8 w-full items-center justify-center rounded-lg bg-[var(--bg-active)] text-[var(--text-primary)] transition";

  if (isCollapsed) {
    return (
      <aside className={className} aria-label="Conversation sidebar">
        <div className="flex h-full flex-col px-2 py-2">
          <div className="flex w-full flex-col gap-1">
            <button
              type="button"
              className={railIconBtn}
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              title="Expand sidebar"
            >
              <SidebarToggleIcon className="h-4 w-4" collapsed />
            </button>
            {onOpenOrchestrator ? (
              <button
                type="button"
                className={isOrchestratorOpen ? railIconActive : railIconBtn}
                onClick={onOpenOrchestrator}
                aria-label="Orchestrator"
                title="Orchestrator"
                aria-current={isOrchestratorOpen ? "page" : undefined}
              >
                <OrchestratorIcon className="h-4 w-4" />
              </button>
            ) : null}
            <button
              type="button"
              className={isWorkMode && !isSettingsOpen && !isOrchestratorOpen ? railIconActive : railIconBtn}
              onClick={() => projects[0] && onSelectProjectAgent(projects[0].id, "main")}
              aria-label="Workspaces"
              title="Workspaces"
              aria-current={isWorkMode && !isSettingsOpen && !isOrchestratorOpen ? "page" : undefined}
              disabled={!projects.length}
            >
              <FolderIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              className={!isWorkMode && !isSettingsOpen && !isOrchestratorOpen ? railIconActive : railIconBtn}
              onClick={onOpenChat}
              aria-label="Conversations"
              title="Conversations"
              aria-current={!isWorkMode && !isSettingsOpen && !isOrchestratorOpen ? "page" : undefined}
            >
              <ChatIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              className={railIconBtn}
              onClick={onNewChat}
              aria-label="New conversation"
              title="New conversation"
            >
              <PlusIcon className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-auto flex w-full flex-col gap-1 border-t border-[var(--border-hairline)] pt-2">
            {onToggleAppearance ? (
              <button
                type="button"
                className={railIconBtn}
                onClick={onToggleAppearance}
                aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
                title={isDark ? "Light mode" : "Dark mode"}
              >
                {isDark ? <SunIcon className="h-4 w-4" /> : <MoonIcon className="h-4 w-4" />}
              </button>
            ) : null}
            <button
              type="button"
              className={isSettingsOpen ? railIconActive : railIconBtn}
              onClick={onOpenSettings}
              aria-label="Open settings"
              title="Settings"
              aria-current={isSettingsOpen ? "page" : undefined}
            >
              <SettingsIcon className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>
    );
  }

  return (
    <aside className={className} aria-label="Conversation sidebar">
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-[var(--border-hairline)] px-3">
        <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--text-primary)]">
          <span aria-hidden="true" className="text-[var(--accent)]">✻</span>
          OAI
        </span>
        <button
          type="button"
          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          onClick={onToggleCollapse}
          aria-label="Collapse sidebar"
          title="Collapse sidebar"
        >
          <SidebarToggleIcon className="h-4 w-4" />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2.5">
        {onOpenOrchestrator ? (
          <div className="mb-3">
            <button
              type="button"
              onClick={onOpenOrchestrator}
              aria-current={isOrchestratorOpen ? "page" : undefined}
              className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] font-medium transition ${
                isOrchestratorOpen
                  ? "bg-[var(--bg-active)] text-[var(--text-primary)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              }`}
            >
              <OrchestratorIcon
                className={`h-3.5 w-3.5 shrink-0 ${
                  isOrchestratorOpen ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
                }`}
              />
              <span>Orchestrator</span>
            </button>
          </div>
        ) : null}

        <SidebarWorkspaces
          projects={projects}
          agentsByProject={agentsByProject}
          projectBusy={projectBusy}
          spawningProjectId={spawningProjectId}
          error={workspaceError}
          isWorkMode={isWorkMode}
          isSettingsOpen={isSettingsOpen || isOrchestratorOpen}
          selectedProjectId={selectedProjectId}
          selectedAgentId={selectedAgentId}
          projectSessions={projectSessions}
          activeProjectSessionPath={activeProjectSessionPath}
          onAddWorkspace={onAddWorkspace}
          onRemoveWorkspace={onRemoveWorkspace}
          onSelectAgent={onSelectProjectAgent}
          onSpawnAgent={onSpawnAgent}
          onRemoveAgent={onRemoveAgent}
          onSelectSession={onSelectProjectSession}
        />

        <SidebarPlayground
          threads={threads}
          selectedThreadId={selectedThreadId}
          isWorkMode={isWorkMode}
          isSettingsOpen={isSettingsOpen || isOrchestratorOpen}
          onNewChat={onNewChat}
          onSelectChat={onSelectChat}
          onRenameChat={onRenameChat}
          onDeleteChat={onDeleteChat}
        />
      </div>

      <div className="flex items-center gap-1 border-t border-[var(--border-hairline)] px-2 py-2">
        <button
          type="button"
          className={`flex flex-1 items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13px] transition ${
            isSettingsOpen
              ? "bg-[var(--bg-active)] font-medium text-[var(--text-primary)]"
              : "text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          }`}
          onClick={onOpenSettings}
          aria-current={isSettingsOpen ? "page" : undefined}
          aria-label="Open settings"
        >
          <SettingsIcon className="h-4 w-4 opacity-75" />
          <span>Settings</span>
        </button>
        {onToggleAppearance ? (
          <button
            type="button"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            onClick={onToggleAppearance}
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            title={isDark ? "Switch to light mode" : "Switch to dark mode"}
          >
            {isDark ? <SunIcon className="h-4 w-4" /> : <MoonIcon className="h-4 w-4" />}
          </button>
        ) : null}
      </div>
    </aside>
  );
});

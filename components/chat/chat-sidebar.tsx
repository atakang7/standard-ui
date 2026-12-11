"use client";

import { memo, useMemo, useState } from "react";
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
  SearchIcon,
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
  const [isSearching, setIsSearching] = useState(false);
  const [query, setQuery] = useState("");
  const visibleThreads = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return needle ? threads.filter((thread) => thread.title.toLowerCase().includes(needle)) : threads;
  }, [threads, query]);
  const navRow =
    "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[15px] text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]";
  const navRowActive = navRow + " bg-[var(--bg-active)]";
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

  function closeSearch() {
    setIsSearching(false);
    setQuery("");
  }

  return (
    <aside className={className} aria-label="Conversation sidebar">
      <div className="flex h-12 shrink-0 items-center justify-between px-3">
        <span className="inline-flex items-center gap-2 text-[16px] font-medium text-[var(--text-primary)]">
          <span aria-hidden="true" className="text-[18px] leading-none text-[var(--accent)]">✻</span>
          OAI
        </span>
        <button
          type="button"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          onClick={onToggleCollapse}
          aria-label="Collapse sidebar"
          title="Collapse sidebar"
        >
          <SidebarToggleIcon className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex flex-col gap-0.5 px-2 pb-2" aria-label="Primary">
        <button type="button" className={navRow} onClick={onNewChat}>
          <PlusIcon className="h-[18px] w-[18px]" />
          <span>New</span>
        </button>
        {isSearching ? (
          <div className="flex items-center gap-3 rounded-lg bg-[var(--bg-active)] px-3 py-2">
            <SearchIcon className="h-[18px] w-[18px] text-[var(--text-muted)]" />
            <input
              type="search"
              className="min-w-0 flex-1 bg-transparent text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-subtle)] outline-none"
              placeholder="Search chats"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => event.key === "Escape" && closeSearch()}
              onBlur={() => !query && closeSearch()}
              aria-label="Search chats"
              data-ignore-global-keys="1"
              autoFocus
            />
          </div>
        ) : (
          <button type="button" className={navRow} onClick={() => setIsSearching(true)}>
            <SearchIcon className="h-[18px] w-[18px]" />
            <span>Search</span>
          </button>
        )}
        {onOpenOrchestrator ? (
          <button
            type="button"
            className={isOrchestratorOpen ? navRowActive : navRow}
            onClick={onOpenOrchestrator}
            aria-current={isOrchestratorOpen ? "page" : undefined}
          >
            <OrchestratorIcon className="h-[18px] w-[18px]" />
            <span>Orchestrator</span>
          </button>
        ) : null}
      </nav>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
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
          threads={visibleThreads}
          isFiltered={Boolean(query.trim())}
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
          className={`flex flex-1 items-center gap-3 rounded-lg px-2 py-1.5 text-left transition ${
            isSettingsOpen ? "bg-[var(--bg-active)]" : "hover:bg-[var(--bg-hover)]"
          }`}
          onClick={onOpenSettings}
          aria-current={isSettingsOpen ? "page" : undefined}
          aria-label="Open settings"
        >
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[13px] font-medium text-white">
            O
          </span>
          <span className="min-w-0 flex-1 truncate text-[15px] text-[var(--text-primary)]">
            OAI <span className="text-[13px] text-[var(--text-subtle)]">· OpenRouter</span>
          </span>
          <SettingsIcon className="h-4 w-4 text-[var(--text-muted)]" />
        </button>
        {onToggleAppearance ? (
          <button
            type="button"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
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

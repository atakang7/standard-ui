"use client";

import { memo, useCallback, useEffect, useState } from "react";
import type { ChatThread } from "../../lib/types";
import { EditIcon, FolderIcon, PlusIcon, SettingsIcon, SidebarToggleIcon, TrashIcon } from "./ui-icons";
import type { ProviderTheme } from "./providers";
import type { AxonSessionSummary } from "./axon-workbench";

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
  onOpenSettings: () => void;
  isWorkMode: boolean;
  selectedProjectId: string;
  projectSessions: AxonSessionSummary[];
  activeProjectSessionPath: string;
  onOpenChat: () => void;
  onSelectProject: (projectId: string) => void;
  onSelectProjectSession: (sessionPath: string) => void;
  onProjectsChanged: () => void;
};

type AxonProject = { id: string; name: string; path: string; managed?: boolean };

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
  onOpenSettings,
  isWorkMode,
  selectedProjectId,
  projectSessions,
  activeProjectSessionPath,
  onOpenChat,
  onSelectProject,
  onSelectProjectSession,
  onProjectsChanged,
}: ChatSidebarProps) {
  const [editingThreadId, setEditingThreadId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [projects, setProjects] = useState<AxonProject[]>([]);
  const [projectStatus, setProjectStatus] = useState("");
  const [projectBusy, setProjectBusy] = useState(false);

  const loadProjects = useCallback(async () => {
    const response = await fetch("/api/axon/projects", { cache: "no-store" });
    const payload = (await response.json()) as { projects?: AxonProject[]; error?: string };
    if (!response.ok) throw new Error(payload.error || "Unable to load projects.");
    setProjects(Array.isArray(payload.projects) ? payload.projects : []);
  }, []);

  useEffect(() => {
    void loadProjects().catch(() => setProjects([]));
  }, [loadProjects]);

  async function pickAndAddProject() {
    if (projectBusy) return;
    setProjectBusy(true);
    setProjectStatus("");
    try {
      const pickRes = await fetch("/api/axon/projects/pick", { method: "POST" });
      const pickPayload = (await pickRes.json()) as { path?: string; cancelled?: boolean; error?: string };
      if (!pickRes.ok) throw new Error(pickPayload.error || "Unable to open folder picker.");
      if (pickPayload.cancelled || !pickPayload.path) return;

      const addRes = await fetch("/api/axon/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: pickPayload.path }),
      });
      const addPayload = (await addRes.json()) as { project?: AxonProject; error?: string };
      if (!addRes.ok || !addPayload.project) throw new Error(addPayload.error || "Unable to add project.");
      await loadProjects();
      onProjectsChanged();
      onSelectProject(addPayload.project.id);
    } catch (error) {
      setProjectStatus(error instanceof Error ? error.message : "Unable to add project.");
    } finally {
      setProjectBusy(false);
    }
  }

  async function removeProject(projectId: string) {
    setProjectStatus("");
    try {
      const response = await fetch(`/api/axon/projects?id=${encodeURIComponent(projectId)}`, { method: "DELETE" });
      if (!response.ok) return;
      await loadProjects();
      onProjectsChanged();
      if (isWorkMode && selectedProjectId === projectId) {
        onOpenChat();
      }
    } catch {
      // ignore transient delete failure
    }
  }

  useEffect(() => {
    if (!editingThreadId) return;
    if (threads.some((thread) => thread.id === editingThreadId)) return;
    setEditingThreadId(null);
    setEditingTitle("");
  }, [threads, editingThreadId]);

  function beginRename(thread: ChatThread) {
    setEditingThreadId(thread.id);
    setEditingTitle(thread.title);
  }

  function finishRename(threadId: string) {
    const normalized = editingTitle.replace(/\s+/g, " ").trim();
    if (normalized) {
      onRenameChat(threadId, normalized);
    }
    setEditingThreadId(null);
    setEditingTitle("");
  }

  function cancelRename() {
    setEditingThreadId(null);
    setEditingTitle("");
  }

  const collapseButtonClass = theme.isDark
    ? "inline-flex h-7 w-7 items-center justify-center rounded-md bg-[#2b2a27] text-[#d8d1c4] transition hover:bg-[#34332e]"
    : "inline-flex h-7 w-7 items-center justify-center rounded-md bg-[#fbfaf6] text-[#6a665d] transition hover:bg-[#f2f1ed]";
  const collapsedSquareButtonClass = theme.isDark
    ? "inline-flex h-8 w-full items-center justify-center rounded-md border border-[#3a3934] bg-[#2b2a27] text-[#d8d1c4] transition hover:bg-[#34332e]"
    : "inline-flex h-8 w-full items-center justify-center rounded-md border border-[#d8d6cf] bg-[#fbfaf6] text-[#6a665d] transition hover:bg-[#f2f1ed]";
  const brandClass = theme.isDark
    ? "px-1 text-[11px] font-semibold tracking-[0.2em] text-[#cdc6b9]"
    : "px-1 text-[11px] font-semibold tracking-[0.2em] text-[#5f5b53]";

  if (isCollapsed) {
    return (
      <aside className={className} aria-label="Conversation sidebar">
        <div className="flex h-full flex-col px-1.5 py-2">
          <div className="flex w-full flex-col gap-1.5">
            <button
              type="button"
              className={collapsedSquareButtonClass}
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
            >
              <SidebarToggleIcon className="h-4 w-4" collapsed />
            </button>
            <button
              type="button"
              className={collapsedSquareButtonClass}
              onClick={onNewChat}
              aria-label="New chat"
            >
              <PlusIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              className={collapsedSquareButtonClass}
              onClick={onOpenChat}
              aria-label="Chat"
              aria-current={!isWorkMode ? "page" : undefined}
            >
              <span className="text-xs font-semibold">C</span>
            </button>
            <button
              type="button"
              className={collapsedSquareButtonClass}
              onClick={() => projects[0] && onSelectProject(projects[0].id)}
              aria-label="Work projects"
              aria-current={isWorkMode ? "page" : undefined}
              disabled={!projects.length}
            >
              <FolderIcon className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-auto flex w-full flex-col">
            <button
              type="button"
              className={collapsedSquareButtonClass}
              onClick={onOpenSettings}
              aria-label="Open settings"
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
      <nav className="px-2 py-2" aria-label="Primary">
        <div className="mb-1.5 flex items-center justify-between px-1">
          <span className={brandClass}>OAI</span>
          <button
            type="button"
            className={collapseButtonClass}
            onClick={onToggleCollapse}
            aria-label="Collapse sidebar"
          >
            <SidebarToggleIcon className="h-4 w-4" />
          </button>
        </div>
        <div className="flex items-center gap-1.5">
          <button type="button" className={theme.sidebar.newChatButton + " flex-1"} onClick={onNewChat}>
            <PlusIcon className="h-4 w-4" />
            <span>New chat</span>
          </button>
        </div>

        <button
          type="button"
          className={`mt-1.5 flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium transition ${
            !isWorkMode && !isSettingsOpen
              ? theme.sidebar.threadButtonActive
              : theme.sidebar.threadButtonIdle
          }`}
          onClick={onOpenChat}
          aria-current={!isWorkMode && !isSettingsOpen ? "page" : undefined}
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-gradient-to-br from-[#63a8ff] to-[#6d5ce8] text-[11px] font-bold text-white">AI</span>
          <span>Chat</span>
        </button>
      </nav>

      <section className="px-2 pb-2" aria-labelledby="sidebar-projects-heading">
        <div className="flex items-center justify-between px-2 py-1.5">
          <p id="sidebar-projects-heading" className="text-[11px] font-semibold uppercase tracking-[0.12em] opacity-55">Projects</p>
        </div>

        <button
          type="button"
          className={`mb-1 flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] transition disabled:opacity-60 ${theme.sidebar.threadButtonIdle}`}
          aria-label="New project"
          title="Choose a project folder"
          disabled={projectBusy}
          onClick={() => void pickAndAddProject()}
        >
          <span className="flex h-5 w-5 items-center justify-center rounded-md border border-current/20"><PlusIcon className="h-3.5 w-3.5" /></span>
          <span>{projectBusy ? "Choosing folder…" : "New project"}</span>
        </button>
        {projectStatus ? <p className="px-2.5 pb-1 text-[11px] text-[#c66f4e]">{projectStatus}</p> : null}

        <div className="space-y-0.5">
          {projects.map((project) => {
            const active = isWorkMode && selectedProjectId === project.id && !isSettingsOpen;
            return (
              <div key={project.id} className="space-y-0.5">
                <div className="group relative">
                  <button
                    type="button"
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] transition ${active ? theme.sidebar.threadButtonActive : theme.sidebar.threadButtonIdle}`}
                    onClick={() => onSelectProject(project.id)}
                    aria-current={active ? "page" : undefined}
                    title={project.path}
                  >
                    <FolderIcon className={`h-4 w-4 shrink-0 ${active ? "text-[#7771e8]" : "opacity-55"}`} />
                    <span className={`min-w-0 flex-1 truncate ${project.managed !== false ? "pr-6" : ""}`}>{project.name}</span>
                  </button>
                  {project.managed !== false ? (
                    <button
                      type="button"
                      className={`absolute right-1.5 top-1/2 -translate-y-1/2 opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100 ${theme.sidebar.deleteButton}`}
                      onClick={() => void removeProject(project.id)}
                      aria-label={`Remove ${project.name}`}
                      title={`Remove ${project.name}`}
                    >
                      <TrashIcon className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
                {active ? (
                  <div
                    className={`ml-4 space-y-0.5 border-l pl-2 ${theme.isDark ? "border-[#3b3934]" : "border-[#dfdcd5]"}`}
                    role="list"
                    aria-label={`${project.name} conversations`}
                  >
                    {projectSessions.length ? (
                      projectSessions.map((session) => {
                        const isSessionActive = activeProjectSessionPath
                          ? session.path.toLowerCase() === activeProjectSessionPath.toLowerCase()
                          : session.current;
                        return (
                          <button
                            key={session.path}
                            type="button"
                            className={`w-full truncate rounded-md px-2 py-1.5 text-left text-[12px] leading-[1.1rem] transition ${
                              isSessionActive ? theme.sidebar.threadButtonActive : theme.sidebar.threadButtonIdle
                            }`}
                            onClick={() => onSelectProjectSession(session.path)}
                            aria-current={isSessionActive ? "page" : undefined}
                            title={session.title}
                          >
                            {session.title}
                          </button>
                        );
                      })
                    ) : (
                      <p className="px-2 py-1 text-[11px] opacity-50">No conversations yet</p>
                    )}
                  </div>
                ) : null}
              </div>
            );
          })}
          {!projects.length ? <p className="px-2.5 py-2 text-xs opacity-55">No projects yet</p> : null}
        </div>
      </section>

      <p id="sidebar-recents-heading" className={theme.sidebar.recentsLabel}>
        Recents
      </p>

      <div
        className="min-h-0 flex-1 space-y-px overflow-y-auto px-2 pb-2"
        role="list"
        aria-labelledby="sidebar-recents-heading"
      >
        {!threads.length ? <p className={theme.sidebar.emptyText}>No chats yet</p> : null}
        {threads.map((thread) => {
          const isActive = !isWorkMode && !isSettingsOpen && thread.id === selectedThreadId;
          const isEditing = editingThreadId === thread.id;
          return (
            <div key={thread.id} className="group relative">
              {isEditing ? (
                <form
                  className={theme.sidebar.renameForm}
                  onSubmit={(event) => {
                    event.preventDefault();
                    finishRename(thread.id);
                  }}
                >
                  <input
                    type="text"
                    className={theme.sidebar.renameInput}
                    value={editingTitle}
                    onChange={(event) => setEditingTitle(event.target.value)}
                    onBlur={() => finishRename(thread.id)}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") {
                        event.preventDefault();
                        cancelRename();
                      }
                    }}
                    aria-label="Rename chat"
                    autoFocus
                  />
                </form>
              ) : (
                <>
                  <button
                    type="button"
                    className={`w-full rounded-lg px-2.5 py-1.5 text-left transition ${isActive ? theme.sidebar.threadButtonActive : theme.sidebar.threadButtonIdle
                      }`}
                    onClick={() => onSelectChat(thread.id)}
                    onDoubleClick={() => beginRename(thread)}
                    aria-current={isActive ? "page" : undefined}
                    aria-label={`Open chat ${thread.title}`}
                    title={thread.title}
                  >
                    <div className="truncate pr-10 text-[13px] leading-[1.1rem]">{thread.title}</div>
                  </button>

                  <div className="absolute right-1 top-1 inline-flex items-center gap-0.5 opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100">
                    <button
                      type="button"
                      className={theme.sidebar.deleteButton}
                      onClick={() => beginRename(thread)}
                      aria-label={`Rename ${thread.title}`}
                    >
                      <EditIcon className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      className={theme.sidebar.deleteButton}
                      onClick={() => onDeleteChat(thread.id)}
                      aria-label={`Delete ${thread.title}`}
                    >
                      <TrashIcon className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>

      <div className={theme.sidebar.footerSection}>
        <button
          type="button"
          className={isSettingsOpen ? theme.sidebar.footerButtonActive : theme.sidebar.footerButton}
          onClick={onOpenSettings}
          aria-current={isSettingsOpen ? "page" : undefined}
          aria-label="Open settings"
        >
          <SettingsIcon className="h-4.5 w-4.5" />
          <span>Settings</span>
        </button>
      </div>
    </aside>
  );
},
function areSidebarPropsEqual(prev, next) {
  if (prev.className !== next.className) return false;
  if (prev.theme !== next.theme) return false;
  if (prev.selectedThreadId !== next.selectedThreadId) return false;
  if (prev.isSettingsOpen !== next.isSettingsOpen) return false;
  if (prev.onSelectChat !== next.onSelectChat) return false;
  if (prev.onRenameChat !== next.onRenameChat) return false;
  if (prev.onDeleteChat !== next.onDeleteChat) return false;
  if (prev.onNewChat !== next.onNewChat) return false;
  if (prev.isCollapsed !== next.isCollapsed) return false;
  if (prev.onToggleCollapse !== next.onToggleCollapse) return false;
  if (prev.onOpenSettings !== next.onOpenSettings) return false;
  if (prev.isWorkMode !== next.isWorkMode) return false;
  if (prev.selectedProjectId !== next.selectedProjectId) return false;
  if (prev.activeProjectSessionPath !== next.activeProjectSessionPath) return false;
  if (prev.projectSessions !== next.projectSessions) return false;
  if (prev.onOpenChat !== next.onOpenChat) return false;
  if (prev.onSelectProject !== next.onSelectProject) return false;
  if (prev.onSelectProjectSession !== next.onSelectProjectSession) return false;
  if (prev.onProjectsChanged !== next.onProjectsChanged) return false;
  if (prev.threads.length !== next.threads.length) return false;

  for (let index = 0; index < prev.threads.length; index += 1) {
    const prevThread = prev.threads[index];
    const nextThread = next.threads[index];
    if (
      prevThread.id !== nextThread.id ||
      prevThread.title !== nextThread.title ||
      prevThread.updatedAt !== nextThread.updatedAt
    ) {
      return false;
    }
  }

  return true;
});

"use client";

import { memo, useEffect, useState } from "react";
import type { ChatThread } from "../../lib/types";
import { ChevronDownIcon, EditIcon, PlusIcon, TrashIcon } from "./ui-icons";

function formatThreadTime(value?: number | string): string {
  if (value === undefined || value === null || value === "") return "";
  const ts = typeof value === "number" ? value : Date.parse(value);
  if (Number.isNaN(ts)) return "";
  const now = new Date();
  const d = new Date(ts);
  const diffMin = Math.max(0, Math.round((now.getTime() - ts) / 60000));
  if (diffMin < 1) return "now";
  if (diffMin < 60) return `${diffMin}m`;
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
  const days = Math.floor((now.getTime() - ts) / 86400000);
  if (days < 7) return d.toLocaleDateString([], { weekday: "short" });
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

type SidebarPlaygroundProps = {
  threads: ChatThread[];
  isFiltered?: boolean;
  selectedThreadId: string;
  isWorkMode: boolean;
  isSettingsOpen: boolean;
  onNewChat: () => void;
  onSelectChat: (threadId: string) => void;
  onRenameChat: (threadId: string, title: string) => void;
  onDeleteChat: (threadId: string) => void;
};

export const SidebarPlayground = memo(function SidebarPlayground({
  threads,
  isFiltered = false,
  selectedThreadId,
  isWorkMode,
  isSettingsOpen,
  onNewChat,
  onSelectChat,
  onRenameChat,
  onDeleteChat,
}: SidebarPlaygroundProps) {
  const [editingThreadId, setEditingThreadId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [isOpen, setIsOpen] = useState(true);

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
    if (normalized) onRenameChat(threadId, normalized);
    setEditingThreadId(null);
    setEditingTitle("");
  }

  function cancelRename() {
    setEditingThreadId(null);
    setEditingTitle("");
  }

  return (
    <section className="mt-3" aria-labelledby="sidebar-recents-heading">
      <div className="group/header mb-0.5 flex items-center justify-between px-3 pt-2">
        <button
          type="button"
          id="sidebar-recents-heading"
          className="inline-flex items-center gap-1 text-[13px] font-medium text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
          onClick={() => setIsOpen((value) => !value)}
          aria-expanded={isOpen}
        >
          Chats
          <ChevronDownIcon className={`h-3 w-3 transition ${isOpen ? "" : "-rotate-90"}`} />
        </button>
        <button
          type="button"
          className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-muted)] opacity-0 transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] group-hover/header:opacity-100 focus:opacity-100"
          onClick={onNewChat}
          aria-label="New conversation"
          title="New conversation"
        >
          <PlusIcon className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="space-y-0.5" role="list" aria-labelledby="sidebar-recents-heading" hidden={!isOpen}>
        {!threads.length ? (
          <p className="px-3 py-1 text-[13px] text-[var(--text-subtle)]">{isFiltered ? "No matching chats" : "No conversations yet"}</p>
        ) : null}

        {threads.map((thread) => {
          const isActive = !isWorkMode && !isSettingsOpen && thread.id === selectedThreadId;
          const isEditing = editingThreadId === thread.id;

          return (
            <div key={thread.id} className="group relative">
              {isEditing ? (
                <form
                  className="rounded-lg bg-[var(--bg-elevated)] p-0.5 ring-1 ring-[var(--border-strong)]"
                  onSubmit={(event) => {
                    event.preventDefault();
                    finishRename(thread.id);
                  }}
                >
                  <input
                    type="text"
                    className="h-7 w-full rounded-md bg-[var(--bg-canvas)] px-2 text-[13px] text-[var(--text-primary)] outline-none"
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
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left transition ${
                      isActive
                        ? "bg-[var(--bg-active)] text-[var(--text-primary)]"
                        : "text-[var(--text-primary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    }`}
                    onClick={() => onSelectChat(thread.id)}
                    onDoubleClick={() => beginRename(thread)}
                    aria-current={isActive ? "page" : undefined}
                    aria-label={`Open chat ${thread.title}`}
                    title={thread.title}
                  >
                    <span className="min-w-0 truncate text-[15px] leading-5">{thread.title}</span>
                    <span className="shrink-0 text-[11px] tabular-nums text-[var(--text-subtle)] transition-opacity group-hover:opacity-0 group-focus-within:opacity-0">
                      {formatThreadTime(thread.updatedAt)}
                    </span>
                  </button>

                  <div className="absolute right-1 top-1/2 inline-flex -translate-y-1/2 items-center gap-0.5 opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100">
                    <button
                      type="button"
                      className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-muted)] transition hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)]"
                      onClick={() => beginRename(thread)}
                      aria-label={`Rename ${thread.title}`}
                    >
                      <EditIcon className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-muted)] transition hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)]"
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
    </section>
  );
});

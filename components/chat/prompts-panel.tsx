"use client";

import { useCallback, useEffect, useState, type KeyboardEvent } from "react";
import { FileIcon, PlusIcon, TrashIcon } from "./ui-icons";

type PromptFile = {
  filename: string;
  content: string;
  updatedAt: string;
  fullPath: string;
};

export function PromptsPanel({
  refreshNonce = 0,
  onCountChange,
}: {
  refreshNonce?: number;
  onCountChange?: (count: number) => void;
}) {
  const [directory, setDirectory] = useState("");
  const [files, setFiles] = useState<PromptFile[]>([]);
  const [selectedName, setSelectedName] = useState("");
  const [draft, setDraft] = useState("");
  const [creating, setCreating] = useState(false);
  const [newFilename, setNewFilename] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/orchestrator/prompts", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { directory?: string; files?: PromptFile[] };
      const list = Array.isArray(data.files) ? data.files : [];
      setDirectory(data.directory || "");
      setFiles(list);
      onCountChange?.(list.length);
      setSelectedName((prev) => {
        const active = list.find((f) => f.filename === prev) || list[0];
        if (active) {
          setDraft(active.content);
          return active.filename;
        }
        setDraft("");
        return "";
      });
    } catch {
      // ignore transient error
    }
  }, [onCountChange]);

  useEffect(() => {
    void load();
  }, [load, refreshNonce]);

  const activeFile = files.find((f) => f.filename === selectedName) ?? null;
  const isDirty = activeFile ? draft !== activeFile.content : false;

  function selectFile(file: PromptFile) {
    setCreating(false);
    setSelectedName(file.filename);
    setDraft(file.content);
    setSavedNotice("");
    setError("");
  }

  async function saveCurrent(filenameOverride?: string, contentOverride?: string) {
    const targetName = (filenameOverride ?? selectedName).trim();
    const targetContent = contentOverride ?? draft;
    if (!targetName || saving) return;
    setSaving(true);
    setError("");
    setSavedNotice("");
    try {
      const res = await fetch("/api/orchestrator/prompts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: targetName, content: targetContent }),
      });
      const data = (await res.json()) as { file?: PromptFile; files?: PromptFile[]; error?: string };
      if (!res.ok) throw new Error(data.error || "Unable to save prompt file.");
      const list = Array.isArray(data.files) ? data.files : files;
      setFiles(list);
      onCountChange?.(list.length);
      if (data.file) {
        setSelectedName(data.file.filename);
        setDraft(data.file.content);
      }
      setCreating(false);
      setNewFilename("");
      setSavedNotice("Saved");
      window.setTimeout(() => setSavedNotice(""), 1600);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save.");
    } finally {
      setSaving(false);
    }
  }

  async function removeFile(filename: string) {
    setError("");
    try {
      const res = await fetch(`/api/orchestrator/prompts?filename=${encodeURIComponent(filename)}`, {
        method: "DELETE",
      });
      if (!res.ok) return;
      const data = (await res.json()) as { files?: PromptFile[] };
      const list = Array.isArray(data.files) ? data.files : [];
      setFiles(list);
      onCountChange?.(list.length);
      if (selectedName === filename) {
        const next = list[0];
        setSelectedName(next?.filename || "");
        setDraft(next?.content || "");
      }
    } catch {
      // ignore
    }
  }

  function handleEditorKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      void saveCurrent();
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-3 py-2">
        <span className="text-[12px] text-[var(--text-muted)]">
          Loaded live into every turn
        </span>
        <button
          type="button"
          onClick={() => {
            setCreating((v) => !v);
            setNewFilename("");
            setError("");
          }}
          className="inline-flex h-6 items-center gap-1 rounded-md px-2 text-[12px] font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <PlusIcon className="h-3.5 w-3.5" />
          <span>New .md</span>
        </button>
      </div>

      {creating ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newFilename.trim()) return;
            const title = newFilename.trim().replace(/\.md$/i, "");
            void saveCurrent(newFilename.trim(), `# ${title}\n\nWrite capabilities, rules, or context here.\n`);
          }}
          className="flex items-center gap-1.5 border-b border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-2"
        >
          <input
            value={newFilename}
            onChange={(e) => setNewFilename(e.target.value)}
            placeholder="e.g. my-website.md"
            autoFocus
            className="min-w-0 flex-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-1 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-subtle)] outline-none focus:border-[var(--accent)]"
          />
          <button
            type="submit"
            disabled={!newFilename.trim() || saving}
            className="rounded-md bg-[var(--text-primary)] px-2.5 py-1 text-[12px] font-medium text-[var(--bg-canvas)] disabled:opacity-40"
          >
            Create
          </button>
        </form>
      ) : null}

      <div className="flex flex-wrap gap-1 border-b border-[var(--border-hairline)] px-3 py-2">
        {files.map((file) => {
          const selected = file.filename === selectedName;
          return (
            <div
              key={file.filename}
              className={`group flex items-center rounded-md border transition ${
                selected
                  ? "border-[var(--border-strong)] bg-[var(--bg-active)] text-[var(--text-primary)]"
                  : "border-transparent bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              }`}
            >
              <button
                type="button"
                onClick={() => selectFile(file)}
                className="flex items-center gap-1.5 px-2 py-1 text-[12px] font-medium"
              >
                <FileIcon className="h-3 w-3 shrink-0 opacity-75" />
                <span className="max-w-[140px] truncate">{file.filename}</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void removeFile(file.filename);
                }}
                aria-label={`Delete ${file.filename}`}
                title={`Delete ${file.filename}`}
                className="mr-1 inline-flex h-4 w-4 items-center justify-center rounded opacity-0 transition hover:text-[var(--danger)] group-hover:opacity-100"
              >
                <TrashIcon className="h-3 w-3" />
              </button>
            </div>
          );
        })}
      </div>

      {activeFile ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleEditorKeyDown}
            spellCheck={false}
            aria-label={`Edit ${activeFile.filename}`}
            className="min-h-0 flex-1 resize-none bg-[var(--bg-canvas)] p-3 font-mono text-[12.5px] leading-6 text-[var(--text-primary)] outline-none"
          />
          <div className="flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-rail)] px-3 py-2">
            <span className="truncate text-[11px] text-[var(--text-muted)]" title={directory}>
              {error ? (
                <span className="text-[var(--danger)]">{error}</span>
              ) : savedNotice ? (
                <span className="text-[var(--status-working)]">{savedNotice}</span>
              ) : isDirty ? (
                "Unsaved changes (Ctrl+S)"
              ) : (
                ".standard-ui/orchestrator/instructions/"
              )}
            </span>
            <button
              type="button"
              disabled={!isDirty || saving}
              onClick={() => void saveCurrent()}
              className="shrink-0 rounded-md bg-[var(--text-primary)] px-3 py-1 text-[12px] font-medium text-[var(--bg-canvas)] transition hover:opacity-90 disabled:opacity-35"
            >
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 items-center justify-center p-4 text-center text-[12px] text-[var(--text-muted)]">
          Create a .md file to define instructions, context, or boundaries.
        </div>
      )}
    </div>
  );
}

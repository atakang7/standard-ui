"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

type AxonProject = {
  id: string;
  name: string;
  path: string;
  managed?: boolean;
};

export function AxonProjectsSettings({
  isDark,
  onProjectsChanged,
}: {
  isDark: boolean;
  onProjectsChanged?: () => void;
}) {
  const [projects, setProjects] = useState<AxonProject[]>([]);
  const [name, setName] = useState("");
  const [projectPath, setProjectPath] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const response = await fetch("/api/axon/projects", { cache: "no-store" });
    const payload = (await response.json()) as { projects?: AxonProject[]; error?: string };
    if (!response.ok) throw new Error(payload.error || "Unable to load Axon projects.");
    setProjects(Array.isArray(payload.projects) ? payload.projects : []);
  }, []);

  useEffect(() => {
    void load().catch((error) => setStatus(error instanceof Error ? error.message : "Unable to load projects."));
  }, [load]);

  async function chooseFolder() {
    if (busy) return;
    setBusy(true);
    setStatus("");
    try {
      const pickRes = await fetch("/api/axon/projects/pick", { method: "POST" });
      const pickPayload = (await pickRes.json()) as { path?: string; cancelled?: boolean; error?: string };
      if (!pickRes.ok) throw new Error(pickPayload.error || "Unable to open folder picker.");
      if (pickPayload.cancelled || !pickPayload.path) return;
      const addRes = await fetch("/api/axon/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: pickPayload.path, name }),
      });
      const addPayload = (await addRes.json()) as { error?: string };
      if (!addRes.ok) throw new Error(addPayload.error || "Unable to add project.");
      setName("");
      setProjectPath("");
      setStatus("Project added.");
      await load();
      onProjectsChanged?.();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Unable to add project.");
    } finally {
      setBusy(false);
    }
  }

  async function addProject(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setStatus("");
    try {
      const response = await fetch("/api/axon/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: projectPath, name }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error || "Unable to add project.");
      setName("");
      setProjectPath("");
      setStatus("Project added. Select Axon in chat, then choose this project.");
      await load();
      onProjectsChanged?.();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Unable to add project.");
    } finally {
      setBusy(false);
    }
  }

  async function removeProject(project: AxonProject) {
    setBusy(true);
    setStatus("");
    try {
      const response = await fetch(`/api/axon/projects?id=${encodeURIComponent(project.id)}`, { method: "DELETE" });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error || "Unable to remove project.");
      await load();
      onProjectsChanged?.();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Unable to remove project.");
    } finally {
      setBusy(false);
    }
  }

  const inputClass =
    "w-full rounded-lg border px-3 py-2 text-[13px] outline-none transition " +
    (isDark
      ? "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)] placeholder:text-[var(--text-subtle)] focus:border-[var(--accent)]"
      : "border-[var(--border-hairline)] bg-white text-[var(--text-primary)] placeholder:text-[var(--text-subtle)] focus:border-[var(--accent)]");

  return (
    <>
      <h3 className={"text-[16px] font-medium tracking-[-0.01em] " + "text-[var(--text-primary)]"}>
        Workspaces
      </h3>
      <p className={"mt-1 text-[13px] " + "text-[var(--text-muted)]"}>
        Add local coding workspaces. Each workspace can run multiple isolated Axon agents from the sidebar or tab strip.
      </p>

      <div className="mt-4 space-y-2">
        {projects.map((project) => (
          <article
            key={project.id}
            className={
              "flex items-start justify-between gap-3 rounded-xl border px-3.5 py-3 " +
              (isDark ? "border-[var(--border-hairline)] bg-[var(--bg-elevated)]" : "border-[var(--border-hairline)] bg-[var(--bg-rail)]")
            }
          >
            <div className="min-w-0">
              <p className={"text-[13px] font-medium " + "text-[var(--text-primary)]"}>{project.name}</p>
              <p className={"mt-0.5 break-all text-[12px] " + "text-[var(--text-muted)]"}>{project.path}</p>
            </div>
            {project.managed === false ? (
              <span className={"text-[11px] font-medium " + "text-[var(--text-subtle)]"}>Default</span>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => void removeProject(project)}
                className={
                  "rounded-lg border px-2.5 py-1 text-[12px] font-medium transition " +
                  (isDark
                    ? "border-[#5C2B29] text-[#F28B82] hover:bg-[#2A1718]"
                    : "border-[#F5C2C0] text-[#B3261E] hover:bg-[#FCE8E6]")
                }
              >
                Remove
              </button>
            )}
          </article>
        ))}
      </div>

      <form className="mt-5 grid gap-3 sm:grid-cols-2" onSubmit={addProject}>
        <label className="space-y-1.5">
          <span className={"text-[12px] font-medium " + "text-[var(--text-subtle)]"}>Name (optional)</span>
          <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} placeholder="My app" />
        </label>
        <label className="space-y-1.5">
          <span className={"text-[12px] font-medium " + "text-[var(--text-subtle)]"}>Absolute project path</span>
          <input className={inputClass} value={projectPath} onChange={(event) => setProjectPath(event.target.value)} placeholder="C:\\code\\my-app" required />
        </label>
        <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void chooseFolder()}
            className={
              "rounded-lg px-3.5 py-2 text-[13px] font-medium transition " +
              (isDark ? "bg-[var(--accent)] text-white hover:bg-white" : "bg-[var(--accent)] text-white hover:bg-[var(--border-strong)]")
            }
          >
            {busy ? "Opening…" : "Choose folder…"}
          </button>
          {projectPath.trim() ? (
            <button
              type="submit"
              disabled={busy}
              className={
                "rounded-lg border px-3.5 py-2 text-[13px] font-medium transition " +
                (isDark
                  ? "border-[var(--border-hairline)] text-[var(--text-subtle)] hover:bg-[#222326]"
                  : "border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]")
              }
            >
              Add from path
            </button>
          ) : null}
          {status ? <p className={"w-full text-[12px] " + "text-[var(--text-muted)]"}>{status}</p> : null}
        </div>
      </form>
    </>
  );
}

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
    "w-full rounded-xl border px-3 py-2 text-sm outline-none " +
    (isDark
      ? "border-[#4a4841] bg-[#2d2b27] text-[#efe9de] placeholder:text-[#918a7f]"
      : "border-[#d6d2c9] bg-[#fffdf9] text-[#3b3832] placeholder:text-[#8b8478]");

  return (
    <>
      <h3 className={"text-lg font-semibold " + (isDark ? "text-[#efebe3]" : "text-[#34322d]")}>Axon projects</h3>
      <p className={"mt-1 text-sm " + (isDark ? "text-[#a9a193]" : "text-[#6e675c]")}>Add local coding projects. When Axon is selected in chat, the model picker becomes a project picker.</p>

      <div className="mt-5 space-y-2">
        {projects.map((project) => (
          <article key={project.id} className={"flex items-start justify-between gap-3 rounded-xl border px-4 py-3 " + (isDark ? "border-[#43413c] bg-[#2a2926]" : "border-[#ddd9d1] bg-[#fbfaf6]")}>
            <div className="min-w-0">
              <p className={"text-sm font-semibold " + (isDark ? "text-[#efe9de]" : "text-[#3a362f]")}>{project.name}</p>
              <p className={"mt-1 break-all text-xs " + (isDark ? "text-[#b5aea0]" : "text-[#6a6257]")}>{project.path}</p>
            </div>
            {project.managed === false ? <span className={"text-xs " + (isDark ? "text-[#9f988b]" : "text-[#756f63]")}>Default</span> : (
              <button type="button" disabled={busy} onClick={() => void removeProject(project)} className={"rounded-lg border px-3 py-1.5 text-xs " + (isDark ? "border-[#5c463d] text-[#d8aa94]" : "border-[#e3c7bb] text-[#9f5134]")}>Remove</button>
            )}
          </article>
        ))}
      </div>

      <form className="mt-6 grid gap-3 sm:grid-cols-2" onSubmit={addProject}>
        <label className="space-y-1.5">
          <span className={"text-xs font-medium " + (isDark ? "text-[#c4bdb2]" : "text-[#655f54]")}>Name (optional)</span>
          <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} placeholder="My app" />
        </label>
        <label className="space-y-1.5">
          <span className={"text-xs font-medium " + (isDark ? "text-[#c4bdb2]" : "text-[#655f54]")}>Absolute project path</span>
          <input className={inputClass} value={projectPath} onChange={(event) => setProjectPath(event.target.value)} placeholder="C:\\code\\my-app" required />
        </label>
        <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
          <button type="button" disabled={busy} onClick={() => void chooseFolder()} className={"rounded-xl px-4 py-2 text-sm font-semibold " + (isDark ? "bg-[#d8d0c2] text-[#1f1d1a]" : "bg-[#2f2d28] text-[#f7f3eb]")}>{busy ? "Opening…" : "Choose folder…"}</button>
          {projectPath.trim() ? (
            <button type="submit" disabled={busy} className={"rounded-xl border px-4 py-2 text-sm font-medium " + (isDark ? "border-[#4a4841] text-[#d8d0c2]" : "border-[#d6d2c9] text-[#2f2d28]")}>Add from path</button>
          ) : null}
          {status ? <p className={"w-full text-sm " + (isDark ? "text-[#bcb6aa]" : "text-[#655f54]")}>{status}</p> : null}
        </div>
      </form>
    </>
  );
}

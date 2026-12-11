"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type AxonWorkspace = {
  id: string;
  name: string;
  path: string;
  managed?: boolean;
};

export type AxonAgentInfo = {
  id: string;
  alive: boolean;
  busy: boolean;
  status: "idle" | "working" | "done";
};

const DEFAULT_AGENTS: AxonAgentInfo[] = [
  { id: "main", alive: false, busy: false, status: "idle" },
];

export function normalizeAgentList(raw: unknown): AxonAgentInfo[] {
  const list = Array.isArray(raw) ? (raw as AxonAgentInfo[]) : [];
  if (list.some((agent) => agent.id === "main")) return list;
  return [{ id: "main", alive: false, busy: false, status: "idle" }, ...list];
}

export function formatAgentLabel(id: string): string {
  if (id === "main") return "main";
  const num = id.replace(/^agent-/, "").split("-")[0];
  return num ? `agent ${num}` : id;
}

export function useAxonWorkspaces({
  onProjectsChanged,
}: {
  onProjectsChanged?: () => void;
} = {}) {
  const [projects, setProjects] = useState<AxonWorkspace[]>([]);
  const [agentsByProject, setAgentsByProject] = useState<Record<string, AxonAgentInfo[]>>({});
  const [projectBusy, setProjectBusy] = useState(false);
  const [spawningProjectId, setSpawningProjectId] = useState<string | null>(null);
  const [workspaceError, setWorkspaceError] = useState("");
  const projectsRef = useRef<AxonWorkspace[]>([]);
  projectsRef.current = projects;

  const loadProjects = useCallback(async () => {
    const response = await fetch("/api/axon/projects", { cache: "no-store" });
    const payload = (await response.json()) as { projects?: AxonWorkspace[]; error?: string };
    if (!response.ok) throw new Error(payload.error || "Unable to load workspaces.");
    setProjects(Array.isArray(payload.projects) ? payload.projects : []);
  }, []);

  const refreshAgentsFor = useCallback(async (projectList: AxonWorkspace[]) => {
    if (!projectList.length) return;
    const entries = await Promise.all(
      projectList.map(async (project) => {
        try {
          const res = await fetch(`/api/axon/agents?projectId=${encodeURIComponent(project.id)}`, {
            cache: "no-store",
          });
          if (!res.ok) return null;
          const data = (await res.json()) as { agents?: AxonAgentInfo[] };
          return [project.id, normalizeAgentList(data.agents)] as const;
        } catch {
          return null;
        }
      })
    );
    setAgentsByProject((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const entry of entries) {
        if (!entry) continue;
        const [projectId, agents] = entry;
        if (JSON.stringify(prev[projectId]) !== JSON.stringify(agents)) {
          next[projectId] = agents;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, []);

  useEffect(() => {
    void loadProjects().catch(() => setProjects([]));
  }, [loadProjects]);

  useEffect(() => {
    void refreshAgentsFor(projects);
    if (!projects.length) return;
    const timer = window.setInterval(() => {
      void refreshAgentsFor(projectsRef.current);
    }, 2000);
    return () => window.clearInterval(timer);
  }, [projects, refreshAgentsFor]);

  const addWorkspaceFromPicker = useCallback(async (): Promise<AxonWorkspace | null> => {
    if (projectBusy) return null;
    setProjectBusy(true);
    setWorkspaceError("");
    try {
      const pickRes = await fetch("/api/axon/projects/pick", { method: "POST" });
      const pickPayload = (await pickRes.json()) as { path?: string; cancelled?: boolean; error?: string };
      if (!pickRes.ok) throw new Error(pickPayload.error || "Unable to open folder picker.");
      if (pickPayload.cancelled || !pickPayload.path) return null;

      const addRes = await fetch("/api/axon/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: pickPayload.path }),
      });
      const addPayload = (await addRes.json()) as { project?: AxonWorkspace; error?: string };
      if (!addRes.ok || !addPayload.project) throw new Error(addPayload.error || "Unable to add workspace.");
      await loadProjects();
      onProjectsChanged?.();
      return addPayload.project;
    } catch (error) {
      setWorkspaceError(error instanceof Error ? error.message : "Unable to add workspace.");
      return null;
    } finally {
      setProjectBusy(false);
    }
  }, [loadProjects, onProjectsChanged, projectBusy]);

  const removeWorkspace = useCallback(
    async (projectId: string): Promise<boolean> => {
      setWorkspaceError("");
      try {
        const response = await fetch(`/api/axon/projects?id=${encodeURIComponent(projectId)}`, {
          method: "DELETE",
        });
        if (!response.ok) return false;
        await loadProjects();
        onProjectsChanged?.();
        return true;
      } catch {
        return false;
      }
    },
    [loadProjects, onProjectsChanged]
  );

  const spawnAgent = useCallback(
    async (projectId: string): Promise<string | null> => {
      if (spawningProjectId === projectId) return null;
      setSpawningProjectId(projectId);
      setWorkspaceError("");
      try {
        const response = await fetch("/api/axon/agents", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ projectId }),
        });
        const payload = (await response.json()) as { agentId?: string; agents?: AxonAgentInfo[]; error?: string };
        if (!response.ok) throw new Error(payload.error || "Unable to start agent.");
        if (Array.isArray(payload.agents)) {
          setAgentsByProject((prev) => ({ ...prev, [projectId]: normalizeAgentList(payload.agents) }));
        } else {
          await refreshAgentsFor(projectsRef.current);
        }
        return payload.agentId ?? null;
      } catch (error) {
        setWorkspaceError(error instanceof Error ? error.message : "Unable to start agent.");
        return null;
      } finally {
        setSpawningProjectId((prev) => (prev === projectId ? null : prev));
      }
    },
    [refreshAgentsFor, spawningProjectId]
  );

  const removeAgent = useCallback(
    async (projectId: string, agentId: string): Promise<boolean> => {
      if (!agentId || agentId === "main") return false;
      setWorkspaceError("");
      try {
        const response = await fetch(
          `/api/axon/agents?projectId=${encodeURIComponent(projectId)}&agentId=${encodeURIComponent(agentId)}`,
          { method: "DELETE" }
        );
        const payload = (await response.json()) as { agents?: AxonAgentInfo[]; error?: string };
        if (!response.ok) throw new Error(payload.error || "Unable to stop agent.");
        if (Array.isArray(payload.agents)) {
          setAgentsByProject((prev) => ({ ...prev, [projectId]: normalizeAgentList(payload.agents) }));
        } else {
          await refreshAgentsFor(projectsRef.current);
        }
        return true;
      } catch (error) {
        setWorkspaceError(error instanceof Error ? error.message : "Unable to stop agent.");
        return false;
      }
    },
    [refreshAgentsFor]
  );

  const getProjectAgents = useCallback(
    (projectId: string): AxonAgentInfo[] => agentsByProject[projectId] ?? DEFAULT_AGENTS,
    [agentsByProject]
  );

  return {
    projects,
    agentsByProject,
    getProjectAgents,
    projectBusy,
    spawningProjectId,
    workspaceError,
    clearWorkspaceError: useCallback(() => setWorkspaceError(""), []),
    loadProjects,
    addWorkspaceFromPicker,
    removeWorkspace,
    spawnAgent,
    removeAgent,
  };
}

"use client";

import {
  KeyboardEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ChatView } from "../components/chat/chat-view";
import { OrchestratorView } from "../components/chat/orchestrator-view";
import { ChatSidebar } from "../components/chat/chat-sidebar";
import { ChatTopbar } from "../components/chat/chat-topbar";
import { SettingsView } from "../components/chat/settings-view";
import { ToastBanner } from "../components/shell/toast-banner";
import { AxonWorkbench, type AxonSessionSummary } from "../components/chat/axon-workbench";
import { useAttachments } from "../hooks/use-attachments";
import { useAxonWorkspaces } from "../hooks/use-axon-workspaces";
import type {
  AppView,
  UiError,
  UiErrorContext,
  UiErrorScope,
} from "../lib/types";
import { getProviderTheme } from "../components/chat/providers";
import { BOOT_PROMPT_MAX_CHARS } from "../lib/constants";
import { areAttachmentsEqual, createFriendlyUiError, supportsAttachmentKind } from "../lib/utils";
import { useChatPreferences } from "../hooks/use-chat-preferences";
import { useChatStreaming, useChatStreamingController } from "../hooks/use-chat-streaming";
import { useChatThreads } from "../hooks/use-chat-threads";
import { useProviderSelection } from "../hooks/use-provider-selection";

export default function Page() {
  const [hasBootedUi, setHasBootedUi] = useState(false);
  const [bootPromptBuffer, setBootPromptBuffer] = useState("");
  const [uiError, setUiError] = useState<UiError | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [ollamaTerminalOpen, setOllamaTerminalOpen] = useState(false);
  const [activeView, setActiveView] = useState<AppView>("chat");
  const [projectSessions, setProjectSessions] = useState<AxonSessionSummary[]>([]);
  const [activeProjectSessionPath, setActiveProjectSessionPath] = useState("");
  const [sessionSelectRequest, setSessionSelectRequest] = useState<{ path: string; nonce: number } | null>(null);

  const bootPromptAppliedRef = useRef(false);
  const streaming = useChatStreamingController();
  const { streamingThreadId, isStreaming, stopStreaming, abortThreadIfStreaming } = streaming;

  const {
    threadsRef,
    selectedThreadId,
    setSelectedThreadId,
    activeThread,
    sortedThreads,
    prompt,
    promptRef,
    applyPromptValue,
    composerAttachments,
    setComposerAttachments,
    composerPromptArtifacts,
    isStorageHydrated,
    patchThread,
    clearDraftForThread,
    appendPromptArtifacts,
    removePromptArtifact,
    createNewThread,
    deleteThread,
    renameThread,
    getSessionKeyForThread,
  } = useChatThreads({ streamingThreadId });

  const {
    backends,
    selectedBackend,
    selectedBackendRef,
    selectBackend,
    models,
    selectedModel,
    selectedModelRef,
    selectModel,
    selectedEndpoint,
    selectedEndpointRef,
    selectEndpoint,
    backendsReady,
    modelsReady,
    activeBackend,
    activeCapabilities,
    activeModelCapabilities,
    reloadBackends,
    refreshModels,
    selectThreadProvider,
  } = useProviderSelection({
    activeThread,
    isStreaming,
    onClearModelsError: () => clearUiError("models"),
    onModelsError: (error, providerLabel) =>
      showUiError("models", error, providerLabel ? { providerLabel } : undefined),
  });

  const {
    appearanceMode,
    resolvedAppearanceMode,
    streamReadabilityPace,
    preferencesReady,
    activeSettings,
    selectAppearanceMode,
    selectStreamReadabilityPace,
    updateActiveSettings,
  } = useChatPreferences(selectedBackend);

  const {
    isUploadingAttachments,
    handleRemoveAttachment,
    handleAttachFiles,
    handlePromptPaste,
  } = useAttachments({
    isStreaming,
    selectedBackend,
    selectedModel,
    modelCapabilities: activeModelCapabilities,
    composerAttachments,
    setComposerAttachments,
    promptRef,
    applyPromptValue,
    appendPromptArtifacts,
    showUiError,
    clearUiError,
  });

  const {
    canSend,
    submitMessage,
    regenerateFromAssistantMessage,
    editUserMessage,
  } = useChatStreaming({
    activeThread,
    selectedBackend,
    selectedModel,
    selectedEndpoint,
    activeSettings,
    providerLabel: activeBackend?.label || selectedBackend,
    prompt,
    composerAttachments,
    composerPromptArtifacts,
    isUploadingAttachments,
    patchThread,
    clearDraftForThread,
    getSessionKeyForThread,
    onClearChatError: () => clearUiError("chat"),
    onChatError: (error, providerLabel) => showUiError("chat", error, { providerLabel }),
    streaming,
  });

  // ── Derived state ──────────────────────────────────────────────────

  const activeMessages = activeThread?.messages ?? [];
  const hasMessages = activeMessages.length > 0;
  const isSettingsView = activeView === "settings";
  const isOrchestratorView = activeView === "orchestrator";
  const isWorkMode = selectedBackend === "axon";
  const preferredChatBackend = useMemo(
    () => backends.find((backend) => backend.id !== "axon" && backend.label === "OpenRouter") ?? backends.find((backend) => backend.id !== "axon") ?? null,
    [backends]
  );
  const fallbackAttachmentCount = useMemo(
    () =>
      composerAttachments.reduce((count, attachment) => {
        return supportsAttachmentKind(attachment.kind, activeModelCapabilities) ? count : count + 1;
      }, 0),
    [composerAttachments, activeModelCapabilities]
  );

  const providerTheme = useMemo(
    () => getProviderTheme(resolvedAppearanceMode),
    [resolvedAppearanceMode]
  );
  const prerequisitesReady =
    preferencesReady && isStorageHydrated && backendsReady && modelsReady;
  const isBootPhase = !hasBootedUi && !prerequisitesReady;

  // ── Helpers ────────────────────────────────────────────────────────

  function handlePromptChange(nextPrompt: string) {
    applyPromptValue(nextPrompt);
  }

  function handleRemovePromptArtifact(artifactId: string) {
    removePromptArtifact(artifactId);
  }

  function clearUiError(scope?: UiErrorScope) {
    setUiError((current) => {
      if (!current) return current;
      if (!scope || current.scope === scope) return null;
      return current;
    });
  }

  function showUiError(scope: UiErrorScope, error: unknown, context?: UiErrorContext) {
    setUiError(createFriendlyUiError(scope, error, context));
  }

  // ── Effects ────────────────────────────────────────────────────────

  useEffect(() => {
    if (!uiError) return;
    const timeoutId = window.setTimeout(() => {
      setUiError(null);
    }, 5200);
    return () => window.clearTimeout(timeoutId);
  }, [uiError]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const hasFiles = (event: DragEvent) => {
      const types = event.dataTransfer?.types;
      if (!types) return false;
      return Array.from(types).includes("Files");
    };

    const preventBrowserFileDrop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
    };

    window.addEventListener("dragover", preventBrowserFileDrop);
    window.addEventListener("drop", preventBrowserFileDrop);
    return () => {
      window.removeEventListener("dragover", preventBrowserFileDrop);
      window.removeEventListener("drop", preventBrowserFileDrop);
    };
  }, []);

  useEffect(() => {
    if (!prerequisitesReady) return;
    setHasBootedUi(true);
  }, [prerequisitesReady]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const isTypingTarget = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      if (target.closest("[data-ignore-global-keys='1']")) return true;
      const tag = target.tagName;
      return (
        target.isContentEditable ||
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT"
      );
    };

    const appendToBootPrompt = (nextChunk: string) => {
      if (!nextChunk) return;
      setBootPromptBuffer((current) => (current + nextChunk).slice(0, BOOT_PROMPT_MAX_CHARS));
    };

    const focusPrompt = () => {
      const node = document.getElementById("chat-prompt");
      if (!(node instanceof HTMLTextAreaElement)) return;
      node.focus();
      const cursorPosition = node.value.length;
      node.setSelectionRange(cursorPosition, cursorPosition);
    };

    const applyGlobalEdit = (transform: (current: string) => string) => {
      if (isBootPhase) {
        setBootPromptBuffer((current) => transform(current).slice(0, BOOT_PROMPT_MAX_CHARS));
        return;
      }

      const nextPrompt = transform(promptRef.current).slice(0, BOOT_PROMPT_MAX_CHARS);
      if (nextPrompt === promptRef.current) return;
      applyPromptValue(nextPrompt);
      window.requestAnimationFrame(focusPrompt);
    };

    const handleWindowKeyDown = (event: globalThis.KeyboardEvent) => {
      if (isWorkMode) return;
      if (event.defaultPrevented) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;

      if (event.key === "Backspace") {
        event.preventDefault();
        applyGlobalEdit((current) => current.slice(0, -1));
        return;
      }

      if (event.key === "Enter") {
        event.preventDefault();
        applyGlobalEdit((current) => current + "\n");
        return;
      }

      if (event.key.length !== 1) return;

      event.preventDefault();
      applyGlobalEdit((current) => current + event.key);
    };

    const handleWindowPaste = (event: ClipboardEvent) => {
      if (isWorkMode) return;
      if (event.defaultPrevented) return;
      if (isTypingTarget(event.target)) return;
      const pastedText = event.clipboardData?.getData("text/plain") ?? "";
      if (!pastedText) return;

      event.preventDefault();
      if (isBootPhase) {
        appendToBootPrompt(pastedText);
        return;
      }
      applyGlobalEdit((current) => current + pastedText);
    };

    window.addEventListener("keydown", handleWindowKeyDown);
    window.addEventListener("paste", handleWindowPaste);
    return () => {
      window.removeEventListener("keydown", handleWindowKeyDown);
      window.removeEventListener("paste", handleWindowPaste);
    };
  }, [isBootPhase, isWorkMode, applyPromptValue]);

  useEffect(() => {
    if (isBootPhase) return;
    if (bootPromptAppliedRef.current) return;
    bootPromptAppliedRef.current = true;

    const capturedPrompt = bootPromptBuffer;
    if (!capturedPrompt) return;

    const nextPrompt = (promptRef.current + capturedPrompt).slice(0, BOOT_PROMPT_MAX_CHARS);
    applyPromptValue(nextPrompt);
    setBootPromptBuffer("");
  }, [isBootPhase, bootPromptBuffer, applyPromptValue]);

  useEffect(() => {
    const maxAttachments = Math.max(1, activeModelCapabilities.maxAttachments);
    const maxAttachmentBytes = Math.max(1, activeModelCapabilities.maxAttachmentBytes);

    setComposerAttachments((current) => {
      if (!current.length) return current;

      const withinSize = current.filter((attachment) => attachment.sizeBytes <= maxAttachmentBytes);
      const trimmed = withinSize.slice(0, maxAttachments);
      return areAttachmentsEqual(current, trimmed) ? current : trimmed;
    });
  }, [
    activeModelCapabilities.maxAttachments,
    activeModelCapabilities.maxAttachmentBytes,
    selectedModel,
  ]);

  useEffect(() => {
    if (!selectedBackend || selectedBackend === "ollama") return;
    setOllamaTerminalOpen(false);
  }, [selectedBackend]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("ollamaCli") === "1") {
      setOllamaTerminalOpen(true);
    }
  }, []);

  // ── Event handlers ─────────────────────────────────────────────────

  const handleOpenSettings = useCallback(() => {
    setActiveView("settings");
    setMobileSidebarOpen(false);
    setUiError((current) => {
      if (!current || current.scope === "chat") return null;
      return current;
    });
  }, []);

  const handleOpenOrchestrator = useCallback(() => {
    if (selectedBackendRef.current === "axon" && preferredChatBackend) {
      selectBackend(preferredChatBackend.id);
    }
    setActiveView("orchestrator");
    setMobileSidebarOpen(false);
    clearUiError("chat");
  }, [preferredChatBackend, selectBackend, selectedBackendRef]);

  const handleNewChat = useCallback(() => {
    const nextBackend =
      selectedBackendRef.current === "axon" && preferredChatBackend
        ? preferredChatBackend.id
        : selectedBackendRef.current;
    if (nextBackend !== selectedBackendRef.current) {
      selectBackend(nextBackend);
    }
    createNewThread(nextBackend, nextBackend === selectedBackendRef.current ? selectedModelRef.current : "");
    setActiveView("chat");
    setUiError((current) => {
      if (!current || current.scope === "chat") return null;
      return current;
    });
    setMobileSidebarOpen(false);
  }, [createNewThread, preferredChatBackend, selectBackend, selectedBackendRef, selectedModelRef]);

  const handleDeleteChat = useCallback((threadId: string) => {
    abortThreadIfStreaming(threadId);
    deleteThread(threadId, selectedBackendRef.current, selectedModelRef.current);
  }, [abortThreadIfStreaming, deleteThread, selectedBackendRef, selectedModelRef]);

  const handleRenameChat = useCallback((threadId: string, title: string) => {
    renameThread(threadId, title);
  }, [renameThread]);

  const handleSelectChat = useCallback((threadId: string) => {
    const selectedThread = threadsRef.current.find((thread) => thread.id === threadId) ?? null;
    if (!selectedThread) return;

    selectThreadProvider(selectedThread);
    setSelectedThreadId(threadId);
    setActiveView("chat");
    setMobileSidebarOpen(false);
    setUiError((current) => {
      if (!current || current.scope === "chat") return null;
      return current;
    });
  }, [selectThreadProvider, setSelectedThreadId, threadsRef]);

  const handleOpenMobileSidebar = useCallback(() => {
    setMobileSidebarOpen(true);
  }, []);

  const handleToggleDesktopSidebar = useCallback(() => {
    setSidebarCollapsed((value) => !value);
  }, []);

  function handleStopStreaming() {
    stopStreaming();
  }

  function handleSelectBackend(backendId: string) {
    selectBackend(backendId);
    clearUiError("chat");
  }

  const handleOpenChatMode = useCallback(() => {
    if (!preferredChatBackend || isStreaming) return;
    selectBackend(preferredChatBackend.id);
    setActiveView("chat");
    setMobileSidebarOpen(false);
    clearUiError("chat");
  }, [isStreaming, preferredChatBackend, selectBackend]);

  const [selectedAgentId, setSelectedAgentId] = useState("main");
  const {
    projects,
    agentsByProject,
    getProjectAgents,
    projectBusy,
    spawningProjectId,
    workspaceError,
    clearWorkspaceError,
    addWorkspaceFromPicker,
    removeWorkspace,
    spawnAgent,
    removeAgent,
  } = useAxonWorkspaces({ onProjectsChanged: reloadBackends });

  const handleToggleAppearance = useCallback(() => {
    selectAppearanceMode(resolvedAppearanceMode === "dark" ? "light" : "dark");
  }, [resolvedAppearanceMode, selectAppearanceMode]);

  const handleSelectProjectAgent = useCallback((projectId: string, agentId: string) => {
    if (!projectId || isStreaming) return;
    if (selectedBackendRef.current !== "axon" || selectedModelRef.current !== projectId) {
      setProjectSessions([]);
      setActiveProjectSessionPath("");
      setSessionSelectRequest(null);
    }
    setSelectedAgentId(agentId || "main");
    selectBackend("axon");
    selectModel(projectId);
    setActiveView("chat");
    setMobileSidebarOpen(false);
    clearUiError("chat");
  }, [isStreaming, selectBackend, selectModel, selectedBackendRef, selectedModelRef]);

  const handleAddWorkspace = useCallback(() => {
    void addWorkspaceFromPicker().then((added) => {
      if (added) handleSelectProjectAgent(added.id, "main");
    });
  }, [addWorkspaceFromPicker, handleSelectProjectAgent]);

  const handleRemoveWorkspace = useCallback((projectId: string) => {
    void removeWorkspace(projectId).then((removed) => {
      if (removed && selectedBackendRef.current === "axon" && selectedModelRef.current === projectId) {
        handleOpenChatMode();
      }
    });
  }, [handleOpenChatMode, removeWorkspace, selectedBackendRef, selectedModelRef]);

  const handleSpawnAgent = useCallback((projectId: string) => {
    void spawnAgent(projectId);
  }, [spawnAgent]);

  const handleRemoveAgent = useCallback((projectId: string, agentId: string) => {
    void removeAgent(projectId, agentId).then((stopped) => {
      if (stopped && selectedBackendRef.current === "axon" && selectedModelRef.current === projectId && selectedAgentId === agentId) {
        setSelectedAgentId("main");
      }
    });
  }, [removeAgent, selectedAgentId, selectedBackendRef, selectedModelRef]);

  const handleProjectSessionsChange = useCallback((sessions: AxonSessionSummary[], activePath: string) => {
    setProjectSessions(sessions);
    setActiveProjectSessionPath(activePath);
  }, []);

  const handleSelectProjectSession = useCallback((sessionPath: string) => {
    if (!sessionPath) return;
    setActiveView("chat");
    setMobileSidebarOpen(false);
    setActiveProjectSessionPath(sessionPath);
    setSessionSelectRequest((current) => ({ path: sessionPath, nonce: (current?.nonce ?? 0) + 1 }));
  }, []);

  function handleRefreshModels() {
    void refreshModels();
  }

  function handlePromptKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      const form = event.currentTarget.form;
      form?.requestSubmit();
    }
  }

  // ── Render ─────────────────────────────────────────────────────────

  if (isBootPhase) {
    return (
      <main
        id="main-content"
        className="relative h-dvh w-full overflow-hidden"
        style={{ background: "var(--fast-surface-bg)", color: "var(--fast-surface-text)" }}
      />
    );
  }

  return (
    <main id="main-content" className={providerTheme.layout.main}>
      <div className="flex h-full w-full overflow-hidden">
        <ChatSidebar
          theme={providerTheme}
          className={
            "fixed inset-y-0 left-0 z-40 flex h-dvh w-[min(82vw,276px)] flex-col overflow-hidden transition-all duration-200 md:static md:z-auto md:shadow-none " +
            providerTheme.layout.sidebarShell +
            " " +
            (mobileSidebarOpen ? "translate-x-0" : "-translate-x-full") +
            " " +
            (sidebarCollapsed
              ? "md:w-[52px] md:translate-x-0 md:opacity-100 md:pointer-events-auto"
              : "md:w-[252px] md:translate-x-0 md:opacity-100")
          }
          threads={sortedThreads}
          selectedThreadId={selectedThreadId}
          onSelectChat={handleSelectChat}
          onRenameChat={handleRenameChat}
          onDeleteChat={handleDeleteChat}
          onNewChat={handleNewChat}
          isCollapsed={sidebarCollapsed}
          onToggleCollapse={handleToggleDesktopSidebar}
          isSettingsOpen={isSettingsView}
          isOrchestratorOpen={isOrchestratorView}
          onOpenSettings={handleOpenSettings}
          onOpenOrchestrator={handleOpenOrchestrator}
          onToggleAppearance={handleToggleAppearance}
          isWorkMode={isWorkMode}
          projects={projects}
          agentsByProject={agentsByProject}
          projectBusy={projectBusy}
          spawningProjectId={spawningProjectId}
          workspaceError={workspaceError}
          selectedProjectId={isWorkMode ? selectedModel : ""}
          selectedAgentId={selectedAgentId}
          projectSessions={isWorkMode ? projectSessions : []}
          activeProjectSessionPath={isWorkMode ? activeProjectSessionPath : ""}
          onOpenChat={handleOpenChatMode}
          onAddWorkspace={handleAddWorkspace}
          onRemoveWorkspace={handleRemoveWorkspace}
          onSelectProjectAgent={handleSelectProjectAgent}
          onSpawnAgent={handleSpawnAgent}
          onRemoveAgent={handleRemoveAgent}
          onSelectProjectSession={handleSelectProjectSession}
        />

        <div
          className={
            "absolute inset-0 z-30 transition md:hidden " +
            providerTheme.layout.overlay +
            " " +
            (mobileSidebarOpen ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0")
          }
          onClick={() => setMobileSidebarOpen(false)}
        />

        <section className={"relative flex min-w-0 flex-1 flex-col overflow-hidden " + providerTheme.layout.content}>
          {!(isWorkMode && selectedModel && !isSettingsView && !isOrchestratorView) ? (
            <ChatTopbar
              theme={providerTheme}
              providerLabel={isOrchestratorView ? "Control Plane" : activeBackend?.label || "Provider"}
              threadTitle={
                isSettingsView
                  ? "Settings"
                  : isOrchestratorView
                    ? "Orchestrator"
                    : activeThread?.title || "New conversation"
              }
              onOpenMobileSidebar={handleOpenMobileSidebar}
            />
          ) : null}

          <ToastBanner error={uiError} onDismiss={clearUiError} />

          <div className="flex min-h-0 flex-1 flex-col">
            {isSettingsView ? (
              <SettingsView
                theme={providerTheme}
                appearanceMode={appearanceMode}
                streamReadabilityPace={streamReadabilityPace}
                onAppearanceModeSelect={selectAppearanceMode}
                onStreamReadabilityPaceChange={selectStreamReadabilityPace}
                onProvidersChanged={reloadBackends}
              />
            ) : isOrchestratorView ? (
              <OrchestratorView
                theme={providerTheme}
                backends={backends}
                selectedBackend={selectedBackend}
                models={models}
                selectedModel={selectedModel}
                selectedEndpoint={selectedEndpoint}
                onSelectBackend={handleSelectBackend}
                onSelectModel={selectModel}
                onSelectEndpoint={selectEndpoint}
                onRefreshModels={handleRefreshModels}
                onOpenProjectAgent={handleSelectProjectAgent}
              />
            ) : isWorkMode && selectedModel ? (
              <AxonWorkbench
                key={selectedModel}
                projectId={selectedModel}
                projectName={models.find((model) => model.id === selectedModel)?.meta?.split(" — ")[0]}
                agents={getProjectAgents(selectedModel)}
                selectedAgentId={selectedAgentId}
                spawning={spawningProjectId === selectedModel}
                error={workspaceError}
                onClearError={clearWorkspaceError}
                onSelectAgent={setSelectedAgentId}
                onSpawnAgent={() => handleSpawnAgent(selectedModel)}
                onRemoveAgent={(agentId) => handleRemoveAgent(selectedModel, agentId)}
                onOpenMobileSidebar={handleOpenMobileSidebar}
                isDark={providerTheme.isDark}
                sessionSelectRequest={sessionSelectRequest}
                onSessionsChange={handleProjectSessionsChange}
              />
            ) : (
              <ChatView
                theme={providerTheme}
                threadId={selectedThreadId}
                messages={activeMessages}
                hasMessages={hasMessages}
                isStreaming={isStreaming}
                streamForActiveThread={streamingThreadId === activeThread?.id}
                streamReadabilityPace={streamReadabilityPace}
                backends={backends}
                selectedBackend={selectedBackend}
                models={models}
                selectedModel={selectedModel}
                selectedEndpoint={selectedEndpoint}
                capabilities={activeCapabilities}
                modelCapabilities={activeModelCapabilities}
                settings={activeSettings}
                prompt={prompt}
                promptArtifacts={composerPromptArtifacts}
                attachments={composerAttachments}
                fallbackAttachmentCount={fallbackAttachmentCount}
                isUploadingAttachments={isUploadingAttachments}
                canSend={canSend}
                ollamaTerminalOpen={ollamaTerminalOpen}
                onCloseOllamaTerminal={() => setOllamaTerminalOpen(false)}
                onToggleOllamaTerminal={() => setOllamaTerminalOpen((value) => !value)}
                onRegenerateFromAssistantMessage={regenerateFromAssistantMessage}
                onEditUserMessage={editUserMessage}
                onAttachFiles={handleAttachFiles}
                onRemoveAttachment={handleRemoveAttachment}
                onRemovePromptArtifact={handleRemovePromptArtifact}
                onSelectBackend={handleSelectBackend}
                onSelectModel={selectModel}
                onSelectEndpoint={selectEndpoint}
                onRefreshModels={handleRefreshModels}
                onSettingsChange={updateActiveSettings}
                onStopStreaming={handleStopStreaming}
                onPromptChange={handlePromptChange}
                onPromptKeyDown={handlePromptKeyDown}
                onPromptPaste={handlePromptPaste}
                onSubmit={submitMessage}
              />
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

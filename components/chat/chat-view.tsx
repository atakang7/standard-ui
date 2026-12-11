"use client";

import type { ClipboardEvent, FormEvent, KeyboardEvent } from "react";
import type {
  BackendCapabilities,
  BackendOption,
  ChatArtifact,
  ChatAttachment,
  ChatMessage,
  ChatSettings,
  ModelCapabilities,
  ModelOption,
} from "../../lib/types";
import type { ProviderTheme } from "./providers";
import { ChatMessages } from "./chat-messages";
import { OllamaTerminal } from "./ollama-terminal";
import { ChatComposer } from "./chat-composer";

type ChatViewProps = {
  theme: ProviderTheme;
  threadId: string;
  messages: ChatMessage[];
  hasMessages: boolean;
  isStreaming: boolean;
  streamForActiveThread: boolean;
  streamReadabilityPace: number;
  backends: BackendOption[];
  selectedBackend: string;
  models: ModelOption[];
  selectedModel: string;
  selectedEndpoint: string;
  capabilities: BackendCapabilities;
  modelCapabilities: ModelCapabilities;
  settings: ChatSettings;
  prompt: string;
  promptArtifacts: ChatArtifact[];
  attachments: ChatAttachment[];
  fallbackAttachmentCount: number;
  isUploadingAttachments: boolean;
  canSend: boolean;
  ollamaTerminalOpen: boolean;
  onCloseOllamaTerminal: () => void;
  onToggleOllamaTerminal: () => void;
  onRegenerateFromAssistantMessage: (assistantMessageId: string) => Promise<void> | void;
  onEditUserMessage: (messageId: string, content: string) => Promise<void> | void;
  onAttachFiles: (files: FileList | null) => void;
  onRemoveAttachment: (attachmentId: string) => void;
  onRemovePromptArtifact: (artifactId: string) => void;
  onSelectBackend: (backendId: string) => void;
  onSelectModel: (modelId: string) => void;
  onSelectEndpoint: (endpointTag: string) => void;
  onRefreshModels: () => void;
  onSettingsChange: (settings: Partial<ChatSettings>) => void;
  onStopStreaming: () => void;
  onPromptChange: (value: string) => void;
  onPromptKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  onPromptPaste: (event: ClipboardEvent<HTMLTextAreaElement>) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

export function ChatView(props: ChatViewProps) {
  const {
    theme,
    threadId,
    messages,
    hasMessages,
    isStreaming,
    streamForActiveThread,
    streamReadabilityPace,
    backends,
    selectedBackend,
    models,
    selectedModel,
    selectedEndpoint,
    capabilities,
    modelCapabilities,
    settings,
    prompt,
    promptArtifacts,
    attachments,
    fallbackAttachmentCount,
    isUploadingAttachments,
    canSend,
    ollamaTerminalOpen,
    onCloseOllamaTerminal,
    onToggleOllamaTerminal,
    onRegenerateFromAssistantMessage,
    onEditUserMessage,
    onAttachFiles,
    onRemoveAttachment,
    onRemovePromptArtifact,
    onSelectBackend,
    onSelectModel,
    onSelectEndpoint,
    onRefreshModels,
    onSettingsChange,
    onStopStreaming,
    onPromptChange,
    onPromptKeyDown,
    onPromptPaste,
    onSubmit,
  } = props;

  const composerSharedProps = {
    theme,
    backends,
    selectedBackend,
    models,
    selectedModel,
    capabilities,
    modelCapabilities,
    settings,
    isStreaming,
    prompt,
    promptArtifacts,
    attachments,
    fallbackAttachmentCount,
    isUploadingAttachments,
    isDisabled: isStreaming || isUploadingAttachments,
    canSend,
    showOllamaTerminal: selectedBackend === "ollama",
    isOllamaTerminalOpen: ollamaTerminalOpen,
    onAttachFiles,
    onRemoveAttachment,
    onRemovePromptArtifact,
    onSelectBackend,
    onSelectModel,
    selectedEndpoint,
    onSelectEndpoint,
    onRefreshModels,
    onSettingsChange,
    onToggleOllamaTerminal,
    onStopStreaming,
    onPromptChange,
    onPromptKeyDown,
    onPromptPaste,
    onSubmit,
  };

  if (hasMessages) {
    return (
      <>
        <ChatMessages
          theme={theme}
          threadId={threadId}
          messages={messages}
          isStreaming={isStreaming}
          streamReadabilityPace={streamReadabilityPace}
          onRegenerateFromAssistantMessage={onRegenerateFromAssistantMessage}
          onEditUserMessage={onEditUserMessage}
          streamForActiveThread={streamForActiveThread}
        />

        <OllamaTerminal
          theme={theme}
          isOpen={selectedBackend === "ollama" && ollamaTerminalOpen}
          layout="docked"
          selectedModel={selectedModel}
          onClose={onCloseOllamaTerminal}
        />

        <ChatComposer layout="docked" {...composerSharedProps} />
      </>
    );
  }

  return (
    <section className={theme.layout.emptySection}>
      <div className="mx-auto w-full max-w-[var(--standard-flow-width)] px-4 text-center sm:px-6">
        <h2 className="text-[22px] font-medium tracking-[-0.02em] text-[var(--text-primary)]">
          {theme.copy.heroHeading}
        </h2>
      </div>

      <OllamaTerminal
        theme={theme}
        isOpen={selectedBackend === "ollama" && ollamaTerminalOpen}
        layout="landing"
        selectedModel={selectedModel}
        onClose={onCloseOllamaTerminal}
      />

      <ChatComposer layout="landing" {...composerSharedProps} />
    </section>
  );
}

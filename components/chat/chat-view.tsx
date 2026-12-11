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
    onAttachFiles,
    onRemoveAttachment,
    onRemovePromptArtifact,
    onSelectBackend,
    onSelectModel,
    selectedEndpoint,
    onSelectEndpoint,
    onRefreshModels,
    onSettingsChange,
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

        <ChatComposer layout="docked" {...composerSharedProps} />
      </>
    );
  }

  return (
    <section className={theme.layout.emptySection}>
      <div className="mx-auto w-full max-w-[var(--standard-flow-width)] px-4 text-center sm:px-6">
        <h2 className="mb-2 font-[family-name:var(--font-display)] text-[34px] font-normal tracking-[-0.01em] text-[var(--text-primary)]">
          {theme.copy.heroHeading}
        </h2>
      </div>

      <ChatComposer layout="landing" {...composerSharedProps} />
    </section>
  );
}

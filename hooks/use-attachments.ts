"use client";

import { useState, type ClipboardEvent as ReactClipboardEvent, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import type { ChatArtifact, ChatAttachment, ModelCapabilities, UiErrorScope } from "../lib/types";
import {
  BOOT_PROMPT_MAX_CHARS,
  UPLOAD_MAX_FILES_PER_BATCH,
  UPLOAD_MAX_TOTAL_BATCH_BYTES,
} from "../lib/constants";
import { areAttachmentsEqual, formatBytes, normalizeAttachments } from "../lib/utils";
import { extractInlineDraftArtifacts } from "../lib/message-artifacts";

export function useAttachments({
  isStreaming,
  selectedBackend,
  selectedModel,
  modelCapabilities,
  composerAttachments,
  setComposerAttachments,
  promptRef,
  applyPromptValue,
  appendPromptArtifacts,
  showUiError,
  clearUiError,
}: {
  isStreaming: boolean;
  selectedBackend: string;
  selectedModel: string;
  modelCapabilities: ModelCapabilities;
  composerAttachments: ChatAttachment[];
  setComposerAttachments: Dispatch<SetStateAction<ChatAttachment[]>>;
  promptRef: MutableRefObject<string>;
  applyPromptValue: (value: string) => void;
  appendPromptArtifacts: (artifacts: ChatArtifact[]) => void;
  showUiError: (scope: UiErrorScope, error: unknown) => void;
  clearUiError: (scope?: UiErrorScope) => void;
}) {
  const [isUploadingAttachments, setIsUploadingAttachments] = useState(false);

  function handleRemoveAttachment(attachmentId: string) {
    if (!attachmentId || isStreaming || isUploadingAttachments) return;
    setComposerAttachments((current) => {
      if (!current.some((attachment) => attachment.id === attachmentId)) return current;
      return current.filter((attachment) => attachment.id !== attachmentId);
    });
  }

  async function uploadAttachmentFiles(files: File[]) {
    if (!files.length || isStreaming || isUploadingAttachments) return;

    if (!selectedBackend || !selectedModel) {
      showUiError("chat", "Choose a provider and model before attaching files.");
      return;
    }

    const maxAttachments = Math.max(1, modelCapabilities.maxAttachments);
    const maxSingleFileBytes = Math.max(1, modelCapabilities.maxAttachmentBytes);

    if (files.length > UPLOAD_MAX_FILES_PER_BATCH) {
      showUiError("chat", `You can upload up to ${UPLOAD_MAX_FILES_PER_BATCH} files at once.`);
      return;
    }

    if (composerAttachments.length + files.length > maxAttachments) {
      showUiError("chat", `This model allows up to ${maxAttachments} attachments per message.`);
      return;
    }

    const totalBatchBytes = files.reduce((sum, file) => sum + file.size, 0);
    if (totalBatchBytes > UPLOAD_MAX_TOTAL_BATCH_BYTES) {
      showUiError("chat", `Total upload size exceeds ${formatBytes(UPLOAD_MAX_TOTAL_BATCH_BYTES)}.`);
      return;
    }

    const oversizedFile = files.find((file) => file.size > maxSingleFileBytes);
    if (oversizedFile) {
      showUiError(
        "chat",
        `"${oversizedFile.name}" exceeds this model's file size limit of ${formatBytes(maxSingleFileBytes)}.`
      );
      return;
    }

    setIsUploadingAttachments(true);
    clearUiError("chat");

    try {
      const formData = new FormData();
      files.forEach((file) => formData.append("files", file));

      const response = await fetch("/api/uploads", { method: "POST", body: formData });
      const payload = (await response.json()) as { attachments?: unknown; error?: string };
      if (!response.ok) throw new Error(payload.error || `Upload failed (${response.status})`);

      const uploaded = normalizeAttachments(payload.attachments);
      if (!uploaded.length) throw new Error("No files were uploaded.");

      setComposerAttachments((current) => {
        const dedupedById = new Map<string, ChatAttachment>();
        [...current, ...uploaded].forEach((attachment) => dedupedById.set(attachment.id, attachment));
        const merged = Array.from(dedupedById.values()).slice(0, maxAttachments);
        return areAttachmentsEqual(current, merged) ? current : merged;
      });
    } catch (error) {
      showUiError("chat", error instanceof Error ? error.message : "Attachment upload failed.");
    } finally {
      setIsUploadingAttachments(false);
    }
  }

  async function handleAttachFiles(fileList: FileList | null) {
    if (!fileList || !fileList.length) return;
    await uploadAttachmentFiles(Array.from(fileList));
  }

  function handlePromptPaste(event: ReactClipboardEvent<HTMLTextAreaElement>) {
    const items = Array.from(event.clipboardData?.items ?? []);
    const pastedText = event.clipboardData?.getData("text/plain") ?? "";

    const pastedFiles = items
      .map((item) => (item.kind === "file" ? item.getAsFile() : null))
      .filter((file): file is File => file instanceof File && file.size > 0);

    if (pastedFiles.length) {
      event.preventDefault();
      void uploadAttachmentFiles(pastedFiles);
      return;
    }

    if (!pastedText.trim()) return;

    const extracted = extractInlineDraftArtifacts(pastedText, "user");
    if (!extracted.artifacts.length) return;

    event.preventDefault();
    appendPromptArtifacts(extracted.artifacts);

    const target = event.currentTarget;
    const start = target.selectionStart ?? promptRef.current.length;
    const end = target.selectionEnd ?? start;
    const nextPromptRaw =
      promptRef.current.slice(0, start) + extracted.remainingText + promptRef.current.slice(end);
    const nextPrompt = nextPromptRaw.slice(0, BOOT_PROMPT_MAX_CHARS);
    applyPromptValue(nextPrompt);

    const nextCursor = Math.min(nextPrompt.length, start + extracted.remainingText.length);
    window.requestAnimationFrame(() => {
      target.focus();
      target.setSelectionRange(nextCursor, nextCursor);
    });
  }

  return {
    isUploadingAttachments,
    handleRemoveAttachment,
    handleAttachFiles,
    handlePromptPaste,
  };
}

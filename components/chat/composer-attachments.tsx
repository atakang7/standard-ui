"use client";

import type { ChatAttachment } from "../../lib/types";
import type { ProviderTheme } from "./providers";
import { CloseIcon, FileIcon } from "./ui-icons";

type ComposerAttachmentsProps = {
  theme: ProviderTheme;
  attachments: ChatAttachment[];
  disabled: boolean;
  onRemoveAttachment: (attachmentId: string) => void;
};

export function ComposerAttachments({
  theme,
  attachments,
  disabled,
  onRemoveAttachment,
}: ComposerAttachmentsProps) {
  if (!attachments.length) return null;

  const isDark = theme.isDark;
  const imageAttachments = attachments.filter(
    (attachment) => attachment.kind === "image" && attachment.mimeType.startsWith("image/")
  );
  const nonImageAttachments = attachments.filter(
    (attachment) => !(attachment.kind === "image" && attachment.mimeType.startsWith("image/"))
  );
  const dockShellClass = "mx-auto mb-2 w-full max-w-[44rem]";
  const dockClass = "w-fit max-w-full bg-transparent px-0 py-0";
  const attachmentChipClass =
    "inline-flex max-w-full items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs text-[var(--text-secondary)]";
  const attachmentNameClass = "truncate text-[var(--text-primary)]";
  const attachmentMetaClass = "truncate text-[var(--text-muted)]";
  const attachmentRemoveClass =
    "inline-flex h-4 w-4 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]";
  const imageCardClass =
    "relative h-28 w-40 overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)]";
  const imageCaptionClass =
    "pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-2 py-1 text-[11px] text-white";
  const imageRemoveClass =
    "absolute right-1 top-1 inline-flex h-5 w-5 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)]/90 text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)]";

  return (
    <div className={dockShellClass}>
      <div className={dockClass}>
        {imageAttachments.length ? (
          <div className="mb-1.5 flex flex-wrap gap-1.5">
            {imageAttachments.map((attachment) => (
              <div key={attachment.id} className={imageCardClass}>
                <img
                  src={`/api/uploads/${encodeURIComponent(attachment.id)}`}
                  alt={attachment.name}
                  className="h-full w-full object-cover"
                  loading="lazy"
                />
                <div className={imageCaptionClass}>
                  <span className="block truncate">{attachment.name}</span>
                </div>
                <button
                  type="button"
                  className={imageRemoveClass}
                  onClick={() => onRemoveAttachment(attachment.id)}
                  aria-label={`Remove ${attachment.name}`}
                  disabled={disabled}
                >
                  <CloseIcon className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        ) : null}

        {nonImageAttachments.length ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {nonImageAttachments.map((attachment) => (
              <span key={attachment.id} className={attachmentChipClass}>
                <FileIcon className="h-3.5 w-3.5 shrink-0" />
                <span className={attachmentNameClass}>{attachment.name}</span>
                <span className={attachmentMetaClass}>
                  {Math.max(1, Math.round(attachment.sizeBytes / 1024)).toLocaleString()} KB
                </span>
                <button
                  type="button"
                  className={attachmentRemoveClass}
                  onClick={() => onRemoveAttachment(attachment.id)}
                  aria-label={`Remove ${attachment.name}`}
                  disabled={disabled}
                >
                  <CloseIcon className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

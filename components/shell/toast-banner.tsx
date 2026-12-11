"use client";

import type { UiError, UiErrorScope } from "../../lib/types";

export function ToastBanner({
  error,
  onDismiss,
}: {
  error: UiError | null;
  onDismiss: (scope?: UiErrorScope) => void;
}) {
  if (!error) return null;

  return (
    <div
      className="pointer-events-none absolute inset-x-3 top-14 z-40 sm:inset-x-auto sm:right-4 sm:w-[420px]"
      role="status"
      aria-live="polite"
    >
      <div className="pointer-events-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-4 py-3 shadow-xl">
        <div className="flex items-start gap-3">
          <span className="mt-[6px] h-2 w-2 shrink-0 rounded-full bg-[var(--danger)]" />
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-medium text-[var(--danger)]">{error.title}</p>
            <p className="mt-0.5 text-[13px] text-[var(--text-muted)]">{error.message}</p>
          </div>
          <button
            type="button"
            onClick={() => onDismiss(error.scope)}
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[15px] leading-none text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            aria-label="Dismiss notification"
          >
            ×
          </button>
        </div>
      </div>
    </div>
  );
}

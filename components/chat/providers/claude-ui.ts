import type { ProviderTheme, ThemeMode } from "./types";

// Claude desktop look: sans UI, white canvas, warm sidebar, clay accent.
// Every color is a CSS token from app/globals.css, so one theme serves light and dark.

const FONT_STACK = 'var(--font-ui)';

const iconButton =
  "inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]";
const ghostTextButton =
  "inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]";
const rowButton =
  "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-[15px] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]";

function buildTheme(isDark: boolean): ProviderTheme {
  return {
    providerLabel: "OAI",
    isDark,
    layout: {
      main: "relative h-dvh w-full overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]",
      sidebarShell: "border-r border-[var(--border-hairline)] bg-[var(--bg-rail)] text-[var(--text-primary)]",
      content: "bg-[var(--bg-canvas)]",
      overlay: isDark ? "bg-black/60" : "bg-black/25",
      errorText: "text-[var(--danger)]",
      emptySection: "flex min-h-0 flex-1 flex-col justify-center gap-5 pb-12 pt-4",
      emptyHeading: "hidden",
    },
    topbar: {
      header:
        "flex h-12 shrink-0 items-center gap-2 bg-[var(--bg-canvas)] px-4",
      iconButton,
      title: "truncate text-[15px] text-[var(--text-primary)]",
      providerBadge:
        "hidden items-center rounded-md border border-[var(--border-hairline)] px-2 py-0.5 text-[11px] text-[var(--accent)] sm:inline-flex",
    },
    sidebar: {
      newChatButton: `${rowButton} text-[var(--text-primary)]`,
      recentsLabel: "px-3 pb-1 pt-4 text-[13px] font-medium text-[var(--text-muted)]",
      emptyText: "px-3 py-1 text-[12px] text-[var(--text-subtle)]",
      threadButtonActive: "bg-[var(--bg-active)] text-[var(--text-primary)]",
      threadButtonIdle: "text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]",
      renameForm: "rounded-md bg-[var(--bg-elevated)] p-0.5 ring-1 ring-[var(--accent)]",
      renameInput: "h-7 w-full rounded bg-transparent px-2 text-[13px] text-[var(--text-primary)] outline-none",
      deleteButton:
        "inline-flex h-6 w-6 items-center justify-center rounded text-[var(--text-subtle)] transition hover:bg-[var(--bg-active)] hover:text-[var(--danger)]",
      footerSection: "border-t border-[var(--border-hairline)] px-2 py-2",
      footerButton: `${rowButton} text-[var(--text-muted)]`,
      footerButtonActive: `${rowButton} bg-[var(--bg-active)] font-medium text-[var(--text-primary)]`,
    },
    composer: {
      formLanding: "w-full px-4 pb-10 sm:px-6",
      formDocked: "bg-[var(--bg-canvas)] px-4 pb-2 pt-2 sm:px-6",
      card:
        "mx-auto w-full max-w-[var(--standard-flow-width)] rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-2 shadow-[var(--fast-composer-shadow)] transition focus-within:border-[var(--text-subtle)]",
      textarea:
        "min-h-[36px] max-h-40 w-full flex-1 resize-none border-0 bg-transparent px-1 py-1.5 text-[16px] leading-6 text-[var(--text-primary)] placeholder:text-[var(--text-subtle)] outline-none disabled:opacity-60",
      controlsDivider: "flex items-end gap-1.5",
      control:
        "h-7 rounded-md border-0 bg-transparent px-2 text-[13px] text-[var(--text-secondary)] outline-none transition hover:bg-[var(--bg-hover)] disabled:opacity-60",
      backendChip:
        "inline-flex h-7 items-center rounded-md px-2 text-[13px] text-[var(--text-secondary)]",
      iconButton,
      iconButtonActive:
        "inline-flex h-7 w-7 items-center justify-center rounded-md bg-[var(--accent-soft)] text-[var(--accent)] transition",
      stopButton:
        "inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--text-primary)] text-[var(--bg-canvas)] transition hover:opacity-85",
      regenerateButton: `${iconButton} disabled:cursor-not-allowed disabled:opacity-40`,
      sendButton:
        "inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent)] text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:bg-transparent disabled:text-[var(--text-subtle)]",
      metaRow:
        "mx-auto mt-1.5 flex w-full max-w-[var(--standard-flow-width)] flex-wrap items-center gap-x-3 gap-y-1 px-1 text-[12px] text-[var(--text-subtle)]",
      settingsPanel:
        "mx-auto mt-2 w-full max-w-[var(--standard-flow-width)] rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 py-3",
      settingsTitle: "text-[13px] font-medium text-[var(--text-muted)]",
      settingsLabel: "block text-[12px] text-[var(--text-secondary)]",
      settingsInput:
        "w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[13px] text-[var(--text-primary)] outline-none transition focus:border-[var(--accent)] disabled:opacity-60",
      settingsSwitch:
        "flex items-center justify-between gap-2 rounded-md border border-[var(--border-hairline)] px-2.5 py-2",
    },
    messages: {
      container: "min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6",
      list: "mx-auto flex w-full max-w-[var(--standard-flow-width)] flex-col gap-6 pb-12",
      emptyTitle: "text-[15px] font-medium text-[var(--text-primary)]",
      emptyDescription: "mt-1 text-[13px] text-[var(--text-muted)]",
      userBubble:
        "ml-auto max-w-[80%] rounded-2xl bg-[var(--bg-bubble)] px-5 py-3 text-[16px] leading-7 text-[var(--text-primary)]",
      assistantBubble: "text-[16px] leading-7 text-[var(--text-primary)]",
      copyButton: ghostTextButton,
      regenerateButton: ghostTextButton,
      streamingStatus: "text-[14px] text-[var(--text-muted)]",
      loadingCursor:
        "after:inline-block after:h-[1.05em] after:w-2 after:bg-[var(--accent)] after:content-[''] after:animate-pulse",
    },
    messageContent: {
      text: "m-0 whitespace-pre-wrap break-words text-[16px] leading-7 text-current",
      codeWrapper: "overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-rail)]",
      codeLanguage:
        "border-b border-[var(--border-hairline)] px-3 py-1 text-[11px] text-[var(--text-subtle)]",
      codeBody: "font-mono whitespace-pre text-[12.5px] leading-5 text-[var(--text-primary)]",
    },
    terminal: {
      frameLanding: "w-full px-4 pb-2 sm:px-6",
      frameDocked: "border-t border-[var(--border-hairline)] px-4 pb-2 pt-2 sm:px-6",
    },
    copy: {
      heroHeading: "What can I help you with?",
      promptPlaceholder: "Reply to OAI…",
      startConversationTitle: "Welcome to OAI",
      startConversationSubtitle: "Pick an OpenRouter model and describe the task.",
      generatingLabel: "Thinking…",
    },
    extra: {
      fontFamily: FONT_STACK,
      composerHintButton:
        "inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[12px] text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]",
      timestamp: "shrink-0 text-[11px] tabular-nums text-[var(--text-subtle)]",
      hairline: "border-[var(--border-hairline)]",
      elevatedSurface: "bg-[var(--bg-elevated)]",
      activePill: "bg-[var(--bg-active)]",
      hoverSurface: "hover:bg-[var(--bg-hover)]",
    },
  } as ProviderTheme & { extra: Record<string, string> };
}

const THEMES: Record<ThemeMode, ProviderTheme> = {
  light: buildTheme(false),
  dark: buildTheme(true),
};

export function readClaudeTheme(mode: ThemeMode): ProviderTheme {
  return structuredClone(THEMES[mode === "dark" ? "dark" : "light"]);
}

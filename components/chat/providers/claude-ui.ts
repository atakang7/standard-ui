import type { ProviderTheme, ThemeMode } from "./types";

// Antigravity Agent Manager design tokens.
// Light: canvas #FFFFFF · rail #F7F8FA · elevated #FFFFFF · hairline #E8EAEE · active #EAECEF · text #111827
// Dark:  canvas #0D0E11 · rail #111317 · elevated #16181E · hairline #1F2229 · active #1E222B · text #F3F4F6

const FONT_STACK =
  'Inter, "Segoe UI", system-ui, -apple-system, BlinkMacSystemFont, sans-serif';

export const claudeTheme: ProviderTheme = {
  providerLabel: "OAI",
  isDark: false,
  layout: {
    main: "relative h-dvh w-full overflow-hidden bg-[#FFFFFF] text-[#111827]",
    sidebarShell:
      "border-r border-[#E8EAEE] bg-[#F7F8FA] text-[#111827] shadow-[0_8px_24px_rgba(15,23,42,0.06)] md:shadow-none",
    content: "bg-[#FFFFFF]",
    overlay: "bg-black/25",
    errorText: "text-[#DC2626]",
    emptySection: "flex min-h-0 flex-1 flex-col justify-center gap-5 pb-12 pt-4",
    emptyHeading: "hidden",
  },
  topbar: {
    header:
      "flex h-10 shrink-0 items-center gap-2 border-b border-[#E8EAEE] bg-[#FFFFFF]/95 px-3.5 backdrop-blur",
    iconButton:
      "inline-flex h-7 w-7 items-center justify-center rounded-md text-[#6B7280] transition hover:bg-[#EFF1F4] hover:text-[#111827]",
    title: "truncate text-[13px] font-medium tracking-[-0.01em] text-[#111827]",
    providerBadge:
      "hidden items-center rounded-md border border-[#E8EAEE] bg-[#F7F8FA] px-2 py-0.5 text-[11px] font-medium text-[#6B7280] sm:inline-flex",
  },
  sidebar: {
    newChatButton:
      "flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-[#374151] transition hover:bg-[#EFF1F4] hover:text-[#111827]",
    recentsLabel: "px-3 pb-1 pt-2 text-[11px] font-medium text-[#6B7280]",
    emptyText: "px-3 py-1 text-[12px] text-[#9CA3AF]",
    threadButtonActive: "bg-[#EAECEF] text-[#111827] font-medium",
    threadButtonIdle: "text-[#4B5563] hover:bg-[#EFF1F4] hover:text-[#111827]",
    renameForm: "rounded-lg bg-white p-0.5 ring-1 ring-[#E2E5EB]",
    renameInput:
      "h-7 w-full rounded-md bg-white px-2 text-[13px] text-[#111827] outline-none",
    deleteButton:
      "inline-flex h-6 w-6 items-center justify-center rounded-md text-[#9CA3AF] transition hover:bg-[#E2E5EB] hover:text-[#111827]",
    footerSection: "px-2 py-2",
    footerButton:
      "flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13px] text-[#4B5563] transition hover:bg-[#EFF1F4] hover:text-[#111827]",
    footerButtonActive:
      "flex w-full items-center gap-2 rounded-lg bg-[#EAECEF] px-2.5 py-1.5 text-[13px] font-medium text-[#111827]",
  },
  composer: {
    formLanding: "w-full px-4 pb-10 sm:px-6",
    formDocked: "border-t border-[#E8EAEE] bg-[#FFFFFF]/95 px-4 pb-3 pt-3 backdrop-blur sm:px-6",
    card:
      "mx-auto w-full max-w-[44rem] rounded-2xl border border-[#E2E5EB] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_rgba(15,23,42,0.04)] px-3.5 pt-2.5 pb-2",
    textarea:
      "min-h-[42px] max-h-40 w-full resize-none rounded-lg border-0 bg-transparent px-0.5 py-1 text-[14px] leading-6 text-[#111827] placeholder:text-[#9CA3AF] outline-none disabled:opacity-60",
    controlsDivider: "mt-1 flex items-center justify-between gap-2 pt-1",
    control:
      "h-7 rounded-lg border border-[#E2E5EB] bg-[#F7F8FA] px-2.5 text-[12px] font-medium text-[#374151] outline-none transition hover:bg-[#EFF1F4] disabled:opacity-60",
    backendChip:
      "inline-flex h-7 items-center rounded-lg bg-[#F3F4F6] px-2.5 text-[12px] font-medium text-[#4B5563]",
    iconButton:
      "inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#6B7280] transition hover:bg-[#EFF1F4] hover:text-[#111827]",
    iconButtonActive:
      "inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#EAECEF] text-[#111827] transition",
    stopButton:
      "inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#111827] text-white transition hover:bg-[#374151]",
    regenerateButton:
      "inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#6B7280] transition hover:bg-[#EFF1F4] disabled:cursor-not-allowed disabled:opacity-40",
    sendButton:
      "inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#111827] text-white transition hover:bg-[#374151] disabled:cursor-not-allowed disabled:bg-[#E5E7EB] disabled:text-[#9CA3AF]",
    metaRow:
      "mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 px-0.5 pt-0.5 text-[11px] text-[#6B7280]",
    settingsPanel:
      "mx-auto mt-2 w-full max-w-[44rem] rounded-xl border border-[#E2E5EB] bg-white px-3.5 py-3 shadow-[0_4px_16px_rgba(15,23,42,0.06)]",
    settingsTitle: "text-[11px] font-medium text-[#6B7280]",
    settingsLabel: "block text-[12px] font-medium text-[#4B5563]",
    settingsInput:
      "w-full rounded-lg border border-[#E2E5EB] bg-white px-2.5 py-1.5 text-[13px] text-[#111827] outline-none transition focus:border-[#2563EB] disabled:opacity-60",
    settingsSwitch:
      "flex items-center justify-between gap-2 rounded-lg border border-[#E8EAEE] bg-[#F7F8FA] px-2.5 py-2",
  },
  messages: {
    container: "min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6",
    list: "mx-auto flex w-full max-w-[44rem] flex-col gap-5 pb-12",
    emptyTitle: "text-[15px] font-medium text-[#111827]",
    emptyDescription: "mt-1 text-[13px] text-[#6B7280]",
    userBubble:
      "max-w-[85%] rounded-2xl rounded-br-md bg-[#F3F4F6] px-3.5 py-2.5 text-[14px] leading-6 text-[#111827]",
    assistantBubble: "rounded-2xl px-0 py-0",
    copyButton:
      "inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium text-[#6B7280] transition hover:bg-[#F3F4F6] hover:text-[#111827]",
    regenerateButton:
      "inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium text-[#6B7280] transition hover:bg-[#F3F4F6] hover:text-[#111827]",
    streamingStatus: "text-[12px] font-medium text-[#6B7280]",
    loadingCursor:
      "after:inline-block after:h-[1.05em] after:w-2 after:rounded-sm after:bg-[#9CA3AF] after:content-['']",
  },
  messageContent: {
    text: "m-0 whitespace-pre-wrap break-words text-[14px] leading-6 text-current",
    codeWrapper: "overflow-hidden rounded-xl border border-[#E8EAEE] bg-[#F7F8FA]",
    codeLanguage:
      "border-b border-[#E8EAEE] bg-[#EFF1F4] px-3 py-1.5 text-[11px] font-medium text-[#6B7280]",
    codeBody: "font-mono whitespace-pre text-[12.5px] leading-5 text-[#111827]",
  },
  terminal: {
    frameLanding: "w-full px-4 pb-2 sm:px-6",
    frameDocked: "border-t border-[#E8EAEE] px-4 pb-2 pt-2 sm:px-6",
  },
  copy: {
    heroHeading: "What can I help you build?",
    promptPlaceholder: "Ask anything, @ to mention, / for actions",
    startConversationTitle: "Start a conversation",
    startConversationSubtitle: "Choose a model and share what you need.",
    generatingLabel: "Working…",
  },
  extra: {
    fontFamily: FONT_STACK,
    composerHintButton:
      "inline-flex h-7 items-center gap-1.5 rounded-lg px-2 text-[12px] font-medium text-[#4B5563] transition hover:bg-[#EFF1F4]",
    timestamp: "shrink-0 text-[11px] tabular-nums text-[#9CA3AF]",
    hairline: "border-[#E8EAEE]",
    elevatedSurface: "bg-white",
    activePill: "bg-[#EAECEF]",
    hoverSurface: "hover:bg-[#EFF1F4]",
  },
} as ProviderTheme & { extra: Record<string, string> };

export const claudeDarkTheme: ProviderTheme = {
  providerLabel: "OAI",
  isDark: true,
  layout: {
    main: "relative h-dvh w-full overflow-hidden bg-[#0D0E11] text-[#F3F4F6]",
    sidebarShell:
      "border-r border-[#1F2229] bg-[#111317] text-[#F3F4F6] shadow-[0_8px_28px_rgba(0,0,0,0.45)] md:shadow-none",
    content: "bg-[#0D0E11]",
    overlay: "bg-black/60",
    errorText: "text-[#F87171]",
    emptySection: "flex min-h-0 flex-1 flex-col justify-center gap-5 pb-12 pt-4",
    emptyHeading: "hidden",
  },
  topbar: {
    header:
      "flex h-10 shrink-0 items-center gap-2 border-b border-[#1F2229] bg-[#0D0E11]/95 px-3.5 backdrop-blur",
    iconButton:
      "inline-flex h-7 w-7 items-center justify-center rounded-md text-[#8B92A0] transition hover:bg-[#181B22] hover:text-[#F3F4F6]",
    title: "truncate text-[13px] font-medium tracking-[-0.01em] text-[#F3F4F6]",
    providerBadge:
      "hidden items-center rounded-md border border-[#1F2229] bg-[#16181E] px-2 py-0.5 text-[11px] font-medium text-[#8B92A0] sm:inline-flex",
  },
  sidebar: {
    newChatButton:
      "flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-[#D1D5DB] transition hover:bg-[#181B22] hover:text-[#F3F4F6]",
    recentsLabel: "px-3 pb-1 pt-2 text-[11px] font-medium text-[#8B92A0]",
    emptyText: "px-3 py-1 text-[12px] text-[#5C6370]",
    threadButtonActive: "bg-[#1E222B] text-[#F3F4F6] font-medium",
    threadButtonIdle: "text-[#9CA3AF] hover:bg-[#181B22] hover:text-[#F3F4F6]",
    renameForm: "rounded-lg bg-[#16181E] p-0.5 ring-1 ring-[#2A2F3A]",
    renameInput:
      "h-7 w-full rounded-md bg-[#0D0E11] px-2 text-[13px] text-[#F3F4F6] outline-none",
    deleteButton:
      "inline-flex h-6 w-6 items-center justify-center rounded-md text-[#8B92A0] transition hover:bg-[#232730] hover:text-[#F3F4F6]",
    footerSection: "px-2 py-2",
    footerButton:
      "flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13px] text-[#9CA3AF] transition hover:bg-[#181B22] hover:text-[#F3F4F6]",
    footerButtonActive:
      "flex w-full items-center gap-2 rounded-lg bg-[#1E222B] px-2.5 py-1.5 text-[13px] font-medium text-[#F3F4F6]",
  },
  composer: {
    formLanding: "w-full px-4 pb-10 sm:px-6",
    formDocked: "border-t border-[#1F2229] bg-[#0D0E11]/95 px-4 pb-3 pt-3 backdrop-blur sm:px-6",
    card:
      "mx-auto w-full max-w-[44rem] rounded-2xl border border-[#232730] bg-[#16181E] shadow-[0_8px_28px_rgba(0,0,0,0.4)] px-3.5 pt-2.5 pb-2",
    textarea:
      "min-h-[42px] max-h-40 w-full resize-none rounded-lg border-0 bg-transparent px-0.5 py-1 text-[14px] leading-6 text-[#F3F4F6] placeholder:text-[#6B7280] outline-none disabled:opacity-60",
    controlsDivider: "mt-1 flex items-center justify-between gap-2 pt-1",
    control:
      "h-7 rounded-lg border border-[#232730] bg-[#111317] px-2.5 text-[12px] font-medium text-[#D1D5DB] outline-none transition hover:bg-[#1E222B] disabled:opacity-60",
    backendChip:
      "inline-flex h-7 items-center rounded-lg bg-[#1C1F26] px-2.5 text-[12px] font-medium text-[#9CA3AF]",
    iconButton:
      "inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#8B92A0] transition hover:bg-[#1E222B] hover:text-[#F3F4F6]",
    iconButtonActive:
      "inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#232730] text-[#F3F4F6] transition",
    stopButton:
      "inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#60A5FA] text-[#0D0E11] transition hover:bg-[#93C5FD]",
    regenerateButton:
      "inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#8B92A0] transition hover:bg-[#1E222B] disabled:cursor-not-allowed disabled:opacity-40",
    sendButton:
      "inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#F3F4F6] text-[#0D0E11] transition hover:bg-white disabled:cursor-not-allowed disabled:bg-[#232730] disabled:text-[#5C6370]",
    metaRow:
      "mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 px-0.5 pt-0.5 text-[11px] text-[#8B92A0]",
    settingsPanel:
      "mx-auto mt-2 w-full max-w-[44rem] rounded-xl border border-[#232730] bg-[#16181E] px-3.5 py-3 shadow-[0_8px_28px_rgba(0,0,0,0.45)]",
    settingsTitle: "text-[11px] font-medium text-[#8B92A0]",
    settingsLabel: "block text-[12px] font-medium text-[#D1D5DB]",
    settingsInput:
      "w-full rounded-lg border border-[#232730] bg-[#0D0E11] px-2.5 py-1.5 text-[13px] text-[#F3F4F6] outline-none transition focus:border-[#60A5FA] disabled:opacity-60",
    settingsSwitch:
      "flex items-center justify-between gap-2 rounded-lg border border-[#1F2229] bg-[#111317] px-2.5 py-2",
  },
  messages: {
    container: "min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6",
    list: "mx-auto flex w-full max-w-[44rem] flex-col gap-5 pb-12",
    emptyTitle: "text-[15px] font-medium text-[#F3F4F6]",
    emptyDescription: "mt-1 text-[13px] text-[#8B92A0]",
    userBubble:
      "max-w-[85%] rounded-2xl rounded-br-md bg-[#1C1F26] px-3.5 py-2.5 text-[14px] leading-6 text-[#F3F4F6]",
    assistantBubble: "rounded-2xl px-0 py-0",
    copyButton:
      "inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium text-[#8B92A0] transition hover:bg-[#181B22] hover:text-[#F3F4F6]",
    regenerateButton:
      "inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium text-[#8B92A0] transition hover:bg-[#181B22] hover:text-[#F3F4F6]",
    streamingStatus: "text-[12px] font-medium text-[#8B92A0]",
    loadingCursor:
      "after:inline-block after:h-[1.05em] after:w-2 after:rounded-sm after:bg-[#5C6370] after:content-['']",
  },
  messageContent: {
    text: "m-0 whitespace-pre-wrap break-words text-[14px] leading-6 text-current",
    codeWrapper: "overflow-hidden rounded-xl border border-[#1F2229] bg-[#111317]",
    codeLanguage:
      "border-b border-[#1F2229] bg-[#16181E] px-3 py-1.5 text-[11px] font-medium text-[#8B92A0]",
    codeBody: "font-mono whitespace-pre text-[12.5px] leading-5 text-[#F3F4F6]",
  },
  terminal: {
    frameLanding: "w-full px-4 pb-2 sm:px-6",
    frameDocked: "border-t border-[#1F2229] px-4 pb-2 pt-2 sm:px-6",
  },
  copy: {
    heroHeading: "What can I help you build?",
    promptPlaceholder: "Ask anything, @ to mention, / for actions",
    startConversationTitle: "Start a conversation",
    startConversationSubtitle: "Choose a model and share what you need.",
    generatingLabel: "Working…",
  },
  extra: {
    fontFamily: FONT_STACK,
    composerHintButton:
      "inline-flex h-7 items-center gap-1.5 rounded-lg px-2 text-[12px] font-medium text-[#D1D5DB] transition hover:bg-[#1E222B]",
    timestamp: "shrink-0 text-[11px] tabular-nums text-[#6B7280]",
    hairline: "border-[#1F2229]",
    elevatedSurface: "bg-[#16181E]",
    activePill: "bg-[#1E222B]",
    hoverSurface: "hover:bg-[#181B22]",
  },
} as ProviderTheme & { extra: Record<string, string> };

const CLAUDE_LIGHT_THEME_SNAPSHOT = JSON.stringify(claudeTheme);
const CLAUDE_DARK_THEME_SNAPSHOT = JSON.stringify(claudeDarkTheme);

export function readClaudeTheme(mode: ThemeMode): ProviderTheme {
  return JSON.parse(mode === "dark" ? CLAUDE_DARK_THEME_SNAPSHOT : CLAUDE_LIGHT_THEME_SNAPSHOT) as ProviderTheme;
}

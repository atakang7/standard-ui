import { AXON_READING_CSS } from "./reading";
import { THEME_MOTION_CSS } from "./theme-depth";
import { AXON_THEMES_CSS } from "./themes";

/**
 * Antigravity look for Axon's webview. It lives here, not in webview.css, because that file is
 * replaced from the axon repo by the UI updater. Colours here are the default palette; the others come from themes.ts.
 */
export const AXON_THEME_CSS = `
body {
  --vscode-font-size: 13px;
  --sans: "Google Sans Flex", "Google Sans", "Inter", "Segoe UI", system-ui, sans-serif;
  --mono: "Google Sans Code", "Cascadia Code", Consolas, ui-monospace, monospace;
  --r-xs: 5px; --r-sm: 8px; --r-md: 10px; --r-lg: 14px; --r-pill: 999px;
  --fs-lg: 14px;
  font-weight: 400; letter-spacing: 0;
}
body.vscode-dark[data-palette="obsidian"] {
  --bg: #060608; --sidebar-bg: #060608; --frame: #111115;
  --surface-1: #131317; --surface-2: #1a1a1f; --surface-3: #26262c;
  --user-box-bg: #19191e; --composer-bg: #1a1a1f; --composer-border: rgba(255,255,255,.12); --pop: #1a1a1f;
  --line: rgba(255,255,255,.07); --line-strong: rgba(255,255,255,.12); --hover: rgba(255,255,255,.05);
  --code-bg: #111216; --inline-code-bg: #15161b; --code-fg: #a8c1f5;
  --fg: #ececf0; --fg-2: #c9c9d1; --muted: #9b9ba5; --faint: #82828d;
  --accent: #fff; --accent-dim: rgba(255,255,255,.08); --focus: #7ba4ff; --send-bg: #fff; --send-fg: #0b0b0d;
  --ok: #81c995; --err: #f28b82; --shadow-float: 0 12px 36px rgba(0,0,0,.6);
}
body.vscode-light[data-palette="obsidian"] {
  --bg: #fff; --sidebar-bg: #fff; --frame: #fff;
  --surface-1: #f1efec; --surface-2: #e9e7e3; --surface-3: #dcd9d3;
  --user-box-bg: #ebe9e5; --composer-bg: #fff; --composer-border: rgba(28,27,25,.32); --pop: #fff;
  --line: rgba(28,27,25,.14); --line-strong: rgba(28,27,25,.3); --hover: rgba(20,19,17,.06);
  --code-bg: #f1efec; --inline-code-bg: #eeece8; --code-fg: #2449a6;
  --fg: #121110; --fg-2: #2e2c29; --muted: #55524d; --faint: #696660;
  --accent: #121110; --accent-dim: rgba(20,19,17,.07); --focus: #2a5df0; --send-bg: #121110; --send-fg: #fff;
  --ok: #137333; --err: #b3261e; --shadow-float: 0 8px 28px rgba(28,27,25,.14);
}
.topbar { background: var(--frame, var(--bg)); border-bottom-color: transparent; }
.title-text { font-weight: 500; font-size: 13px; }
.state-dot { width: 7px; height: 7px; border-radius: 50%; }
.more-item[aria-pressed="true"]::after { border-radius: 50%; }
/* An open tool is not news: the menu marks it, the button must not look like a notification. */
.icon-button.has-active::after { display: none; }
.new-chat-btn { border-color: transparent; background: transparent; color: var(--fg-2); box-shadow: none; }
.new-chat-btn:hover:not(:disabled) { border-color: transparent; background: var(--hover); color: var(--fg); }
/* Dark: the conversation is a sunken panel inside the window frame. */
body.vscode-dark { background: var(--frame, var(--bg)); }
body.vscode-dark .workspace-split { margin: 0 var(--panel-gap) var(--panel-gap) 0; background-color: var(--bg); border: solid var(--line); border-width: var(--panel-edge); border-radius: var(--panel-r); overflow: hidden; }
body.vscode-dark.host-sidebar-closed .workspace-split { margin-left: var(--panel-gap); }
.workspace-split { background-image: var(--texture); background-size: var(--texture-size); }
.user-box { border-color: var(--line); border-radius: var(--r-box); padding: 8px 14px; line-height: 1.55; }
.assistant .text { line-height: 1.6; font-family: var(--prose, var(--sans)); }
.text code { border: 0; color: var(--code-fg, var(--fg)); }
.text pre { border-color: var(--line); border-radius: var(--r-card); }
.text pre code { color: var(--fg); }
.step > summary, .thinking > summary { border-radius: var(--r-ctl); }
.composer { border-radius: var(--r-box); padding: 10px 8px 8px 14px; box-shadow: 0 1px 3px rgba(0,0,0,.06); }
.composer:focus-within { border-color: color-mix(in srgb, var(--fg) 26%, transparent); box-shadow: 0 1px 3px rgba(0,0,0,.06); }
.composer textarea:focus-visible { outline: none; }
.composer-bar { border-top: 0; margin-top: 0; padding-top: 2px; }
.composer-left { margin-left: -7px; gap: 2px; }
.send { border-radius: var(--r-send); }
/* Files are dropped or pasted, and commands typed; only a touch screen, which can do neither, keeps the paperclip. */
.composer-left > [aria-label="Commands"] { display: none; }
@media (hover: hover) { .composer-left > [aria-label^="Attach files"] { display: none; } }
.think-chip { display: inline-flex; align-items: center; height: 24px; padding: 0 6px; border: 0; border-radius: 8px; background: transparent; color: var(--muted); font-size: 12px; white-space: nowrap; cursor: pointer; }
.think-chip:hover, .think-chip.set { background: var(--hover); color: var(--fg); }
.think-chip.set { background: var(--active, var(--hover)); }
.think-chip:disabled { opacity: .5; cursor: default; }
/* The goal: a card in the theme's own corners, and a long one scrolls inside itself. */
.goal-pill { border-radius: var(--r-card); border-color: var(--line); background: var(--bg); box-shadow: none; max-width: 100%; }
.goal-full { overflow-wrap: anywhere; }
.goal-body { max-height: min(200px, 30vh); overflow-y: auto; }
.goal-crit { max-width: 100%; overflow-wrap: anywhere; border-radius: var(--r-ctl); }
.route-chip { font-family: var(--sans); font-size: var(--fs-sm); background: transparent; border-color: transparent; border-radius: var(--r-ctl); }
.route-chip:hover:not(:disabled) { border-color: transparent; background: var(--hover); }
.jump { border-radius: 999px; }
.ins-switch, .ins-knob { border-radius: 999px; }
.welcome { max-width: 720px; margin-top: 22vh; }
.welcome-mark { font-size: 22px; font-weight: 500; }
.welcome-mark .spark { color: var(--focus); }
.suggestion { margin-top: 6px; border-color: var(--line); font-weight: 400; }
.suggestion:hover { border-color: var(--line-strong); }
.panel, .more-menu, .menu { border-radius: var(--r-card); }
/* Light: ink on white, and only what the eye needs. Details return on hover or when opened. */
body.vscode-light { --fs-lg: 15px; background-image: none; }
body.vscode-light .topbar { backdrop-filter: none; }
body.vscode-light .title-version, body.vscode-light .new-chat-label { display: none; }
body.vscode-light .user-box { border-color: transparent; box-shadow: none; }
body.vscode-light .steps > * + *, body.vscode-light .steps :is(.step, .step-wrap, .batch, .thinking, .note-row) { border-top: 0; }
body.vscode-light :is(.step, .thinking) > summary, body.vscode-light .note-row { min-height: 28px; }
body.vscode-light .step-name { font-weight: 500; }
.thinking:not([open]):not(.live) .thinking-body { visibility: hidden; }
body[data-palette] :is(.step, .thinking):not([open]) > summary:not(:hover):not(:focus-visible) > .step-chevron { opacity: 0; }
body.vscode-light .message-actions { opacity: 0; }
body.vscode-light .turn.assistant:hover .message-actions, body.vscode-light .message-actions:focus-within { opacity: 1; }
body.vscode-light .thinking:not([open]):not(.live) > summary { min-height: 22px; }
body[data-palette] .thinking:not([open]):not(.live) > summary:not(:hover):not(:focus-visible) .think-name { opacity: 0; }
body.vscode-light .steps :is(.step, .step-wrap, .batch, .thinking, .note-row), body.vscode-light .steps :is(summary, .step-arg, .step-meta, .step-icon) { opacity: 1; }
/* One 720px column shared by messages, steps and composer; same metrics as the chat view. */
.topbar { height: 44px; min-height: 44px; padding: 0 16px; }
.thread { padding: 16px 18px 8px; scrollbar-gutter: stable both-edges; }
.thread > *, .activity > * { max-width: 720px; }
.dock { max-width: 768px; padding: 0 24px; }
.composer-wrap { max-width: 768px; padding: 6px 24px 12px; }
.composer textarea { padding: 0 0 4px; font-size: var(--fs-lg); line-height: 1.55; }
.turn { margin-bottom: 20px; }
.turn.user { margin-bottom: 10px; }
.steps { margin-bottom: 10px; }
.step > summary, .thinking > summary, .note-row { min-height: 28px; }
.message-actions { margin-top: 2px; }
.text p, .text ul, .text ol { margin-bottom: 10px; }
.text li { margin: 3px 0; }
.text pre { margin: 8px 0 10px; padding: 10px 14px; }
/* Bubble actions sit beside the bubble, so they reserve no empty row below it. */
.user-wrap { position: relative; }
.user-actions { position: absolute; right: 100%; bottom: 4px; margin: 0 6px 0 0; }
/* Pictures: whole, unframed, on the text column. Several share a grid. */
.pictures { display: grid; gap: 8px; margin: 0 0 12px; justify-items: start; }
.pictures:has(> :nth-child(2)) { grid-template-columns: 1fr 1fr; align-items: start; }
.pictures .browser-shot { padding: 0; border: 0; border-radius: 12px; background: none; overflow: hidden; cursor: zoom-in; }
.pictures .browser-shot img { width: auto; height: auto; min-width: 0; max-width: 100%; max-height: 520px; object-fit: contain; border-radius: 12px; }
.pictures .shot-rect { width: 320px; max-width: 100%; height: 200px; border-radius: 12px; }
${AXON_THEMES_CSS}
${THEME_MOTION_CSS}
/* Hierarchy: 1 your words and the answer, 2 what is running or failed, 3 the finished steps, 4 settings and numbers.
   Each level is smaller and quieter than the one above, and comes forward when reached for. */
${AXON_READING_CSS}
.turn { margin-bottom: 32px; }
.turn.user { margin-bottom: 14px; }
.steps { margin-bottom: 14px; }
.text.interim { margin: 14px 0 10px; }
.user-box { padding: 8px 14px; }
/* Steps are a quiet list, never a box of their own. */
body[data-palette] .steps.steps.steps { padding: 0; border: 0; border-radius: 0; background: none; box-shadow: none; }
body[data-palette] .title-text { color: var(--fg); }
body[data-palette] :is(.step, .thinking) > summary, body[data-palette] .note-row { min-height: 24px; padding-top: 2px; padding-bottom: 2px; font-size: 12px; }
body[data-palette] .step-name { font-size: 12px; font-weight: 500; color: var(--muted); }
body[data-palette] .think-name, body[data-palette] .thinking-body { font-size: 12px; line-height: 1.55; }
body[data-palette] .step-arg { font-size: 11.5px; color: var(--faint); }
body[data-palette] .step-meta { font-size: 11px; }
body[data-palette] .step-icon svg { width: 14px; height: 14px; }
body[data-palette] :is(.step:not(.running, .error), .thinking:not(.live)):not([open]) > summary:not(:hover, :focus-visible) > .step-icon { opacity: .65; }
body[data-palette] .thinking.live .think-name, body[data-palette] .step.running .step-name { color: var(--fg); }
body[data-palette] .steps :is(.step, .step-wrap, .batch, .thinking, .note-row) { border-top: 0; }
body[data-palette] .steps > * + * { border-top: 0; }
body[data-palette] .title-version { display: none; }
/* A finished thought is a small mark between two steps, not a row of its own. */
body[data-palette] .thinking:not([open], .live) > summary { min-height: 14px; padding-top: 0; padding-bottom: 0; line-height: 14px; }
body[data-palette] .thinking:not([open], .live) > summary > .step-icon { transform: scale(.65); }
body:is([data-palette="github"], [data-palette="linear"]) .step .step-icon.step-icon { opacity: 1 !important; }
@media (hover: hover) {
  body[data-palette] .thinking:not([open], .live) > summary { min-height: 10px; line-height: 10px; height: 10px; }
  body[data-palette] .steps:not(:hover, :focus-within) .thinking:not([open], .live) > summary > .step-icon.step-icon { opacity: 0; }
}
body[data-palette] .goal-pill { border-color: var(--line); background: transparent; }
body[data-palette] .goal-summary { font-size: 12px; }
@media (hover: hover) { body[data-palette] .send { width: 28px; height: 28px; min-width: 28px; min-height: 28px; } }
body[data-palette] .composer-bar .icon-button svg { width: 15px; height: 15px; }
/* The message box is the one thing you always touch, so it is the same in every theme. */
body[data-palette] .composer { --r-ctl: 8px; --sans: "Google Sans Flex", "Google Sans", "Inter", "Segoe UI", system-ui, sans-serif; --mono: "Google Sans Code", "Cascadia Code", Consolas, monospace; border-radius: 16px; font-family: var(--sans); letter-spacing: normal; }
body[data-palette] .composer :is(textarea, button) { font-family: var(--sans); letter-spacing: normal; }
body[data-palette] .send { border-radius: 50%; background: var(--fg); color: var(--bg); }
body[data-palette] .composer-right > button:not(.send), body[data-palette] .composer-left :is(.telemetry-btn, .telemetry-cost) { font-size: 11.5px; font-weight: 400; }
@media (hover: hover) {
  body[data-palette] .composer-right > button:not(.send), body[data-palette] .composer-left :is(.telemetry-btn, .icon-button:not([aria-pressed="true"])), body[data-palette] .topbar .icon-button:not([aria-pressed="true"]) { opacity: .6; }
  .message-actions { opacity: 0; }
  .turn.assistant:hover .message-actions, .message-actions:focus-within { opacity: 1; }
  body[data-palette] :is(.composer-right > button:not(.send), .composer-left .telemetry-btn, .composer-left .icon-button, .topbar .icon-button):is(:hover, :focus-visible) { opacity: 1; }
}
/* Something didn't work: one calm line, in the turn or on the message box. */
.trouble { display: flex; align-items: flex-start; gap: 10px; padding: 8px 8px 8px 12px; border-radius: 10px; background: var(--trouble-bg, color-mix(in srgb, var(--fg) 5%, transparent)); color: var(--fg); font-family: var(--font-ui, inherit); font-size: 13px; line-height: 20px; }
.trouble::before { content: ""; flex: none; width: 6px; height: 6px; margin-top: 7px; border-radius: 50%; background: var(--err); }
.composer-wrap > .trouble { margin-bottom: 6px; }
.notice.failed.trouble { margin-top: 6px; color: var(--fg); }
.trouble-words { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.trouble-why { color: var(--muted); font-size: 12px; }
.trouble button { flex: none; height: 24px; border: 0; border-radius: 7px; background: transparent; color: var(--fg); font: 500 12.5px/24px inherit; font-family: inherit; padding: 0 8px; cursor: pointer; }
.trouble button:hover { background: color-mix(in srgb, var(--fg) 9%, transparent); }
.trouble button:disabled { opacity: .5; cursor: default; }
.trouble .trouble-close { width: 24px; padding: 0; color: var(--muted); font-size: 16px; }
.turn:has(~ .turn) .trouble-act { display: none; }
@media (hover: none) { .trouble button { height: 36px; line-height: 36px; } .trouble .trouble-close { width: 36px; } }
/* Phone: the conversation fills the screen, and nothing waits for a hover. */
@media (max-width: 600px) {
  body.vscode-dark .workspace-split, body.vscode-dark.host-sidebar-closed .workspace-split { margin: 0; border-width: 1px 0 0; border-radius: 0; }
  .topbar { height: 48px; min-height: 48px; padding: 0 8px; }
  .thread { padding: 14px 14px 6px; scrollbar-gutter: auto; }
  .dock { padding: 0 10px; }
  .composer-wrap { padding: 6px 10px 10px; }
  .composer textarea, input, textarea { font-size: 16px; }
  .title-version, .route-chip { display: none; }
  .title-button { max-width: none; }
  .composer-left { flex: none; }
  .composer-right { flex: 1; justify-content: flex-end; }
  .composer textarea { scrollbar-width: none; }
  .pictures .browser-shot img { max-height: 70vh; }
  .text pre, .text table { max-width: 100%; overflow-x: auto; }
}
@media (hover: none) {
  .icon-button, .send, .think-chip { min-height: 36px; }
  .icon-button, .send { min-width: 36px; }
  .file-chip { min-height: 36px; }
  .user-actions, .message-actions, body.vscode-light .message-actions { opacity: .7; }
}
`;

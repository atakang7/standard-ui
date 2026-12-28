/**
 * Antigravity look for Axon's webview. It lives here, not in webview.css, because that file is
 * replaced from the axon repo by the UI updater. Colours apply to the default palette only.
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
  --bg: #faf9f7; --sidebar-bg: #faf9f7; --frame: #faf9f7;
  --surface-1: #f5f4f1; --surface-2: #efeeeb; --surface-3: #e4e2de;
  --user-box-bg: #f0efec; --composer-bg: #fff; --composer-border: rgba(28,27,25,.14); --pop: #fff;
  --line: rgba(28,27,25,.08); --line-strong: rgba(28,27,25,.14); --hover: rgba(28,27,25,.05);
  --code-bg: #f4f3f0; --inline-code-bg: #f0efec; --code-fg: #2f55b8;
  --fg: #1c1b19; --fg-2: #3c3a37; --muted: #6b6864; --faint: #77746f;
  --accent: #1c1b19; --accent-dim: rgba(28,27,25,.07); --focus: #3b6cf6; --send-bg: #1c1b19; --send-fg: #fff;
  --ok: #188038; --err: #c5221f; --shadow-float: 0 8px 28px rgba(28,27,25,.14);
}
.topbar { background: var(--frame, var(--bg)); border-bottom-color: transparent; }
.title-text { font-weight: 500; font-size: 13px; }
.state-dot { width: 7px; height: 7px; border-radius: 50%; }
.icon-button.has-active::after, .more-item[aria-pressed="true"]::after { border-radius: 50%; }
.new-chat-btn { border-color: transparent; background: transparent; color: var(--fg-2); box-shadow: none; }
.new-chat-btn:hover:not(:disabled) { border-color: transparent; background: var(--hover); color: var(--fg); }
/* Dark: the conversation is a sunken panel inside the window frame. */
body.vscode-dark { background: var(--frame, var(--bg)); }
body.vscode-dark .workspace-split { margin: 0 8px 8px 0; background: var(--bg); border: 1px solid var(--line); border-radius: 12px; overflow: hidden; }
body.vscode-dark.host-sidebar-closed .workspace-split { margin-left: 8px; }
.user-box { border-color: var(--line); border-radius: 16px; padding: 9px 14px; line-height: 1.55; }
.assistant .text { line-height: 1.6; }
.text code { border: 0; color: var(--code-fg, var(--fg)); }
.text pre { border-color: var(--line); border-radius: 12px; }
.text pre code { color: var(--fg); }
.step > summary, .thinking > summary { border-radius: 8px; }
.composer { border-radius: 16px; padding: 11px 10px 9px 14px; box-shadow: 0 1px 3px rgba(0,0,0,.06); }
.composer:focus-within { border-color: color-mix(in srgb, var(--fg) 26%, transparent); box-shadow: 0 1px 3px rgba(0,0,0,.06); }
.composer textarea:focus-visible { outline: none; }
.composer-bar { border-top: 0; padding-top: 2px; }
.composer-left { margin-left: -6px; }
.send { border-radius: 50%; }
.route-chip { font-family: var(--sans); font-size: var(--fs-sm); background: transparent; border-color: transparent; border-radius: 8px; }
.route-chip:hover:not(:disabled) { border-color: transparent; background: var(--hover); }
.jump { border-radius: 999px; }
.ins-switch, .ins-knob { border-radius: 999px; }
.welcome { max-width: 720px; margin-top: 22vh; }
.welcome-mark { font-size: 22px; font-weight: 500; }
.welcome-mark .spark { color: var(--focus); }
.suggestion { margin-top: 6px; border-color: var(--line); font-weight: 400; }
.suggestion:hover { border-color: var(--line-strong); }
.panel, .more-menu, .menu { border-radius: 12px; }
`;

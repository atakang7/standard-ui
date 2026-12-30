import { SHELL_READING_CSS } from "./reading";
import type { PaletteId } from "./palettes";
import { depthCss } from "./theme-depth";

/**
 * One spec per theme: colours, type, shape and a faint texture. Both halves of the app are
 * generated from it, SHELL_THEMES_CSS for our pages and AXON_THEMES_CSS for Axon's webview.
 */
interface Tones {
  canvas: string; rail: string; raised: string; bubble: string; code: string;
  fg: string; fg2: string; muted: string; subtle: string;
  accent: string; accentFg: string; signal: string; codeFg: string;
}
interface Texture { image: string; size?: string }
interface Theme {
  /** Absent for Antigravity: its colours are the defaults in globals.css and axon-theme.ts. */
  light?: Tones; dark?: Tones;
  sans?: string; mono?: string; prose?: string;
  /** Corner radii in px: controls, cards, message boxes, send button. */
  radius: [number, number, number, number];
  /** Flush panels meet the sidebar edge; the others float inside the window frame. */
  flush?: boolean;
  /** Repeats over the conversation and the sidebar. */
  pattern?: (dark: boolean) => Texture;
  /** Light falling on the conversation only. */
  glow?: (dark: boolean) => string;
}

export const THEME_FONTS_URL =
  "https://fonts.googleapis.com/css2?family=Google+Sans+Flex:wght@400;500;600;700&family=Google+Sans+Code:wght@400;500;600&family=Inter:wght@400;500;600;700&family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500;600&family=JetBrains+Mono:wght@400;500;600&family=Source+Serif+4:opsz,wght@8..60,400;8..60,500;8..60,600&family=DM+Mono:wght@400;500&family=Bebas+Neue&display=swap";

const INTER = `"Inter", "Segoe UI", system-ui, sans-serif`;
const SYSTEM = `-apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif`;
const JETBRAINS = `"JetBrains Mono", "Cascadia Code", Consolas, monospace`;

const ink = (dark: boolean, onDark: number, onLight: number) => (dark ? `rgba(255,255,255,${onDark})` : `rgba(0,0,0,${onLight})`);
const svg = (size: number, body: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}'>${body}</svg>`).replace(/'/g, "%27")}")`;
const dot = (x: number, y: number, r: number, color: string, opacity: number) => `<circle cx='${x}' cy='${y}' r='${r}' fill='${color}' opacity='${opacity}'/>`;

/** A week-by-week contribution graph: mostly empty cells, a few green ones. */
function contributions(dark: boolean): Texture {
  const levels = [0, 0, 1, 0, 0, 2, 0, 1, 0, 0, 0, 3, 0, 0, 1, 0, 0, 0, 2, 0, 0, 1, 0, 0, 0, 0, 2, 0, 1, 0, 0, 0, 0, 3, 0, 1];
  const cells = levels.map((level, i) => {
    const fill = level ? (dark ? "#3fb950" : "#2da44e") : dark ? "#ffffff" : "#1f2328";
    const opacity = level ? level * (dark ? 0.025 : 0.022) : dark ? 0.012 : 0.009;
    return `<rect x='${(i % 6) * 16 + 2}' y='${Math.floor(i / 6) * 16 + 2}' width='12' height='12' rx='2.5' fill='${fill}' opacity='${opacity}'/>`;
  });
  return { image: svg(96, cells.join("")), size: "96px 96px" };
}

/** Sleepy capybara faces in rows, every other row shifted. */
function capybaras(dark: boolean): Texture {
  const face = "<path d='M5 7q2-5 5-2h8q3-3 5 2q3 3 2 8q-1 6-11 6t-11-6q-1-5 2-8M8 10h3M17 10h3M12 14h4M14 14v3'/>";
  return {
    image: svg(96, `<g fill='none' stroke='${dark ? "#fff" : "#000"}' stroke-width='1.3' stroke-linecap='round' opacity='${dark ? 0.075 : 0.05}'><g transform='translate(8 10)'>${face}</g><g transform='translate(56 58)'>${face}</g></g>`),
    size: "96px 96px",
  };
}

export const THEMES: Record<PaletteId, Theme> = {
  obsidian: {
    radius: [8, 12, 16, 99],
    pattern: (d) => ({
      image: svg(220, [
        dot(24, 38, 1, d ? "#7ba4ff" : "#3b6cf6", d ? 0.3 : 0.22), dot(131, 17, 0.8, d ? "#ffffff" : "#121110", 0.14),
        dot(190, 92, 1, d ? "#f28b82" : "#ea4335", d ? 0.2 : 0.18), dot(72, 126, 0.8, d ? "#ffffff" : "#121110", 0.12),
        dot(158, 176, 1, d ? "#fdd663" : "#f9ab00", 0.2), dot(38, 197, 0.9, d ? "#81c995" : "#34a853", 0.2),
      ].join("")),
      size: "220px 220px",
    }),
  },
  claude: {
    light: { canvas: "#faf9f5", rail: "#f0eee6", raised: "#ffffff", bubble: "#f0eee6", code: "#f3f1ea", fg: "#1a1915", fg2: "#3d3c36", muted: "#5f5d54", subtle: "#6f6d63", accent: "#b04f30", accentFg: "#ffffff", signal: "#c15f3c", codeFg: "#9a3f22" },
    dark: { canvas: "#262624", rail: "#1f1e1d", raised: "#30302e", bubble: "#1b1b19", code: "#1f1e1d", fg: "#f5f4ee", fg2: "#d5d3c9", muted: "#a9a79c", subtle: "#98968b", accent: "#d97757", accentFg: "#1f1108", signal: "#d97757", codeFg: "#eba78e" },
    prose: `"Source Serif 4", Georgia, "Times New Roman", serif`,
    radius: [8, 12, 14, 8],
    flush: true,
    pattern: (d) => ({
      image: svg(180, `<filter id='g'><feTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 ${d ? 1 : 0.35} 0 0 0 0 ${d ? 0.95 : 0.27} 0 0 0 0 ${d ? 0.85 : 0.18} .5 0 0 0 -.12'/></filter><rect width='180' height='180' filter='url(#g)' opacity='${d ? 0.2 : 0.3}'/>`),
      size: "180px 180px",
    }),
  },
  codex: {
    light: { canvas: "#ffffff", rail: "#f7f7f8", raised: "#ffffff", bubble: "#f4f4f4", code: "#f6f6f7", fg: "#0d0d0d", fg2: "#303030", muted: "#5d5d5d", subtle: "#6e6e6e", accent: "#0d0d0d", accentFg: "#ffffff", signal: "#3f64e8", codeFg: "#3550b8" },
    dark: { canvas: "#181818", rail: "#121212", raised: "#242424", bubble: "#262626", code: "#1f1f1f", fg: "#f3f3f3", fg2: "#cdcdcd", muted: "#a3a3a3", subtle: "#8c8c8c", accent: "#ffffff", accentFg: "#0d0d0d", signal: "#99b0ff", codeFg: "#b3c3ff" },
    sans: INTER,
    radius: [10, 16, 22, 99],
    glow: (d) => {
      const a = d ? 0.075 : 0.11;
      return `radial-gradient(60% 46% at 18% 0%, rgba(120,150,255,${a}), transparent 100%), radial-gradient(52% 42% at 84% 4%, rgba(196,150,255,${a}), transparent 100%), radial-gradient(60% 30% at 55% 100%, rgba(130,205,255,${a * 0.7}), transparent 100%)`;
    },
  },
  cursor: {
    light: { canvas: "#f7f7f4", rail: "#f0efeb", raised: "#fdfdfb", bubble: "#ebeae5", code: "#f0efea", fg: "#26251e", fg2: "#403f37", muted: "#5f5e55", subtle: "#6c6b61", accent: "#26251e", accentFg: "#f7f7f4", signal: "#e04700", codeFg: "#a83600" },
    dark: { canvas: "#14120b", rail: "#1b1913", raised: "#24221a", bubble: "#201e16", code: "#1c1a13", fg: "#edecec", fg2: "#cfcdc4", muted: "#a19f94", subtle: "#8b897e", accent: "#edecec", accentFg: "#14120b", signal: "#f76a2a", codeFg: "#f2a680" },
    sans: INTER,
    radius: [5, 8, 10, 99],
    flush: true,
    pattern: (d) => ({ image: `repeating-linear-gradient(135deg, ${ink(d, 0.022, 0.024)} 0 1px, transparent 1px 7px)` }),
  },
  linear: {
    light: { canvas: "#ffffff", rail: "#f5f5f7", raised: "#ffffff", bubble: "#f2f2f6", code: "#f6f6f9", fg: "#1b1c22", fg2: "#383a45", muted: "#5b5d6b", subtle: "#696b7a", accent: "#5e6ad2", accentFg: "#ffffff", signal: "#5e6ad2", codeFg: "#4450b5" },
    dark: { canvas: "#0c0d0f", rail: "#08090a", raised: "#1a1b1f", bubble: "#191a20", code: "#141519", fg: "#f7f8f8", fg2: "#d0d6e0", muted: "#959ba6", subtle: "#828892", accent: "#e6e6f0", accentFg: "#08090a", signal: "#8b95f0", codeFg: "#aab1f5" },
    sans: INTER,
    radius: [6, 8, 10, 99],
    pattern: (d) => ({ image: `repeating-linear-gradient(90deg, ${ink(d, 0.014, 0.012)} 0 1px, transparent 1px 3px)` }),
    glow: (d) => `radial-gradient(70% 38% at 50% 0%, rgba(94,106,210,${d ? 0.17 : 0.09}), transparent 100%)`,
  },
  github: {
    light: { canvas: "#ffffff", rail: "#f6f8fa", raised: "#ffffff", bubble: "#f0f3f6", code: "#f6f8fa", fg: "#1f2328", fg2: "#393f46", muted: "#59636e", subtle: "#66707b", accent: "#1f7f37", accentFg: "#ffffff", signal: "#0969da", codeFg: "#0550ae" },
    dark: { canvas: "#0d1117", rail: "#010409", raised: "#161b22", bubble: "#161b22", code: "#151b23", fg: "#f0f6fc", fg2: "#d1d7e0", muted: "#9198a1", subtle: "#848d97", accent: "#3fb950", accentFg: "#04130a", signal: "#4493f8", codeFg: "#a5d6ff" },
    sans: SYSTEM, mono: `ui-monospace, "Cascadia Code", Consolas, monospace`,
    radius: [6, 6, 6, 6],
    flush: true,
    pattern: contributions,
  },
  notion: {
    light: { canvas: "#ffffff", rail: "#f8f8f7", raised: "#ffffff", bubble: "#f3f3f1", code: "#f7f6f3", fg: "#32302c", fg2: "#494744", muted: "#63615c", subtle: "#6f6d68", accent: "#1f76cd", accentFg: "#ffffff", signal: "#2383e2", codeFg: "#c4372c" },
    dark: { canvas: "#191919", rail: "#202020", raised: "#252525", bubble: "#262626", code: "#222222", fg: "#e6e6e4", fg2: "#cfcfcc", muted: "#9d9d9a", subtle: "#8d8d8a", accent: "#4a9ae8", accentFg: "#07182a", signal: "#4a9ae8", codeFg: "#f08a80" },
    sans: INTER,
    radius: [5, 6, 8, 6],
    flush: true,
    pattern: (d) => ({ image: `radial-gradient(circle, ${ink(d, 0.075, 0.1)} 0.8px, transparent 1.1px)`, size: "20px 20px" }),
  },
  raycast: {
    light: { canvas: "#ffffff", rail: "#f6f5f6", raised: "#ffffff", bubble: "#f4f2f3", code: "#f7f5f6", fg: "#18171a", fg2: "#38363b", muted: "#5e5b62", subtle: "#6c6970", accent: "#cf2f36", accentFg: "#ffffff", signal: "#e5484d", codeFg: "#b4232c" },
    dark: { canvas: "#0b0b0d", rail: "#121215", raised: "#1b1b1f", bubble: "#1a1a1e", code: "#151518", fg: "#f4f4f6", fg2: "#cdcdd2", muted: "#9c9ca4", subtle: "#86868e", accent: "#ff6363", accentFg: "#1c0506", signal: "#ff6363", codeFg: "#ffa3a3" },
    sans: INTER, mono: JETBRAINS,
    radius: [8, 12, 12, 8],
    glow: (d) => {
      const a = d ? 0.075 : 0.05;
      const beam = (from: number, width: number, alpha: number) => `linear-gradient(118deg, transparent ${from}%, rgba(255,70,80,${alpha.toFixed(3)}) ${from + width / 2}%, transparent ${from + width}%)`;
      return `${beam(56, 9, a)}, ${beam(67, 7, a * 0.75)}, ${beam(77, 12, a)}`;
    },
  },
  warp: {
    light: { canvas: "#f6f8fa", rail: "#ebeff3", raised: "#ffffff", bubble: "#e8edf2", code: "#eceff3", fg: "#121a22", fg2: "#2f3b47", muted: "#52606d", subtle: "#5f6d7a", accent: "#0271b3", accentFg: "#ffffff", signal: "#0284d1", codeFg: "#6a3fc0" },
    dark: { canvas: "#0b0f14", rail: "#10161d", raised: "#18202a", bubble: "#16202b", code: "#111820", fg: "#e6edf3", fg2: "#c0ccd8", muted: "#8d9cab", subtle: "#7f8e9d", accent: "#3cb8ff", accentFg: "#04121d", signal: "#3cb8ff", codeFg: "#c4a5ff" },
    sans: JETBRAINS, mono: JETBRAINS,
    radius: [4, 8, 8, 6],
    pattern: (d) => ({ image: `repeating-linear-gradient(0deg, ${ink(d, 0.02, 0.022)} 0 1px, transparent 1px 3px)` }),
  },
  vercel: {
    light: { canvas: "#ffffff", rail: "#fafafa", raised: "#ffffff", bubble: "#f2f2f2", code: "#fafafa", fg: "#171717", fg2: "#383838", muted: "#5c5c5c", subtle: "#6b6b6b", accent: "#171717", accentFg: "#ffffff", signal: "#006bff", codeFg: "#0058d1" },
    dark: { canvas: "#000000", rail: "#0a0a0a", raised: "#141414", bubble: "#1a1a1a", code: "#0f0f0f", fg: "#ededed", fg2: "#c9c9c9", muted: "#a1a1a1", subtle: "#878787", accent: "#ededed", accentFg: "#0a0a0a", signal: "#52a8ff", codeFg: "#7fc0ff" },
    sans: `"Geist", "Inter", system-ui, sans-serif`, mono: `"Geist Mono", Consolas, monospace`,
    radius: [6, 8, 8, 6],
    flush: true,
    pattern: (d) => {
      const line = ink(d, 0.038, 0.035);
      return { image: `linear-gradient(${line} 1px, transparent 1px), linear-gradient(90deg, ${line} 1px, transparent 1px)`, size: "44px 44px" };
    },
  },
  capy: {
    light: { canvas: "#ffffff", rail: "#ffffff", raised: "#ffffff", bubble: "#ffffff", code: "#f6f6f6", fg: "#000000", fg2: "#2b2b2b", muted: "#565a63", subtle: "#676b75", accent: "#000000", accentFg: "#ffffff", signal: "#4a72ea", codeFg: "#2f55c4" },
    dark: { canvas: "#000000", rail: "#000000", raised: "#0c0c0c", bubble: "#0c0c0c", code: "#141414", fg: "#f6f6f6", fg2: "#d2d2d2", muted: "#a0a0a0", subtle: "#888888", accent: "#7699fb", accentFg: "#000000", signal: "#7699fb", codeFg: "#a9c0ff" },
    sans: `"DM Mono", Consolas, monospace`, mono: `"DM Mono", Consolas, monospace`,
    radius: [6, 8, 8, 99],
    flush: true,
    pattern: capybaras,
  },
};

const entries = Object.entries(THEMES) as [PaletteId, Theme][];
const block = (selector: string, vars: Record<string, string | undefined>) =>
  `${selector}{${Object.entries(vars).filter(([, v]) => v).map(([k, v]) => `--${k}:${v}`).join(";")}}`;
const mix = (a: string, percent: number, b = "transparent") => `color-mix(in srgb, ${a} ${percent}%, ${b})`;
/** The number of comma-separated layers in a background-image, ignoring commas inside brackets. */
function layers(image: string): number {
  let depth = 0, count = 1;
  for (const c of image) {
    if (c === "(") depth++;
    else if (c === ")") depth--;
    else if (c === "," && !depth) count++;
  }
  return count;
}

const shapeVars = (t: Theme) => ({
  "r-ctl": `${t.radius[0]}px`, "r-card": `${t.radius[1]}px`, "r-box": `${t.radius[2]}px`, "r-send": `${t.radius[3]}px`,
  "panel-gap": t.flush ? "0px" : "8px", "panel-r": t.flush ? "0px" : "12px", "panel-edge": t.flush ? "1px 0 0 1px" : "1px",
});
function textureVars(t: Theme, dark: boolean) {
  const pattern = t.pattern?.(dark);
  const glow = t.glow?.(dark);
  // Light: the reading column stays plain, so the texture frames the text instead of sitting under it.
  const page = `color-mix(in srgb, var(--canvas, var(--bg)) 85%, transparent)`;
  const column = dark ? undefined : `linear-gradient(90deg, transparent calc(50% - 430px), ${page} calc(50% - 370px), ${page} calc(50% + 370px), transparent calc(50% + 430px))`;
  const glowSizes = glow ? Array(layers(glow)).fill("100% 100%") : [];
  const patternSizes = pattern ? Array(layers(pattern.image)).fill(pattern.size ?? "auto") : [];
  return {
    pattern: pattern?.image ?? "none", "pattern-size": pattern?.size ?? "auto",
    texture: [column, glow, pattern?.image].filter(Boolean).join(", ") || "none",
    "texture-size": [...(column ? ["100% 100%"] : []), ...glowSizes, ...patternSizes].join(", ") || "auto",
  };
}

/** Light surfaces step clearly away from the white page: sidebar, then messages, then code. */
const grounded = (c: Tones, dark: boolean): Tones => dark ? c : { ...c, rail: mix(c.fg, 5, c.rail), bubble: mix(c.fg, 4, c.bubble), code: mix(c.fg, 3, c.code) };

function shellColors(tones: Tones, dark: boolean) {
  const c = grounded(tones, dark);
  return {
    canvas: c.canvas, rail: c.rail, raised: c.raised, bubble: c.bubble, "code-bg": c.code,
    hover: mix(c.fg, 6), active: mix(c.fg, 11),
    line: mix(c.fg, dark ? 8 : 14), "line-strong": mix(c.fg, dark ? 15 : 30),
    fg: c.fg, "fg-2": c.fg2, muted: c.muted, subtle: c.subtle,
    accent: c.accent, "accent-fg": c.accentFg, "accent-soft": mix(c.accent, dark ? 16 : 10),
    signal: c.signal, "code-fg": c.codeFg,
  };
}
function axonColors(tones: Tones, dark: boolean) {
  const c = grounded(tones, dark);
  return {
    bg: c.canvas, "sidebar-bg": c.canvas, frame: dark ? c.rail : c.canvas,
    "surface-1": c.code, "surface-2": dark ? c.raised : c.bubble, "surface-3": mix(c.fg, dark ? 14 : 12, c.canvas),
    "user-box-bg": c.bubble, "composer-bg": c.raised, "composer-border": mix(c.fg, dark ? 15 : 32), pop: c.raised,
    line: mix(c.fg, dark ? 8 : 14), "line-strong": mix(c.fg, dark ? 15 : 30), hover: mix(c.fg, 6),
    "code-bg": c.code, "inline-code-bg": c.code, "code-fg": c.codeFg,
    fg: c.fg, "fg-2": c.fg2, muted: c.muted, faint: c.subtle,
    accent: c.accent, "accent-dim": mix(c.accent, dark ? 16 : 10), focus: c.signal, "send-bg": c.accent, "send-fg": c.accentFg,
    ok: dark ? "#81c995" : "#137333", err: dark ? "#f28b82" : "#b3261e",
    "shadow-float": dark ? "0 12px 36px rgba(0,0,0,.6)" : "0 8px 28px rgba(28,27,25,.14)",
  };
}

export const SHELL_THEMES_CSS = SHELL_READING_CSS + entries.map(([id, t]) => [
  block(`html[data-palette="${id}"]`, { "font-ui": t.sans, "font-code": t.mono, "font-prose": t.prose, ...shapeVars(t) }),
  ...(["light", "dark"] as const).map((mode) => {
    const tones = t[mode];
    return block(`html[data-color-mode="${mode}"][data-palette="${id}"]`, { ...(tones ? shellColors(tones, mode === "dark") : {}), ...textureVars(t, mode === "dark") });
  }),
  ...[false, true].map((dark) => depthCss(id, dark, 0, `html[data-color-mode="${dark ? "dark" : "light"}"][data-palette="${id}"]`)),
].join("\n")).join("\n");

export const AXON_THEMES_CSS = entries.map(([id, t]) => [
  block(`body[data-palette="${id}"]`, { sans: t.sans, mono: t.mono, prose: t.prose, ...shapeVars(t) }),
  ...(["light", "dark"] as const).map((mode) => {
    const tones = t[mode];
    return block(`body.vscode-${mode}[data-palette="${id}"]`, { ...(tones ? axonColors(tones, mode === "dark") : {}), ...textureVars(t, mode === "dark") });
  }),
  ...[false, true].map((dark) => depthCss(id, dark, 1, `body.vscode-${dark ? "dark" : "light"}[data-palette="${id}"]`)),
].join("\n")).join("\n");

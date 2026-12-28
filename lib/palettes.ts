export type PaletteId =
  | "obsidian"
  | "claude"
  | "codex"
  | "cursor"
  | "linear"
  | "github"
  | "notion"
  | "raycast"
  | "warp"
  | "vercel"
  | "capy";

export const PALETTE_KEY = "oai_palette_v2";

export interface PaletteMeta {
  id: PaletteId;
  name: string;
  tagline: string;
  /** Three-color preview: [light canvas, signature accent, dark canvas] */
  swatches: [string, string, string];
}

export const PALETTES: PaletteMeta[] = [
  { id: "obsidian", name: "Antigravity", tagline: "Deep space, drifting particles", swatches: ["#ffffff", "#3b6cf6", "#060608"] },
  { id: "claude", name: "Claude Code", tagline: "Clay on paper grain, serif", swatches: ["#faf9f5", "#d97757", "#262624"] },
  { id: "codex", name: "Codex", tagline: "Quiet mono, soft cloud light", swatches: ["#ffffff", "#8fa8ff", "#181818"] },
  { id: "cursor", name: "Cursor", tagline: "Warm graphite, fine hatch", swatches: ["#f7f7f4", "#f54e00", "#14120b"] },
  { id: "linear", name: "Linear", tagline: "Indigo beam, brushed metal", swatches: ["#ffffff", "#5e6ad2", "#08090a"] },
  { id: "github", name: "GitHub", tagline: "Contribution squares", swatches: ["#ffffff", "#2da44e", "#0d1117"] },
  { id: "notion", name: "Notion", tagline: "Dotted notebook page", swatches: ["#ffffff", "#2383e2", "#191919"] },
  { id: "raycast", name: "Raycast", tagline: "Red light through glass", swatches: ["#ffffff", "#ff6363", "#0b0b0d"] },
  { id: "warp", name: "Warp", tagline: "Terminal type, scanlines", swatches: ["#f6f8fa", "#01a4ff", "#0b0f14"] },
  { id: "vercel", name: "Vercel", tagline: "Black, white, blueprint grid", swatches: ["#ffffff", "#0070f3", "#000000"] },
  { id: "capy", name: "Capy", tagline: "Comic ink, tiny capybaras", swatches: ["#ffffff", "#7699fb", "#000000"] },
];

/** Themes that were replaced, mapped to the closest one we have now. */
export const LEGACY_PALETTES: Record<string, PaletteId> = {
  bordeaux: "raycast", rose: "raycast", cyber: "raycast",
  matcha: "github", emerald: "github", matrix: "warp",
  prussian: "warp", cobalt: "warp", tokyo: "warp", slate: "warp", nord: "warp",
  terracotta: "claude", sunset: "claude",
  espresso: "cursor", amber: "cursor", gruvbox: "cursor",
  aubergine: "linear", violet: "linear", dracula: "linear", catppuccin: "linear",
};

export function normalizePalette(value: string | undefined | null): PaletteId {
  if (!value) return "obsidian";
  if (Object.prototype.hasOwnProperty.call(LEGACY_PALETTES, value)) return LEGACY_PALETTES[value];
  return PALETTES.some((p) => p.id === value) ? (value as PaletteId) : "obsidian";
}

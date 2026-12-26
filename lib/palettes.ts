export type PaletteId =
  | "obsidian"
  | "tokyo"
  | "cyber"
  | "catppuccin"
  | "gruvbox"
  | "dracula"
  | "sunset"
  | "nord"
  | "matrix";

export const PALETTE_KEY = "oai_palette_v1";

export interface PaletteMeta {
  id: PaletteId;
  name: string;
  tagline: string;
  /** Three-color visual preview: [surface, primary accent, secondary accent] */
  swatches: [string, string, string];
}

export const PALETTES: PaletteMeta[] = [
  { id: "obsidian", name: "Obsidian", tagline: "Pure monochrome studio", swatches: ["#0c0d10", "#eef0f4", "#646c7d"] },
  { id: "tokyo", name: "Tokyo Night", tagline: "Midnight indigo & neon cyan", swatches: ["#1a1b26", "#7aa2f7", "#bb9af7"] },
  { id: "cyber", name: "Cyberpunk", tagline: "Laser yellow & neon magenta", swatches: ["#0d0618", "#fcee0a", "#ff2a85"] },
  { id: "catppuccin", name: "Catppuccin", tagline: "Velvet mocha, mauve & peach", swatches: ["#1e1e2e", "#cba6f7", "#fab387"] },
  { id: "gruvbox", name: "Gruvbox", tagline: "Warm espresso & burnt orange", swatches: ["#282828", "#fe8019", "#fabd2f"] },
  { id: "dracula", name: "Dracula", tagline: "Vampire slate, orchid & pink", swatches: ["#282a36", "#bd93f9", "#ff79c6"] },
  { id: "sunset", name: "Outrun", tagline: "Twilight plum & molten gold", swatches: ["#1a0f28", "#ff6b35", "#ffd166"] },
  { id: "nord", name: "Nordic", tagline: "Polar slate & aurora ice", swatches: ["#2e3440", "#88c0d0", "#a3be8c"] },
  { id: "matrix", name: "Matrix CRT", tagline: "Phosphor green & acid lime", swatches: ["#030f07", "#00ff66", "#ccff00"] },
];

const LEGACY_MAP: Record<string, PaletteId> = {
  cobalt: "tokyo",
  amber: "gruvbox",
  emerald: "matrix",
  rose: "sunset",
  violet: "dracula",
};

export function normalizePalette(value: string | undefined | null): PaletteId {
  if (!value) return "obsidian";
  if (value in LEGACY_MAP) return LEGACY_MAP[value];
  return PALETTES.some((p) => p.id === value) ? (value as PaletteId) : "obsidian";
}

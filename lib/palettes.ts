export type PaletteId =
  | "obsidian"
  | "bordeaux"
  | "matcha"
  | "prussian"
  | "terracotta"
  | "espresso"
  | "aubergine"
  | "slate";

export const PALETTE_KEY = "oai_palette_v2";

export interface PaletteMeta {
  id: PaletteId;
  name: string;
  tagline: string;
  /** Three-color preview: [light paper, signature accent, dark cellar] */
  swatches: [string, string, string];
}

export const PALETTES: PaletteMeta[] = [
  { id: "obsidian", name: "Antigravity", tagline: "Warm porcelain & deep space", swatches: ["#faf9f7", "#3b6cf6", "#060608"] },
  { id: "bordeaux", name: "Bordeaux", tagline: "Fine wine, oxblood & cream", swatches: ["#f7f1ea", "#721c2c", "#160b0f"] },
  { id: "matcha", name: "Matcha", tagline: "Kyoto forest & washi paper", swatches: ["#f2f2e8", "#2b593f", "#0e1511"] },
  { id: "prussian", name: "Prussian", tagline: "Maritime ink, brass & cotton", swatches: ["#f2f4f7", "#1b3b6f", "#0d1421"] },
  { id: "terracotta", name: "Terracotta", tagline: "Tuscan sienna & limestone", swatches: ["#f6efe8", "#a64226", "#17110e"] },
  { id: "espresso", name: "Espresso", tagline: "Cognac leather & parchment", swatches: ["#f4ede2", "#8a4b16", "#140f0b"] },
  { id: "aubergine", name: "Aubergine", tagline: "Imperial fig & alabaster", swatches: ["#f5f2f7", "#5c2d6e", "#140e1a"] },
  { id: "slate", name: "Verdigris", tagline: "Petrol teal, copper & mist", swatches: ["#eff4f4", "#1b5e63", "#0d1618"] },
];

const LEGACY_MAP: Record<string, PaletteId> = {
  cobalt: "prussian",
  tokyo: "prussian",
  amber: "espresso",
  gruvbox: "espresso",
  emerald: "matcha",
  matrix: "matcha",
  rose: "bordeaux",
  sunset: "terracotta",
  violet: "aubergine",
  dracula: "aubergine",
  catppuccin: "aubergine",
  cyber: "bordeaux",
  nord: "slate",
};

export function normalizePalette(value: string | undefined | null): PaletteId {
  if (!value) return "obsidian";
  if (value in LEGACY_MAP) return LEGACY_MAP[value];
  return PALETTES.some((p) => p.id === value) ? (value as PaletteId) : "obsidian";
}

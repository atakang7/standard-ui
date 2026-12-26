export type PaletteId = "obsidian" | "cobalt" | "amber" | "emerald" | "rose" | "violet";

export const PALETTE_KEY = "oai_palette_v1";

export const PALETTES: Array<{ id: PaletteId; name: string; swatch: string }> = [
  { id: "obsidian", name: "Obsidian — monochrome studio", swatch: "#9aa1b2" },
  { id: "cobalt", name: "Cobalt — midnight sapphire", swatch: "#4f8cff" },
  { id: "amber", name: "Amber — smoked espresso & gold", swatch: "#f59e0b" },
  { id: "emerald", name: "Emerald — deep pine & jade", swatch: "#10b981" },
  { id: "rose", name: "Rose — velvet plum & crimson", swatch: "#f43f5e" },
  { id: "violet", name: "Violet — astral indigo & iris", swatch: "#a78bfa" },
];

export function normalizePalette(value: string | undefined | null): PaletteId {
  return PALETTES.some((p) => p.id === value) ? (value as PaletteId) : "obsidian";
}

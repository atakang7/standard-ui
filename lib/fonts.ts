export type FontPreset = {
  id: string;
  name: string;
  vibe: string;
  family: string;
  /** Google Fonts CSS URL loaded on demand only when this preset is selected (empty if already loaded). */
  href: string;
  /** Base body font-weight so bold game fonts feel punchy while Inter stays balanced. */
  weight: number;
};

export const FONT_KEY = "oai_font_v1";

export const FONT_PRESETS: FontPreset[] = [
  {
    id: "inter",
    name: "Inter",
    vibe: "Clean Default",
    family: '"Inter", "Segoe UI", -apple-system, BlinkMacSystemFont, system-ui, sans-serif',
    href: "",
    weight: 400,
  },
  {
    id: "chakra",
    name: "Chakra Petch",
    vibe: "Cyberpunk HUD",
    family: '"Chakra Petch", "Inter", system-ui, sans-serif',
    href: "https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@500;600;700&display=swap",
    weight: 600,
  },
  {
    id: "oxanium",
    name: "Oxanium",
    vibe: "Esports Tactical",
    family: '"Oxanium", "Inter", system-ui, sans-serif',
    href: "https://fonts.googleapis.com/css2?family=Oxanium:wght@500;600;700&display=swap",
    weight: 600,
  },
  {
    id: "rajdhani",
    name: "Rajdhani",
    vibe: "FPS Condensed",
    family: '"Rajdhani", "Inter", system-ui, sans-serif',
    href: "https://fonts.googleapis.com/css2?family=Rajdhani:wght@600;700&display=swap",
    weight: 600,
  },
  {
    id: "space",
    name: "Space Grotesk",
    vibe: "Bold Neo-Tech",
    family: '"Space Grotesk", "Inter", system-ui, sans-serif',
    href: "https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&display=swap",
    weight: 500,
  },
  {
    id: "orbitron",
    name: "Orbitron",
    vibe: "Heavy Arcade",
    family: '"Orbitron", "Inter", system-ui, sans-serif',
    href: "https://fonts.googleapis.com/css2?family=Orbitron:wght@600;700&display=swap",
    weight: 600,
  },
  {
    id: "jetbrains",
    name: "JetBrains Mono",
    vibe: "Tactical Terminal",
    family: '"JetBrains Mono", Consolas, ui-monospace, monospace',
    href: "",
    weight: 500,
  },
  {
    id: "syne",
    name: "Syne",
    vibe: "Bold Brutalist",
    family: '"Syne", "Inter", system-ui, sans-serif',
    href: "https://fonts.googleapis.com/css2?family=Syne:wght@600;700&display=swap",
    weight: 600,
  },
  {
    id: "exo2",
    name: "Exo 2",
    vibe: "Sci-Fi RPG",
    family: '"Exo 2", "Inter", system-ui, sans-serif',
    href: "https://fonts.googleapis.com/css2?family=Exo+2:wght@500;600;700&display=swap",
    weight: 600,
  },
  {
    id: "teko",
    name: "Teko",
    vibe: "Tall Shooter HUD",
    family: '"Teko", "Inter", system-ui, sans-serif',
    href: "https://fonts.googleapis.com/css2?family=Teko:wght@500;600;700&display=swap",
    weight: 500,
  },
];

export function getFontPreset(id: string | null | undefined): FontPreset {
  return FONT_PRESETS.find((f) => f.id === id) || FONT_PRESETS[0];
}

export function applyFontToDocument(doc: Document, preset: FontPreset) {
  if (preset.href) {
    let link = doc.getElementById("oai-font-link") as HTMLLinkElement | null;
    if (!link) {
      link = doc.createElement("link");
      link.id = "oai-font-link";
      link.rel = "stylesheet";
      doc.head.appendChild(link);
    }
    if (link.href !== preset.href) link.href = preset.href;
  }
  doc.documentElement.style.setProperty("--font-ui", preset.family);
  doc.body.style.fontWeight = String(preset.weight);
}

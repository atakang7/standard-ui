import "./globals.css";
import type { ReactNode } from "react";
import type { Viewport } from "next";
import { cookies } from "next/headers";
import { ErrorReporter } from "../components/error-reporter";
import { LEGACY_PALETTES, normalizePalette, PALETTE_KEY } from "../lib/palettes";
import { THEME_MOTION_CSS } from "../lib/theme-depth";
import { SHELL_THEMES_CSS, THEME_FONTS_URL } from "../lib/themes";

export const metadata = {
  title: "OAI",
  description: "Coding agent workspace for Axon, powered by OpenRouter",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

const APPEARANCE_MODE_KEY = "standard_llm_appearance_mode_v2";

type AppearanceMode = "light" | "dark" | "system";
type ResolvedMode = "light" | "dark";

function normalizeAppearanceMode(value: string | undefined): AppearanceMode {
  if (value === "light" || value === "dark" || value === "system") {
    return value;
  }
  return "dark";
}

function resolveServerMode(mode: AppearanceMode): ResolvedMode {
  return mode === "light" ? "light" : "dark";
}

function createThemeBootstrapScript(serverMode: AppearanceMode, serverPalette: string) {
  return `
(() => {
  try {
    const key = ${JSON.stringify(APPEARANCE_MODE_KEY)};
    const pKey = ${JSON.stringify(PALETTE_KEY)};
    const serverMode = ${JSON.stringify(serverMode)};
    const rawMode = window.localStorage.getItem(key);
    const mode =
      rawMode === "light" || rawMode === "dark" || rawMode === "system"
        ? rawMode
        : serverMode;
    if (rawMode !== mode) {
      window.localStorage.setItem(key, mode);
    }
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const resolvedMode = mode === "system" ? (prefersDark ? "dark" : "light") : mode;
    document.documentElement.dataset.colorMode = resolvedMode;
    document.documentElement.style.colorScheme = resolvedMode;
    document.cookie = key + "=" + mode + "; Path=/; Max-Age=31536000; SameSite=Lax";
    const stored = window.localStorage.getItem(pKey) || ${JSON.stringify(serverPalette)};
    const savedPalette = ${JSON.stringify(LEGACY_PALETTES)}[stored] || stored;
    document.documentElement.dataset.palette = savedPalette;
    document.cookie = pKey + "=" + savedPalette + "; Path=/; Max-Age=31536000; SameSite=Lax";
  } catch {
    document.documentElement.dataset.colorMode = "dark";
    document.documentElement.style.colorScheme = "dark";
    document.documentElement.dataset.palette = "obsidian";
  }
})();
`;
}

export default function RootLayout({ children }: { children: ReactNode }) {
  const cookieStore = cookies();
  const storedMode = normalizeAppearanceMode(cookieStore.get(APPEARANCE_MODE_KEY)?.value);
  const initialResolvedMode = resolveServerMode(storedMode);
  const initialPalette = normalizePalette(cookieStore.get(PALETTE_KEY)?.value);
  const themeBootstrapScript = createThemeBootstrapScript(storedMode, initialPalette);

  return (
    <html
      lang="en"
      data-color-mode={initialResolvedMode}
      data-palette={initialPalette}
      style={{ colorScheme: initialResolvedMode }}
      suppressHydrationWarning
    >
      <head>
        <link
          rel="stylesheet"
          href={THEME_FONTS_URL}
        />
        <style id="themes" dangerouslySetInnerHTML={{ __html: SHELL_THEMES_CSS + THEME_MOTION_CSS }} />
        <script id="theme-bootstrap" dangerouslySetInnerHTML={{ __html: themeBootstrapScript }} />
      </head>
      <body>
        <ErrorReporter />
        {children}
      </body>
    </html>
  );
}

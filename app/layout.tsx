import "./globals.css";
import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { Inter, JetBrains_Mono } from "next/font/google";
import { ErrorReporter } from "../components/error-reporter";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

const mono = JetBrains_Mono({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-mono-ui",
});

export const metadata = {
  title: "OAI",
  description: "OpenRouter-native coding agent interface",
};

const APPEARANCE_MODE_KEY = "standard_llm_appearance_mode_v1";

type AppearanceMode = "light" | "dark" | "system";
type ResolvedMode = "light" | "dark";

function normalizeAppearanceMode(value: string | undefined): AppearanceMode {
  if (value === "light" || value === "dark" || value === "system") {
    return value;
  }
  return "light";
}

function resolveServerMode(mode: AppearanceMode): ResolvedMode {
  return mode === "dark" ? "dark" : "light";
}

function createThemeBootstrapScript(serverMode: AppearanceMode) {
  return `
(() => {
  try {
    const key = ${JSON.stringify(APPEARANCE_MODE_KEY)};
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
  } catch {
    document.documentElement.dataset.colorMode = "light";
    document.documentElement.style.colorScheme = "light";
  }
})();
`;
}

export default function RootLayout({ children }: { children: ReactNode }) {
  const storedMode = normalizeAppearanceMode(cookies().get(APPEARANCE_MODE_KEY)?.value);
  const initialResolvedMode = resolveServerMode(storedMode);
  const themeBootstrapScript = createThemeBootstrapScript(storedMode);

  return (
    <html
      lang="en"
      className={`${inter.variable} ${mono.variable}`}
      data-color-mode={initialResolvedMode}
      style={{ colorScheme: initialResolvedMode }}
      suppressHydrationWarning
    >
      <head>
        <script id="theme-bootstrap" dangerouslySetInnerHTML={{ __html: themeBootstrapScript }} />
      </head>
      <body>
        <ErrorReporter />
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}

import type { PaletteId } from "./palettes";

/**
 * How long text reads, for our chats and Axon's alike. Everything hangs off --read, the size of
 * the answer, so the proportions hold in every theme; a theme only corrects for how its own
 * typeface looks at a given size. Serifs run small and monospace runs large.
 */
const TUNING: Partial<Record<PaletteId, { read?: number; leading?: number; title?: number; tracking?: string }>> = {
  obsidian: { tracking: ".012em" },
  claude: { read: 15.5, leading: 1.62 },
  warp: { read: 13.5, leading: 1.7, title: 0.95 },
  capy: { read: 14, leading: 1.7, title: 1.25 },
};

function rules(root: string, text: string, bubble: string, dark: string): string {
  const t = `${root} ${text}`;
  return `
${root} { --read: 14.5px; --leading: 1.65; --title: 1; --tracking: normal; }
${t} { font-size: var(--read); line-height: var(--leading); letter-spacing: var(--tracking); }
${dark} ${text} { color: color-mix(in srgb, var(--fg) 87%, transparent); }
${t} :is(h1,h2,h3,h4,strong) { color: var(--fg); }
${t} :is(p,ul,ol) { margin: 0 0 .85em; }
${t} :is(ul,ol) { padding-left: 1.5em; }
${t} li { margin: .65em 0; padding-left: .15em; }
${t} li > :is(ul,ol) { margin: .3em 0 0; }
${t} li > p { margin-bottom: .5em; }
${t} :is(h1,h2,h3,h4) { line-height: 1.3; margin: 1.5em 0 .45em; text-wrap: balance; }
${t} h1 { font-size: calc(1.3em * var(--title)); max-width: 28em; }
${t} h2 { font-size: calc(1.16em * var(--title)); max-width: 32em; }
${t} :is(h3,h4) { font-size: calc(1.04em * var(--title)); max-width: 38em; }
${t} blockquote { margin: 1.2em 0; padding-left: 1.1em; }
${t} hr { margin: 2em 0; }
${t} pre { margin: 1em 0 1.1em; padding: 12px 16px; font-size: 12.5px; line-height: 1.6; }
${t} pre code { font-size: 12.5px; line-height: 1.6; }
${t} table { margin: 1em 0 1.2em; font-size: .92em; line-height: 1.5; }
${t} :is(th,td) { padding: 7px 12px; }
${t} th { font-size: 1em; font-weight: 600; letter-spacing: normal; text-transform: none; }
/* Names in a sentence are words, not chips: a different letter shape and a hint of color. */
${t} :not(pre) > code {
  padding: 0; border: 0; border-radius: 0; background: none; box-shadow: none; font-size: .9em; font-weight: inherit; overflow-wrap: anywhere;
  color: color-mix(in srgb, var(--code-fg, var(--fg)) 45%, var(--fg));
}
${t} :is(h1,h2,h3,h4,strong) > code { color: inherit; }
/* Tables are lines on the page, not cards. */
${t}${t.slice(root.length + 1)} table { border: 0; border-radius: 0; box-shadow: none; background: none; }
${t}${t.slice(root.length + 1)} :is(tr,th,td) { background: none; border-left: 0; border-right: 0; }
${t}${t.slice(root.length + 1)} :is(th,td):first-child { padding-left: 0; font-weight: inherit; }
${t}${t.slice(root.length + 1)} th:first-child { font-weight: 600; }
${t} > :first-child { margin-top: 0; }
${t} > :last-child { margin-bottom: 0; }
${root} ${bubble} { font-size: var(--read); line-height: 1.55; letter-spacing: var(--tracking); }
${(Object.entries(TUNING) as [PaletteId, NonNullable<(typeof TUNING)[PaletteId]>][]).map(([id, v]) =>
    `${root.replace("[data-palette]", `[data-palette="${id}"]`)}${root.startsWith("body") ? "" : ":root"} { ${v.read ? `--read: ${v.read}px;` : ""} ${v.leading ? `--leading: ${v.leading};` : ""} ${v.title ? `--title: ${v.title};` : ""} ${v.tracking ? `--tracking: ${v.tracking};` : ""} }`).join("\n")}
`;
}

export const SHELL_READING_CSS = rules("html[data-palette]", ".prose", ".bubble", `html[data-color-mode="dark"][data-palette]`);
export const AXON_READING_CSS = rules("body[data-palette]", ".text", ".user-box", "body.vscode-dark[data-palette]");

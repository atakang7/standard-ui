import type { PaletteId } from "./palettes";

/**
 * How long text reads, for our chats and Axon's alike. Everything hangs off --read, the size of
 * the answer, so the proportions hold in every theme; a theme only corrects for how its own
 * typeface looks at a given size. Serifs run small and monospace runs large.
 */
const TUNING: Partial<Record<PaletteId, { read?: number; leading?: number; title?: number; tracking?: string }>> = {
  obsidian: { tracking: ".012em" },
  claude: { read: 17, leading: 1.68 },
  warp: { read: 14.5, leading: 1.75, title: 0.92 },
  capy: { read: 15, leading: 1.75, title: 1.25 },
};

function rules(root: string, text: string, bubble: string, dark: string): string {
  const t = `${root} ${text}`;
  const block = `${t} > :is(p,ul,ol,blockquote,h1,h2,h3,h4)`;
  return `
${root} { --read: 16px; --leading: 1.7; --title: 1; --tracking: normal; }
${t} { font-size: var(--read); line-height: var(--leading); letter-spacing: var(--tracking); }
${dark} ${text} { color: color-mix(in srgb, var(--fg) 87%, transparent); }
${t} :is(h1,h2,h3,h4,strong) { color: var(--fg); }
${block} { max-width: 43em; }
${t} :is(p,ul,ol) { margin: 0 0 1em; }
${t} :is(ul,ol) { padding-left: 1.5em; }
${t} li { margin: .45em 0; padding-left: .15em; }
${t} li > :is(ul,ol) { margin: .45em 0 0; }
${t} li > p { margin-bottom: .5em; }
${t} :is(h1,h2,h3,h4) { line-height: 1.3; margin: 1.7em 0 .55em; text-wrap: balance; }
${t} h1 { font-size: calc(1.5em * var(--title)); max-width: 28em; }
${t} h2 { font-size: calc(1.3em * var(--title)); max-width: 32em; }
${t} :is(h3,h4) { font-size: calc(1.12em * var(--title)); max-width: 38em; }
${t} blockquote { margin: 1.2em 0; padding-left: 1.1em; }
${t} hr { margin: 2em 0; }
${t} pre { margin: 1.2em 0 1.4em; padding: 14px 18px; font-size: 13.5px; line-height: 1.65; }
${t} pre code { font-size: 13.5px; line-height: 1.65; }
${t} table { margin: 1.2em 0 1.5em; font-size: .9em; line-height: 1.5; }
${t} :is(th,td) { padding: 9px 14px; }
${t} th { font-size: 1em; font-weight: 600; letter-spacing: normal; text-transform: none; }
${t} > :first-child { margin-top: 0; }
${t} > :last-child { margin-bottom: 0; }
${root} ${bubble} { font-size: calc(var(--read) - .5px); line-height: 1.6; letter-spacing: var(--tracking); }
${(Object.entries(TUNING) as [PaletteId, NonNullable<(typeof TUNING)[PaletteId]>][]).map(([id, v]) =>
    `${root.replace("[data-palette]", `[data-palette="${id}"]`)}${root.startsWith("body") ? "" : ":root"} { ${v.read ? `--read: ${v.read}px;` : ""} ${v.leading ? `--leading: ${v.leading};` : ""} ${v.title ? `--title: ${v.title};` : ""} ${v.tracking ? `--tracking: ${v.tracking};` : ""} }`).join("\n")}
`;
}

export const SHELL_READING_CSS = rules("html[data-palette]", ".prose", ".bubble", `html[data-color-mode="dark"][data-palette]`);
export const AXON_READING_CSS = rules("body[data-palette]", ".text", ".user-box", "body.vscode-dark[data-palette]");

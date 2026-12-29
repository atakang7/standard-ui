import type { PaletteId } from "./palettes";

/**
 * What makes each theme feel like its app beyond colour: how it marks the current row, draws a
 * message, shapes its buttons and sets its headings. Written once with $parts, which expand to our
 * pages' selectors and to Axon's; a rule naming a part one side lacks is left out of that side.
 */
const PARTS: Record<string, [shell: string | null, axon: string | null]> = {
  root: ["", ""],
  box: [".msgbox", ".composer"],
  bubble: [".bubble", ".user-box"],
  wrap: [null, ".user-wrap"],
  useractions: [null, ".user-actions"],
  send: [".send-btn", ".send"],
  h: [".prose :is(h1,h2,h3)", ".text :is(h1,h2,h3)"],
  h12: [".prose :is(h1,h2)", ".text :is(h1,h2)"],
  pre: [".prose pre", ".text pre"],
  code: [".prose :not(pre) > code", ".text :not(pre) > code"],
  link: [".prose a", ".text a"],
  strong: [".prose strong", ".text strong"],
  marker: [".prose li::marker", ".text li::marker"],
  quote: [".prose blockquote", ".text blockquote"],
  new: [".new-btn", null],
  row: [".row", null],
  on: [".row-active", null],
  label: [".section-label", null],
  title: [null, ".title-text"],
  bar: [null, ".topbar"],
  dot: [null, ".state-dot"],
  tool: [null, ".step > summary"],
  toolicon: [null, ".step-icon"],
  failed: [null, ".step.error .step-icon"],
  running: [null, ".step.running .step-icon"],
  thinkicon: [null, ".thinking .step-icon"],
  toolname: [null, ".step-name"],
  welcome: [null, ".welcome-mark"],
  spark: [null, ".welcome-mark .spark"],
  suggestion: [null, ".suggestion"],
  chip: [null, ".route-chip"],
  answer: [null, ".turn.assistant"],
  steps: [null, ".steps"],
  stepbody: [null, ".step-body"],
  openicon: [null, ".step[open] > summary > .step-icon"],
  live: [".think-live", ".thinking.live .think-name"],
  liveicon: [null, ".thinking.live .step-icon"],
  verb: [null, ":is(.status-verb,.spinner)"],
};

const GOOGLE = "#4285f4,#9b72cb,#d96570,#f9ab00,#34a853,#4285f4";
const POSTER = `font-family:"Bebas Neue","Arial Narrow",sans-serif;font-weight:400;letter-spacing:.02em`;
const fullWidthMessage = "$wrap{max-width:100%;width:100%} $useractions{right:6px;margin:0}";

/** Light sweeping across the word while the model thinks. */
const shimmer = (colors: string) => `$live{background:linear-gradient(90deg,${colors}) 0 0/200% 100%;background-clip:text;-webkit-background-clip:text;color:transparent;animation:theme-sweep 2s linear infinite}`;
/** One line through every step's mark, as in an activity feed. */
const timeline = (width: number, color: string) => `
    $steps{position:relative} $steps::before{content:"";position:absolute;left:${8 - width / 2}px;top:14px;bottom:14px;width:${width}px;background:${color}}
    $toolicon{position:relative;z-index:1;background:var(--bg);border-radius:50%}`;

/** Used by the rules above; emitted once per page. */
export const THEME_MOTION_CSS = `
@keyframes theme-sweep{from{background-position:200% 0}to{background-position:0 0}}
@keyframes theme-pulse{50%{opacity:.35;transform:scale(.8) rotate(60deg)}}
@keyframes theme-blink{50%{opacity:0}}
@media (prefers-reduced-motion:reduce){.think-live,.thinking.live *,.thinking.live *::before,.thinking.live *::after{animation:none!important}}`;

const DEPTH: Record<PaletteId, (dark: boolean) => string> = {
  /* Google: pills, and the four-colour ring that lights when you write. */
  obsidian: (d) => `
    $new{border-radius:99px;padding-left:7px;background:transparent;border-color:transparent;color:${d ? "#c6d6ff" : "#1b3f94"};font-weight:500} $new:hover{background:${d ? "#1d2333" : "#e8effe"}}
    $row{border-radius:99px} $on{background:${d ? "#1d2333" : "#e8effe"};color:${d ? "#d6e2ff" : "#1b3f94"}}
    $box{border:1.5px solid transparent;border-radius:24px;background:linear-gradient(var(--pop,var(--raised)),var(--pop,var(--raised))) padding-box,linear-gradient(var(--line-strong),var(--line-strong)) border-box}
    $box:focus-within{border-color:transparent;background:linear-gradient(var(--pop,var(--raised)),var(--pop,var(--raised))) padding-box,linear-gradient(100deg,${GOOGLE}) border-box;box-shadow:0 6px 32px ${d ? "rgba(90,130,255,.16)" : "rgba(66,133,244,.14)"}}
    $bubble{border-radius:20px 20px 4px 20px}
    $h{font-weight:500;letter-spacing:-.015em}
    $welcome{font-size:30px;font-weight:500;background:linear-gradient(95deg,#4285f4,#9b72cb 45%,#d96570);background-clip:text;-webkit-background-clip:text;color:transparent}
    $spark{color:#4285f4} $suggestion{border-radius:16px}
    ${shimmer(GOOGLE)} $verb{color:${d ? "#8ab4f8" : "#1a5fd0"}}
    $steps{padding:4px 14px;border-radius:16px;background:${d ? "#111116" : "#f3f5fa"}}`,

  /* The terminal: a coral prompt, a dot per action, an asterisk for thought; serif for the writing. */
  claude: (d) => `
    $new{border-color:transparent;background:transparent;color:${d ? "#e08a6d" : "#a84a2c"};font-weight:500} $new:hover{background:var(--hover)}
    $on{background:${d ? "#30302e" : "#dbd7c9"}}
    $title,$welcome{font-family:"Source Serif 4",Georgia,serif;font-weight:500;font-size:16px;letter-spacing:-.01em}
    $welcome{font-size:30px} $spark{color:#d97757}
    $h{font-family:"Source Serif 4",Georgia,serif;font-weight:600;letter-spacing:-.015em}
    $toolicon svg{display:none} $toolicon::before{content:"●";font-size:10px;line-height:16px;text-align:center;color:${d ? "#7fb08a" : "#4d8a5b"}}
    $thinkicon::before{content:"✻";font-size:14px;color:#d97757}
    $running::before{color:var(--muted)} $failed::before{color:var(--err)}
    $toolname{font-family:var(--mono);font-weight:600}
    $bubble{border-color:transparent;border-radius:12px;padding-left:30px;position:relative}
    $bubble::before{content:"❯";position:absolute;left:13px;color:#d97757;font-weight:600}
    $box{border-radius:16px;box-shadow:0 4px 20px rgba(0,0,0,${d ? ".2" : ".05"})} $box:focus-within{border-color:${d ? "#8a5341" : "#d9a08b"};box-shadow:0 4px 20px rgba(0,0,0,${d ? ".25" : ".07"})}
    $root{caret-color:#d97757} $marker{color:#d97757} $quote{border-left:2px solid #d97757}
    $liveicon::before{animation:theme-pulse 1.4s ease-in-out infinite} $live,$verb{color:${d ? "#e08a6d" : "#a84a2c"}}
    $stepbody{position:relative} $stepbody::before{content:"⎿";position:absolute;left:-18px;top:0;color:var(--muted)}`,

  /* Soft and borderless: big rounded shapes, one black circle. */
  codex: (d) => `
    $new{border-color:transparent;background:transparent;border-radius:10px} $new:hover{background:var(--hover)}
    $row{border-radius:10px} $on{background:${d ? "#2a2a2a" : "#dcdcdf"}}
    $box{border-radius:26px;border-color:${d ? "#333" : "#cfcfd6"};box-shadow:0 8px 30px rgba(${d ? "0,0,0,.3" : "60,70,120,.08"})} $box:focus-within{border-color:${d ? "#454545" : "#adadb8"};box-shadow:0 8px 34px rgba(${d ? "0,0,0,.4" : "60,70,120,.13"})}
    $bubble{border-color:transparent;border-radius:22px;padding:10px 18px}
    $title{font-weight:600} $h{font-weight:600;letter-spacing:-.02em}
    $toolname{font-weight:400;color:var(--muted)} $tool:hover{background:transparent}
    $welcome{font-size:28px;font-weight:600;letter-spacing:-.03em} $spark{display:none} $suggestion{border-radius:18px}
    $pre{border-color:transparent;border-radius:16px}
    ${shimmer("var(--muted),var(--muted) 35%,var(--fg) 50%,var(--muted) 65%,var(--muted)")} $verb{color:var(--muted)}`,

  /* The editor's agent pane: messages are full-width input cards, tool lines whisper. */
  cursor: (d) => `
    ${fullWidthMessage}
    $bubble{width:100%;max-width:100%;border:1px solid ${d ? "#39362b" : "#c4c1b4"};border-radius:8px;padding:9px 12px;background:${d ? "#1e1c14" : "#fdfdfb"}}
    $new{justify-content:center;border-color:${d ? "#39362b" : "#c4c1b4"};background:${d ? "#24221a" : "#fdfdfb"}}
    $on{background:${d ? "#2a2820" : "#d9d6cb"}} $row{height:26px;font-size:12.5px}
    $label{font-size:11px;letter-spacing:.01em}
    $box{border-radius:10px;border-color:${d ? "#39362b" : "#c4c1b4"};box-shadow:none} $box:focus-within{border-color:${d ? "#5b5748" : "#aaa79a"};box-shadow:none}
    $toolicon{display:none} ${d ? "" : "$thinkicon{display:grid;opacity:.55}"} $toolname{font-weight:500;color:var(--muted)} $tool{font-size:12.5px}
    $chip{background:var(--hover);border-radius:99px}
    $title{font-size:12.5px} $h{font-weight:600;letter-spacing:-.02em} $link{color:${d ? "#f2a680" : "#b83d00"}}
    $root{caret-color:#f54e00} $welcome{font-size:26px;font-weight:500;letter-spacing:-.03em} $spark{color:#f54e00}
    ${shimmer("var(--muted),var(--muted) 35%,var(--fg) 50%,var(--muted) 65%,var(--muted)")} $verb{color:${d ? "#f76a2a" : "#b83d00"}}`,

  /* Machined surfaces: a lit top edge on everything raised. */
  linear: (d) => {
    const lit = d ? "inset 0 1px 0 rgba(255,255,255,.07),0 1px 2px rgba(0,0,0,.5)" : "inset 0 -1px 0 rgba(20,20,60,.05),0 1px 2px rgba(20,20,60,.08)";
    return `
    $new{border-color:var(--line-strong);background:${d ? "linear-gradient(#212228,#18191d)" : "linear-gradient(#fff,#f8f8fb)"};box-shadow:${lit};font-weight:500}
    $on{background:${d ? "#1b1c21" : "#dadae4"};box-shadow:${d ? "inset 0 0 0 1px rgba(255,255,255,.045)" : "none"}} $row{font-weight:500}
    $label{font-size:11.5px;font-weight:500}
    $box{background:${d ? "linear-gradient(#1b1c21,#141519)" : "#fff"};box-shadow:${lit},0 12px 32px rgba(${d ? "0,0,0,.4" : "40,40,90,.07"})} $box:focus-within{border-color:rgba(94,106,210,.75);box-shadow:${lit},0 0 0 3px rgba(94,106,210,.16)}
    $send:not(:disabled){background:linear-gradient(#6f7be0,#5560c8);color:#fff;box-shadow:inset 0 1px 0 rgba(255,255,255,.22)}
    $bubble{box-shadow:${lit};border-color:var(--line)}
    $title,$toolname{font-weight:500;letter-spacing:-.012em} $h{font-weight:600;letter-spacing:-.025em}
    $toolicon svg{display:none} $toolicon::before{content:"";width:12px;height:12px;margin:2px;border-radius:50%;border:1.5px solid #5e6ad2;background:radial-gradient(circle,#5e6ad2 0 2.5px,transparent 3px)}
    $running::before{border-color:#d9a514;background:none} $failed::before{border-color:var(--err);background:radial-gradient(circle,var(--err) 0 2.5px,transparent 3px)}
    $thinkicon::before{border:1.5px dashed var(--muted);background:none}
    $welcome{font-size:30px;font-weight:600;letter-spacing:-.035em${d ? ";background:linear-gradient(#fff,#9a9fae);background-clip:text;-webkit-background-clip:text;color:transparent" : ""}} $spark{display:none}${timeline(1, d ? "#2b2c33" : "#cfcfda")}
    $live,$verb{color:${d ? "#aab1f5" : "#4450b5"}}`;
  },

  /* A pull request: green button, blue marker on the current row, comment boxes, passed checks. */
  github: (d) => {
    const line = d ? "#3d444d" : "#c5ced7";
    const mark = (fill: string, path: string) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'><circle cx='8' cy='8' r='7' fill='${fill}'/><path d='${path}' fill='none' stroke='white' stroke-width='1.6'/></svg>`).replace(/'/g, "%27")}")`;
    return `
    $new{background:${d ? "#238636" : "#1f883d"};border-color:${d ? "rgba(255,255,255,.1)" : "rgba(31,35,40,.15)"};color:#fff;font-weight:600} $new:hover{background:${d ? "#2a9440" : "#1c8139"}}
    $on{position:relative;font-weight:600} $on::before{content:"";position:absolute;left:-7px;top:3px;bottom:3px;width:4px;border-radius:6px;background:${d ? "#4493f8" : "#0969da"}}
    $label{font-weight:600;font-size:12px}
    ${fullWidthMessage}
    $bubble{width:100%;max-width:100%;border:1px solid ${d ? "#1f4a86" : "#a8cdf5"};background:${d ? "#111d2e" : "#ddf4ff"};border-radius:6px;padding:10px 16px}
    $box{border-color:${line};box-shadow:none} $box:focus-within{border-color:${d ? "#4493f8" : "#0969da"};box-shadow:0 0 0 1px ${d ? "#4493f8" : "#0969da"}}
    $send:not(:disabled){background:${d ? "#238636" : "#1f883d"};color:#fff}
    $bar{border-bottom:1px solid ${line}} $title{font-weight:600;font-size:14px}
    $h{font-weight:600} $h12{border-bottom:1px solid ${line};padding-bottom:.3em}
    $link{color:${d ? "#4493f8" : "#0969da"};text-decoration:underline} $pre{border-color:transparent} $quote{border-left:4px solid ${line};color:var(--muted)}
    $code{background:${d ? "rgba(101,108,118,.25)" : "rgba(129,139,152,.14)"};color:var(--fg)}
    $toolicon svg{display:none} $toolicon::before{content:"";width:16px;height:16px;background:${mark(d ? "#238636" : "#1f883d", "M5 8.2l2.1 2.1L11 6.3")} center/contain no-repeat}
    $running::before{background-image:${mark(d ? "#9e6a03" : "#bf8700", "M8 4.5V8l2.2 1.5")}} $failed::before{background-image:${mark(d ? "#da3633" : "#cf222e", "M5.5 5.5l5 5M10.5 5.5l-5 5")}}
    $thinkicon::before{width:10px;height:10px;margin:3px;border:2px solid var(--muted);border-radius:50%;background:none}
    $toolname{font-weight:600} $welcome{font-size:26px;font-weight:600} $spark{display:none}${timeline(2, line)}
    $live,$verb{color:${d ? "#d29922" : "#875e00"}}`;
  },

  /* A page of blocks: big bold titles, callouts, nothing outlined that need not be. */
  notion: (d) => `
    $new{border-color:transparent;background:transparent;font-weight:500} $new:hover{background:var(--hover)}
    $row{font-weight:500;border-radius:6px} $on{background:${d ? "rgba(255,255,255,.07)" : "rgba(55,53,47,.08)"};font-weight:600}
    $label{font-size:12px;font-weight:600}
    ${fullWidthMessage}
    $bubble{width:100%;max-width:100%;border-color:transparent;border-radius:4px;padding:14px 16px 14px 42px;position:relative;background:${d ? "#262626" : "#f4f3ef"}}
    $bubble::before{content:"💬";position:absolute;left:14px;font-size:16px;line-height:1.4}
    $box{border-radius:12px;box-shadow:0 2px 12px rgba(0,0,0,${d ? ".3" : ".06"})} $box:focus-within{border-color:#2383e2;box-shadow:0 0 0 2px rgba(35,131,226,.25)}
    $title{font-weight:600;font-size:14px} $h{font-weight:700;letter-spacing:-.015em;font-size:1.45em}
    $quote{border-left:3px solid var(--fg);font-style:normal;color:var(--fg)} $link{color:inherit;text-decoration:underline;text-decoration-color:var(--muted);text-underline-offset:3px}
    $pre{border-color:transparent;border-radius:4px;padding:18px 20px} $code{background:${d ? "rgba(135,131,120,.25)" : "rgba(135,131,120,.15)"}}
    $toolicon svg{display:none} $toolicon::before{content:"▸";font-size:15px;line-height:16px;text-align:center;color:var(--fg)}
    $openicon{transform:rotate(90deg)} $stepbody{border-left:1px solid var(--line-strong);padding-left:14px;margin-left:8px} $live,$verb{color:${d ? "#4a9ae8" : "#1f76cd"}}
    $toolname{font-weight:500} $welcome{font-size:34px;font-weight:700;letter-spacing:-.025em} $spark{display:none}
    $root::selection,$root ::selection{background:rgba(35,131,226,.28)}`,

  /* The launcher: glass plates, keycap buttons, a red glow under your hands. */
  raycast: (d) => {
    const key = d ? "inset 0 1px 0 rgba(255,255,255,.14),inset 0 -1px 0 rgba(0,0,0,.5),0 1px 3px rgba(0,0,0,.6)" : "inset 0 -2px 0 rgba(0,0,0,.06),0 1px 2px rgba(0,0,0,.12)";
    return `
    $new{border-color:${d ? "#303036" : "#dcd9dc"};background:${d ? "linear-gradient(#2a2a30,#1c1c20)" : "linear-gradient(#fff,#f7f5f7)"};box-shadow:${key};font-weight:500}
    $row{font-weight:500} $on{background:${d ? "rgba(255,255,255,.1)" : "rgba(0,0,0,.075)"}} $label{font-size:11.5px;font-weight:600}
    $box{border-radius:14px;border-color:${d ? "rgba(255,255,255,.14)" : "rgba(0,0,0,.13)"};background:${d ? "rgba(28,28,33,.82)" : "rgba(255,255,255,.86)"};backdrop-filter:blur(24px);box-shadow:inset 0 1px 0 rgba(255,255,255,.08),0 18px 50px rgba(${d ? "0,0,0,.55" : "80,20,30,.12"})}
    $box:focus-within{border-color:rgba(255,99,99,.55);box-shadow:inset 0 1px 0 rgba(255,255,255,.08),0 14px 50px rgba(255,70,80,${d ? ".17" : ".13"})}
    $send:not(:disabled){background:linear-gradient(${d ? "#ff7a7a,#ef4a50" : "#dc3a42,#c4272f"});color:${d ? "#1c0506" : "#fff"};box-shadow:${key}}
    $bubble{border-color:${d ? "rgba(255,255,255,.1)" : "rgba(0,0,0,.09)"};background:${d ? "linear-gradient(#232328,#19191d)" : "linear-gradient(#fff,#f7f5f6)"};box-shadow:${key}}
    $code{border:1px solid var(--line-strong);border-radius:5px;box-shadow:${d ? "inset 0 -1px 0 rgba(0,0,0,.5)" : "inset 0 -1px 0 rgba(0,0,0,.06)"}}
    $toolicon{width:20px;height:20px;margin:0 -2px;place-items:center;border-radius:5px;background:${d ? "#26262b" : "#efecee"};box-shadow:${d ? "inset 0 1px 0 rgba(255,255,255,.1)" : "none"}} $toolicon svg{width:13px;height:13px}
    $steps{padding:5px 13px;border:1px solid var(--line);border-radius:12px;background:${d ? "rgba(24,24,28,.8)" : "#fbfafb"}} $live,$verb{color:${d ? "#ff8a8a" : "#c4272f"}}
    $title{font-weight:600} $h{font-weight:600;letter-spacing:-.015em} $chip{background:var(--hover)}
    $welcome{font-size:28px;font-weight:600;letter-spacing:-.02em} $spark{color:#ff6363} $suggestion{box-shadow:${key}}`;
  },

  /* Command blocks: a prompt, its output, a rule across, and a cyan edge on the live one. */
  warp: (d) => {
    const cyan = d ? "#3cb8ff" : "#0284d1";
    return `
    ${fullWidthMessage}
    $bubble{width:100%;max-width:100%;border:0;border-top:1px solid var(--line-strong);border-radius:0;background:transparent;padding:12px 0 2px 22px;position:relative;font-weight:600}
    $bubble::before{content:"❯";position:absolute;left:2px;color:${cyan};font-weight:700}
    $answer{margin-bottom:14px}
    $new{border-style:dashed;border-color:var(--line-strong);background:transparent}
    $on{border-radius:0 4px 4px 0;background:${d ? "rgba(60,184,255,.1)" : "rgba(2,132,209,.1)"};box-shadow:inset 2px 0 0 ${cyan}} $row{font-size:12.5px}
    $label{font-size:11px;letter-spacing:.02em}
    $box{border-left:3px solid ${cyan};box-shadow:none} $box:focus-within{border-color:var(--line-strong);border-left-color:${cyan};box-shadow:0 0 28px ${d ? "rgba(60,184,255,.1)" : "rgba(2,132,209,.1)"}}
    $root{caret-color:${cyan}} $toolicon svg{display:none} $toolicon::before{content:"$";font-weight:700;line-height:16px;text-align:center;color:${d ? "#7ee0b0" : "#12805a"}}
    $failed::before{color:var(--err)}
    $thinkicon::before{content:"#";color:var(--muted)} $toolname{font-weight:500}
    $h{font-weight:700;font-size:1.1em;color:${d ? "#c4a5ff" : "#6a3fc0"}} $marker{color:${cyan}} $link{color:${cyan}}
    $live::after{content:"▋";margin-left:3px;color:${cyan};animation:theme-blink 1s step-end infinite} $verb{color:${cyan}}
    $dot{border-radius:1px;height:12px;width:6px} $title{font-weight:600}
    $welcome{font-size:22px;font-weight:700} $spark{color:${cyan}}`;
  },

  /* Inverted buttons, tight headlines, blueprint crosses on the corners. */
  vercel: (d) => {
    const cross = d ? "#8f8f8f" : "#6b6b6b";
    const plus = `linear-gradient(${cross},${cross}) center/11px 1px no-repeat,linear-gradient(${cross},${cross}) center/1px 11px no-repeat`;
    return `
    $new{background:${d ? "#ededed" : "#171717"};border-color:transparent;color:${d ? "#0a0a0a" : "#fff"};font-weight:500} $new:hover{background:${d ? "#cfcfcf" : "#383838"}}
    $on{background:${d ? "#1f1f1f" : "#dedede"};font-weight:500}
    $label{font-family:"Geist Mono",Consolas,monospace;font-size:11px;text-transform:uppercase;letter-spacing:.04em}
    $box{position:relative;overflow:visible;border-radius:0;box-shadow:none} $box:focus-within{border-color:var(--muted);box-shadow:none}
    $box::before,$box::after{content:"";position:absolute;width:11px;height:11px;background:${plus};pointer-events:none}
    $box::before{left:-6px;top:-6px} $box::after{right:-6px;bottom:-6px}
    $bubble{border:1px solid var(--line-strong);background:${d ? "#0a0a0a" : "#fff"}}
    $h{font-weight:600;letter-spacing:-.04em;font-size:1.4em} $title{font-weight:600;letter-spacing:-.02em}
    $toolicon svg{display:none} $toolicon::before{content:"";width:8px;height:8px;margin:4px;border-radius:50%;background:#50e3c2} $running::before{background:#f5a623} $failed::before{background:var(--err)} $thinkicon::before{background:var(--muted)}
    $toolname{font-family:var(--mono);font-weight:500;font-size:12.5px}
    $steps{padding:5px 13px;border:1px solid var(--line-strong);background:${d ? "#0a0a0a" : "#fafafa"}} $live,$verb{color:${d ? "#f5a623" : "#945c00"}}
    $link{text-decoration:underline;text-underline-offset:3px} $strong{font-weight:600}
    $welcome{font-size:36px;font-weight:600;letter-spacing:-.055em} $spark{display:none} $suggestion{border-radius:0}`;
  },

  /* Comic ink: thin outline, thick on the left and bottom; black pills; a blue sticker. */
  capy: (d) => {
    const inked = "border:1px solid var(--fg);box-shadow:-2px 2px 0 var(--fg)";
    return `
    $box,$box:focus-within,$bubble,$new,$suggestion{${inked}}
    $new:hover{background:#7699fb;color:#000} $new:active{transform:translate(-2px,2px);box-shadow:none}
    $on{border-radius:99px;background:var(--fg);color:${d ? "#000" : "#fff"}} $on svg,$on button{color:inherit}
    $label{${POSTER};font-size:15px;color:var(--fg)}
    $title{${POSTER};font-size:18px} $h{${POSTER};font-size:1.55em} $welcome{${POSTER};font-size:44px;text-transform:uppercase} $spark{color:#7699fb}
    $pre{border:1.6px solid var(--fg);border-radius:0;box-shadow:none}
    $code{background:${d ? "#1b2340" : "#e4ebff"};border-radius:3px}
    $send:not(:disabled){background:#7699fb;color:#000;border:1px solid var(--fg);box-shadow:-1px 2px 0 var(--fg)}
    $steps{padding:5px 13px;border:1px dashed var(--fg);border-radius:8px;background:var(--bg)} $live,$verb{color:${d ? "#7699fb" : "#2f55c4"}}
    $toolname{font-weight:500} $marker{color:var(--fg)} $link{text-decoration:underline;text-underline-offset:3px}
    $root::selection,$root ::selection{background:#7699fb;color:#000}`;
  },
};

/** The rules for one side (0 our pages, 1 Axon), each selector prefixed with the themed root. */
export function depthCss(id: PaletteId, dark: boolean, side: 0 | 1, root: string): string {
  const out: string[] = [];
  for (const [, selectors, body] of Array.from(DEPTH[id](dark).matchAll(/([^{}]+)\{([^{}]*)\}/g))) {
    const kept = selectors.split(",").map((s) => s.trim()).flatMap((s) => {
      const [, name, rest] = s.match(/^\$(\w+)([\s\S]*)$/) ?? [];
      const part = PARTS[name]?.[side];
      return part == null ? [] : [`${root}${part && " "}${part}${rest}`];
    });
    if (kept.length) out.push(`${kept.join(",")}{${body}}`);
  }
  return out.join("\n");
}

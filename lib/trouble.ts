/** The part of an error worth reading: no JSON wrapping, no stack, one short line. */
export function plainReason(raw: unknown): string {
  let text = (raw instanceof Error ? raw.message : String(raw ?? "")).trim();
  if (/failed to fetch|networkerror|load failed|fetch failed|unexpected (token|end)/i.test(text)) return "The server can't be reached.";
  const inner = /"message"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(text);
  if (inner) text = inner[1].replace(/\\n/g, " ").replace(/\\(.)/g, "$1");
  text = (text.split(/\n\s*at |\n\s*goroutine /)[0] || text).replace(/\s+/g, " ").replace(/^(error|cortex|axon)\s*:\s*/i, "");
  if (text.length > 220) text = `${text.slice(0, 217).trimEnd()}…`;
  return text;
}

import { isSafeMenuHref } from "./schema";

// A deliberately small Markdown subset for admin-written pages. It produces plain data;
// the React renderer outputs text nodes only, so any HTML in the source shows as text.
//   ## Heading / ### Sub-heading   (a single "#" is treated as "##": the page title is the h1)
//   - item / * item                (bullet list)
//   1. item                        (numbered list)
//   **bold**, [text](/path or https://…)
//   blank line                     (new paragraph)

export type Inline = { t: "text"; v: string } | { t: "bold"; v: string } | { t: "link"; v: string; href: string };
export type Block =
  | { t: "h2" | "h3"; c: Inline[] }
  | { t: "p"; lines: Inline[][] }
  | { t: "ul" | "ol"; items: Inline[][] };

const INLINE = /\*\*([^*\n]+)\*\*|\[([^\]\n]+)\]\(([^)\s]+)\)/g;

export function parseInline(src: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const m of src.matchAll(INLINE)) {
    if (m.index > last) out.push({ t: "text", v: src.slice(last, m.index) });
    if (m[1] !== undefined) out.push({ t: "bold", v: m[1] });
    else if (isSafeMenuHref(m[3])) out.push({ t: "link", v: m[2], href: m[3] });
    else out.push({ t: "text", v: m[2] }); // unsafe link: keep the text, drop the URL
    last = m.index + m[0].length;
  }
  if (last < src.length) out.push({ t: "text", v: src.slice(last) });
  return out;
}

export function parseMarkdown(src: string): Block[] {
  const blocks: Block[] = [];
  let para: Inline[][] = [];
  let list: { t: "ul" | "ol"; items: Inline[][] } | null = null;
  const flush = () => {
    if (para.length) blocks.push({ t: "p", lines: para });
    if (list) blocks.push(list);
    para = [];
    list = null;
  };
  for (const raw of src.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    const h = /^(#{1,3})\s+(.+)$/.exec(line);
    if (h) {
      flush();
      blocks.push({ t: h[1].length === 3 ? "h3" : "h2", c: parseInline(h[2]) });
      continue;
    }
    const li = /^(?:([-*])|(\d+)[.)])\s+(.+)$/.exec(line);
    if (li) {
      const kind = li[1] ? "ul" : "ol";
      if (para.length) {
        blocks.push({ t: "p", lines: para });
        para = [];
      }
      if (list && list.t !== kind) {
        blocks.push(list);
        list = null;
      }
      list ??= { t: kind, items: [] };
      list.items.push(parseInline(li[3]));
      continue;
    }
    if (list) {
      blocks.push(list);
      list = null;
    }
    para.push(parseInline(line));
  }
  flush();
  return blocks;
}

/** Plain text (for descriptions/excerpts). */
export function markdownToText(src: string, max = 170): string {
  const text = parseMarkdown(src)
    .flatMap((b) => (b.t === "p" ? b.lines.flat() : "c" in b ? b.c : b.items.flat()))
    .map((i) => i.v)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > max ? text.slice(0, max - 1).trimEnd() + "…" : text;
}

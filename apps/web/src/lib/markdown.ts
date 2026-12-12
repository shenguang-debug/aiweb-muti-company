import { Marked } from "marked";
import { esc } from "./ui";

const md = new Marked({ async: false, gfm: true, breaks: true });

md.use({
  renderer: {
    html(raw: string) {
      return esc(raw);
    },
    link(href: string, _title: string | null | undefined, text: string) {
      const url = String(href ?? "").trim();
      if (!/^https?:\/\//i.test(url)) return text;
      return `<a href="${esc(url)}" rel="noreferrer">${text}</a>`;
    },
    image(_href: string, _title: string | null, text: string) {
      return text;
    },
  },
});

function parkFences(source: string): { text: string; fences: string[] } {
  const fences: string[] = [];
  const text = source.replace(/```[\s\S]*?```|`[^`\n]+`/g, (block) => {
    fences.push(block);
    return `\u0000FENCE${fences.length - 1}\u0000`;
  });
  return { text, fences };
}

function restoreFences(source: string, fences: string[]): string {
  return source.replace(/\u0000FENCE(\d+)\u0000/g, (_mark, index) => fences[Number(index)] ?? "");
}

function isPipeRow(line: string): boolean {
  const text = line.trim();
  return text.startsWith("|") && text.endsWith("|") && text.split("|").length >= 3;
}

function isSeparator(line: string): boolean {
  return /^\s*\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?\s*$/.test(line);
}

/** 缺了分隔行的竖线表，补上一行，否则整段会原样露出来。 */
function repairTables(source: string): string {
  const parked = parkFences(source);
  const lines = parked.text.split("\n");
  const out: string[] = [];
  let index = 0;
  while (index < lines.length) {
    if (!isPipeRow(lines[index]) || isSeparator(lines[index])) {
      out.push(lines[index]);
      index += 1;
      continue;
    }
    const block: string[] = [];
    while (index < lines.length && (isPipeRow(lines[index]) || isSeparator(lines[index]))) {
      block.push(lines[index]);
      index += 1;
    }
    if (block.length >= 2 && !block.some(isSeparator)) {
      const cols = Math.max(block[0].split("|").length - 2, 1);
      out.push(block[0], `|${Array(cols).fill("---").join("|")}|`, ...block.slice(1));
    } else {
      out.push(...block);
    }
  }
  return restoreFences(out.join("\n"), parked.fences);
}

function loosenEmphasis(source: string): string {
  const parked = parkFences(source);
  const loosened = parked.text.replace(/\*\*([^*\n]+)\*\*/g, "**\u200b$1\u200b**");
  return restoreFences(loosened, parked.fences);
}

export function renderMarkdown(source: string): string {
  const parsed = md.parse(loosenEmphasis(repairTables(source)));
  return typeof parsed === "string" ? parsed : esc(source);
}

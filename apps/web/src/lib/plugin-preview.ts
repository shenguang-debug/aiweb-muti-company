import { renderMarkdown } from "./markdown";
import { extOf } from "./sandbox";
import { esc } from "./ui";

const IMAGE = new Set(["png", "jpg", "jpeg", "webp", "gif", "svg"]);

export function isImageExt(ext: string): boolean {
  return IMAGE.has(ext);
}

function table(headers: string[], rows: string[][]): string {
  const head = `<tr>${headers.map((cell) => `<th>${esc(cell)}</th>`).join("")}</tr>`;
  const body = rows.map((row) => `<tr>${row.map((cell) => `<td>${esc(cell)}</td>`).join("")}</tr>`).join("");
  return `<table><thead>${head}</thead><tbody>${body}</tbody></table>`;
}

function swatch(label: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="120" viewBox="0 0 360 120"><rect width="360" height="120" rx="10" fill="#e7f1ec"/><text x="20" y="72" font-family="Segoe UI, sans-serif" font-size="28" fill="#1c6b52">${label}</text></svg>`;
  return `<img alt="${esc(label)}" src="data:image/svg+xml,${encodeURIComponent(svg)}" />`;
}

function csvTable(text: string): string {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (lines.length < 2 || !lines[0].includes(",")) return "";
  const cells = lines.map((line) => line.split(",").map((cell) => cell.trim()));
  return table(cells[0], cells.slice(1));
}

/** 管理台文件工作台里的预览样例。不是订单文件，也不带产品参数。 */
export function pluginSample(ext: string): { html: string; note: string } {
  const kind = ext.toLowerCase();
  if (kind === "md" || kind === "markdown") {
    const source = ["**结论：** 这是预览样例，用来看加粗和表格。", "", "| 项目 | 内容 |", "| --- | --- |", "| 格式 | Markdown |", "| 状态 | 只渲染这一段 |"].join("\n");
    return { html: `<div class="md">${renderMarkdown(source)}</div>`, note: "Markdown 预览样例" };
  }
  if (kind === "txt") {
    return { html: `<p>纯文本预览样例。没有表格，也不套版式。</p>`, note: "文本预览样例" };
  }
  if (IMAGE.has(kind)) {
    return { html: swatch(kind.toUpperCase()), note: "图片预览样例。沙箱副本如果没有位图，只登记说明。" };
  }
  if (kind === "pdf") {
    return { html: `<article class="wb-sheet"><b>PDF</b><p>这一页只做阅读和复制，不能改回源文件。</p></article>`, note: "PDF 预览样例" };
  }
  if (kind === "docx") {
    return { html: `<article class="wb-sheet"><b>文档标题</b><p>Word 副本在正文里改，再下载成 docx。源文件不改。</p></article>`, note: "Word 预览样例" };
  }
  if (kind === "xlsx") {
    return { html: table(["列", "预览"], [["A", "样例"], ["B", "未确认"]]), note: "Excel 预览样例。格子里的字不是报价。" };
  }
  if (kind === "pptx") {
    return { html: `<article class="wb-slide"><b>幻灯片</b><p>PPT 副本在正文里改，再下载成 pptx。</p></article>`, note: "PPT 预览样例" };
  }
  if (kind === "csv") {
    return { html: csvTable("列,预览\nA,样例\nB,未确认"), note: "CSV 预览样例" };
  }
  if (kind === "json") {
    return { html: `<pre>${esc('{\n  "preview": "样例"\n}')}</pre>`, note: "JSON 预览样例" };
  }
  if (kind === "dxf") {
    return {
      html: `<svg class="wb-drawing" viewBox="0 0 160 80" aria-label="DXF 预览样例"><line x1="12" y1="64" x2="148" y2="16" /></svg>`,
      note: "DXF 按图元阅读",
    };
  }
  if (kind === "dwg") {
    return { html: `<p>二进制 DWG 只识别文件头，这里不展开图元。</p>`, note: "DWG 只认文件头" };
  }
  if (kind === "step" || kind === "stp") {
    return { html: `<div class="wb-box" aria-label="STEP 预览样例"></div>`, note: "STEP 按点画出三维。拖动画布可以转。" };
  }
  return { html: `<p>「${esc(kind || "未知")}」还没有对应的阅读器。</p>`, note: "没有阅读器" };
}

function paragraphs(text: string): string {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => `<p>${esc(line)}</p>`)
    .join("");
}

function sheetTables(text: string): string {
  return text
    .split(/\r?\n\s*\r?\n/)
    .map((block) =>
      block
        .split(/\r?\n/)
        .filter((line) => line.trim())
        .map((line) => line.split("\t")),
    )
    .filter((rows) => rows.length)
    .map((rows) => table(rows[0], rows.slice(1)))
    .join("");
}

function slides(text: string): string {
  return text
    .split(/\r?\n\s*\r?\n/)
    .map((block) =>
      block
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean),
    )
    .filter((lines) => lines.length)
    .map((lines) => `<article class="wb-slide"><b>${esc(lines[0])}</b>${lines.slice(1).map((line) => `<p>${esc(line)}</p>`).join("")}</article>`)
    .join("");
}

/** 打开沙箱副本时，能排版的格式给出阅读视图。改动仍在下面的编辑框里。 */
export function renderFileView(name: string, text: string): string {
  const ext = extOf(name);
  if (ext === "md" || ext === "markdown") {
    return text.trim() ? `<div class="md">${renderMarkdown(text)}</div>` : "";
  }
  if (ext === "csv") return csvTable(text);
  if (ext === "json") {
    try {
      return `<pre>${esc(JSON.stringify(JSON.parse(text), null, 2))}</pre>`;
    } catch {
      return "";
    }
  }
  if (IMAGE.has(ext)) {
    const src = text.trim();
    if (/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,/i.test(src)) {
      return `<img alt="${esc(name)}" src="${esc(src)}" />`;
    }
    if (ext === "svg" && /^<svg[\s>]/i.test(src)) {
      return `<img alt="${esc(name)}" src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(src)}" />`;
    }
    return `<p>图片副本没有位图，只登记了说明。源文件不打开。</p>`;
  }
  if (ext === "pdf") {
    if (!text.trim()) return `<p>PDF 只提供阅读和复制。</p>`;
    return `<article class="wb-sheet wb-pdf"><b>PDF 文本（只读）</b><p class="small faint">只提供阅读和复制，不能改回源文件。</p>${paragraphs(text)}</article>`;
  }
  if (ext === "docx") {
    if (!text.trim()) return `<p>在下面的正文里改，再下载成原来的 Office 文件。</p>`;
    return `<article class="wb-sheet wb-docx"><b>Word 正文</b>${paragraphs(text)}<p class="small faint">在下面的正文里改，再下载成原来的 Office 文件。</p></article>`;
  }
  if (ext === "xlsx") {
    const html = sheetTables(text);
    if (!html) return `<p>在下面的正文里改，再下载成原来的 Office 文件。</p>`;
    return `<article class="wb-sheet wb-xlsx"><b>Excel 表格</b>${html}<p class="small faint">在下面的正文里改，再下载成原来的 Office 文件。</p></article>`;
  }
  if (ext === "pptx") {
    const html = slides(text);
    if (!html) return `<p>在下面的正文里改，再下载成原来的 Office 文件。</p>`;
    return `<div class="wb-sheets"><b>PowerPoint 幻灯片</b>${html}<p class="small faint">在下面的正文里改，再下载成原来的 Office 文件。</p></div>`;
  }
  return "";
}

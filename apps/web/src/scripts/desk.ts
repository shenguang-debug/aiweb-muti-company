import { bindCadRotate, paintCad, readCad } from "../lib/cad";
import { pluginSample, renderFileView } from "../lib/plugin-preview";
import { loadPrefs } from "../lib/prefs";
import { auth } from "../lib/store";
import { kernelApi } from "../lib/api";
import { esc, qs, qsa, toast } from "../lib/ui";
import {
  currentText,
  isImageFile,
  isOfficeFile,
  isPdfFile,
  isSpecialFile,
  isTextFile,
  loadProposals,
  sandboxBox,
  saveProposals,
  type Proposal,
} from "../lib/sandbox";

type Doc = { name: string; kind: string };
type OrderRow = { id: string; customer: string; product_name?: string; docs?: Doc[] };

const session = auth.get();
const dept = session?.role === "employee" ? session.deptId || "cs" : "cs";
let orders: OrderRow[] = [];
let proposals = loadProposals();
let selectedOrder = "";
let selectedKey = "";
let writing = false;

type DeskPane = "agent" | "files" | "plugins" | "customers" | "memory" | "query" | "duty";
const DUTY_IDS = new Set(["quality", "warehouse", "hr", "rd"]);

function dutyAllowed(): boolean {
  return DUTY_IDS.has(new URLSearchParams(location.search).get("id") || "");
}

function paneFromUrl(): DeskPane {
  const pane = new URLSearchParams(location.search).get("pane");
  if (pane === "duty" && dutyAllowed()) return "duty";
  if (pane === "agent" || pane === "files" || pane === "plugins" || pane === "memory" || pane === "query") return pane;
  if (pane === "customers" && session?.deptId === "cs") return pane;
  if (pane) return "agent";
  const home = loadPrefs().home;
  if (home === "files" || home === "plugins" || home === "memory" || home === "query") return home;
  return "agent";
}

function applyFileLayout() {
  const desk = qs<HTMLElement>(".file-desk");
  if (!desk) return;
  const layout = loadPrefs().layout;
  desk.classList.remove("layout-split", "layout-focus", "layout-review");
  desk.classList.add(`layout-${layout}`);
}

function showPane(name: DeskPane) {
  qsa<HTMLButtonElement>("[data-desk]").forEach((b) => b.classList.toggle("on", b.dataset.desk === name));
  qsa<HTMLElement>("[data-desk-panel]").forEach((p) => {
    p.hidden = p.dataset.deskPanel !== name;
  });
  const url = new URL(location.href);
  url.searchParams.set("pane", name);
  history.replaceState(null, "", url.pathname + url.search);
  if (name !== "query") document.dispatchEvent(new Event("desk-query-stop"));
  if (name === "files") {
    renderFiles();
    void refreshMirrors();
  }
  if (name === "plugins") {
    renderFeedback();
    void paintHostPlugins();
  }
  if (name === "customers") document.dispatchEvent(new Event("desk-customers"));
  if (name === "memory") document.dispatchEvent(new Event("desk-memory"));
  if (name === "query") document.dispatchEvent(new Event("desk-query"));
  if (name === "duty") document.dispatchEvent(new Event("desk-duty"));
}

function orderDocs(): Doc[] {
  return orders.find((o) => o.id === selectedOrder)?.docs ?? [];
}

function renderFiles() {
  const tree = qs<HTMLElement>("[data-file-tree]");
  const orderPick = qs<HTMLSelectElement>("[data-file-order]");
  if (orderPick && orderPick.options.length !== orders.length) {
    orderPick.innerHTML = orders.length
      ? orders.map((o) => `<option value="${esc(o.id)}">${esc(o.id)} · ${esc(o.customer)}</option>`).join("")
      : `<option value="">没有可见订单</option>`;
    if (selectedOrder) orderPick.value = selectedOrder;
  }
  if (!tree) return;
  const docs = orderDocs();
  const copies = proposals.filter((p) => p.folder === "user" && (!p.orderId || p.orderId === selectedOrder));
  const sourceHtml = docs
    .map((d) => {
      const key = `source:${d.name}`;
      return `<button type="button" class="file-row${selectedKey === key ? " on" : ""}" data-file-key="${esc(key)}"><b>${esc(d.name)}</b><span>源文件 · 只读</span></button>`;
    })
    .join("");
  const copyHtml = copies
    .map((p) => {
      const key = `proposal:${p.id}`;
      const label = p.sourceName ? `沙箱副本 · ${versionLabel(p, p.versions.length - 1)}` : `用户文件 · ${versionLabel(p, p.versions.length - 1)}`;
      return `<button type="button" class="file-row${selectedKey === key ? " on" : ""}" data-file-key="${esc(key)}"><b>${esc(p.name)}</b><span>${label}</span></button>`;
    })
    .join("");
  tree.innerHTML = `<section class="file-folder"><h4>用户文件夹 <span>沙箱副本，在这里改</span></h4>${copyHtml || `<div class="file-empty">还没有副本。点下面的源文件，会直接镜像进来。</div>`}</section><section class="file-folder"><h4>项目文件夹 <span>订单源文件，点一下即镜像</span></h4>${sourceHtml || `<div class="file-empty">这个订单没有源文件</div>`}</section>`;
}

function readable(name: string): boolean {
  return isTextFile(name) || isImageFile(name) || isOfficeFile(name) || isPdfFile(name) || isSpecialFile(name);
}

function paintFileView(name: string, text: string) {
  const view = qs<HTMLElement>("[data-file-view]");
  if (!view) return;
  const html = name ? renderFileView(name, text) : "";
  view.hidden = !html;
  view.innerHTML = html;
}

function openKey(key: string) {
  selectedKey = key;
  const editor = qs<HTMLTextAreaElement>("[data-file-editor]");
  const meta = qs<HTMLElement>("[data-file-meta]");
  const save = qs<HTMLButtonElement>("[data-file-save]");
  if (!editor || !meta || !save) return;
  const download = qs<HTMLButtonElement>("[data-file-download]");
  if (key.startsWith("source:")) {
    const name = key.slice(7);
    const sheet = sourceSheet(name);
    editor.value = sheet.text;
    const view = qs<HTMLElement>("[data-file-view]");
    if (view) {
      view.hidden = false;
      view.innerHTML = sheet.html;
    }
    editor.readOnly = true;
    save.disabled = true;
    if (download) download.disabled = true;
    meta.textContent = `${name} · 已打开 · 源文件只读`;
    showCad("", "");
  } else {
    const row = proposals.find((p) => `proposal:${p.id}` === key);
    const pdf = Boolean(row && isPdfFile(row.name));
    editor.value = row ? currentText(row) : "";
    paintFileView(row?.name || "", editor.value);
    editor.readOnly = pdf || !row;
    save.disabled = !row || pdf || writing;
    if (download) download.disabled = !row || !isOfficeFile(row.name);
    const cad = Boolean(row && isSpecialFile(row.name));
    meta.textContent = row
      ? `用户文件夹 · ${row.sourceName ? `源自 ${row.sourceName}` : "新建文件"} · ${pdf ? "PDF 只读" : cad ? "图纸阅读" : engineNote(row.versions.at(-1)?.engine)} · 源文件未改`
      : "没有选中副本";
    showCad(cad && row ? row.name : "", cad && row ? currentText(row) : "");
  }
  renderFiles();
  renderHistory(key.startsWith("proposal:") ? proposals.find((p) => `proposal:${p.id}` === key) : undefined);
}

function renderHistory(row: Proposal | undefined) {
  const host = qs<HTMLElement>("[data-file-history]");
  if (!host) return;
  if (!row) {
    host.innerHTML = "";
    return;
  }
  const items = row.versions.map((version, index) => ({ version, index })).reverse();
  host.innerHTML = `<h4>修改记录</h4>${items
    .map(({ version, index }) => {
      const when = new Date(version.at).toLocaleString("zh-CN", { hour12: false });
      const current = index === row.versions.length - 1;
      return `<div class="file-rev"><span>${esc(versionLabel(row, index))} · ${esc(when)} · ${esc(engineLabel(version.engine))}${current ? " · 当前" : ""}</span>${
        current ? "" : `<button class="btn sm" type="button" data-file-rollback="${index}">回滚到这一版</button>`
      }</div>`;
    })
    .join("")}`;
}

function showCad(name: string, text: string) {
  const canvas = qs<HTMLCanvasElement>("[data-cad-view]");
  const note = qs<HTMLElement>("[data-cad-note]");
  if (!canvas || !note) return;
  if (!name) {
    canvas.hidden = true;
    note.hidden = true;
    return;
  }
  const model = readCad(name, text);
  note.hidden = false;
  note.textContent = model.note;
  canvas.hidden = model.kind !== "2d" && model.kind !== "3d";
  if (!canvas.hidden) {
    const draw = () => paintCad(canvas, model);
    if (model.kind === "3d") bindCadRotate(canvas, draw);
    draw();
  }
}

const PLUGIN_COPY: Record<string, [string, string]> = {
  text: ["文本 / Markdown", "txt、md · 沙箱副本可改"],
  image: ["图片", "png、jpg、webp、svg · 不打开源文件"],
  pdf: ["PDF", "阅读和复制文本，不改 PDF"],
  office: ["Office", "docx、xlsx、pptx · 副本可读写"],
  data: ["CSV / JSON", "沙箱副本可改"],
  cad: ["CAD / 3D", "DXF 平面，STEP 三维。二进制 DWG 只认文件头"],
};

async function paintHostPlugins() {
  const list = qs<HTMLElement>("[data-plugin-host]");
  if (!list) return;
  try {
    const response = await fetch("/api/catalog", { credentials: "same-origin" });
    const body = (await response.json()) as { plugins?: Array<{ key: string; enabled: boolean }> };
    const plugins = body.plugins ?? [];
    if (!plugins.length) return;
    list.innerHTML = plugins
      .map((plugin) => {
        const copy = PLUGIN_COPY[plugin.key] ?? [plugin.key, "主机清单"];
        return `<div class="plugin-row" role="listitem"><b>${esc(copy[0])}</b><span>${esc(copy[1])}</span><i class="pill ${plugin.enabled ? "pill-green" : ""}">${plugin.enabled ? "主机已启用" : "主机关着"}</i></div>`;
      })
      .join("");
  } catch {
    /* 静态清单还在 */
  }
}

function versionLabel(row: Proposal, index: number): string {
  const version = row.versions[index];
  if (version?.label) return version.label;
  return `${row.name}.${String(index + 1).padStart(3, "0")}`;
}

function engineNote(engine: Proposal["versions"][number]["engine"]): string {
  if (engine === "docker") return "最近由容器写入";
  if (engine === "node") return "最近由本机脚本写入，容器未用";
  return "还没写入沙箱";
}

function engineLabel(engine: Proposal["versions"][number]["engine"]): string {
  if (engine === "docker") return "容器";
  if (engine === "node") return "本机";
  return "未写入";
}

async function mirrorCall(body: Record<string, unknown>): Promise<{ engine: "docker" | "node"; file: Proposal }> {
  const response = await fetch("/api/sandbox/mirror", {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...body, box: sandboxBox() }),
  });
  const json = (await response.json()) as { message?: string; engine?: "docker" | "node"; file?: Proposal };
  if (!response.ok || !json.file || !json.engine) throw new Error(json.message || "沙箱没有写入");
  return { engine: json.engine, file: json.file };
}

function remember(file: Proposal) {
  proposals = [...proposals.filter((row) => row.id !== file.id), file];
  saveProposals(proposals);
}

async function refreshMirrors() {
  try {
    const response = await fetch(`/api/sandbox/mirror?box=${encodeURIComponent(sandboxBox())}`, { credentials: "same-origin" });
    const json = (await response.json()) as { files?: Proposal[] };
    if (!response.ok || !json.files) return;
    const localOnly = proposals.filter((row) => !json.files?.some((item) => item.id === row.id));
    proposals = [...json.files, ...localOnly];
    saveProposals(proposals);
    if (paneFromUrl() === "files") {
      if (selectedKey) openKey(selectedKey);
      else renderFiles();
    }
  } catch {
    /* 本页已有的副本还在 */
  }
}

async function copySource() {
  if (writing) return;
  if (!selectedKey.startsWith("source:")) {
    toast("先选项目文件夹里的源文件", "warn");
    return;
  }
  const name = selectedKey.slice(7);
  if (!readable(name)) {
    toast("这个格式不能镜像进沙箱", "warn");
    return;
  }
  const existing = proposals.find((p) => p.folder === "user" && p.sourceName === name && p.orderId === selectedOrder);
  if (existing) {
    openKey(`proposal:${existing.id}`);
    toast("用户文件夹里已经有这份副本");
    return;
  }
  writing = true;
  try {
    const saved = await mirrorCall({
      op: "save",
      id: crypto.randomUUID(),
      folder: "user",
      name: name.replace(/(\.[^.]+)?$/, ".sandbox$1"),
      orderId: selectedOrder,
      sourceName: name,
      text: mirrorText(name),
    });
    await classifyMirror(saved.file);
    writing = false;
    remember(saved.file);
    openKey(`proposal:${saved.file.id}`);
    toast(saved.engine === "docker" ? "已镜像到用户文件夹，由容器写入。源文件没有改。" : "容器没有应答，已由本机脚本写入用户文件夹。源文件没有改。");
  } catch (error) {
    writing = false;
    toast((error as Error).message, "bad");
  }
}

function mirrorText(name: string): string {
  const kind = isPdfFile(name) ? "PDF 副本只提供阅读和复制，不能再写回去。" : isOfficeFile(name) ? "改这份正文，再下载成原来的 Office 文件。源文件不会改。" : "改这份副本不会改源文件。";
  return `源文件：${name}\n订单：${selectedOrder}\n\n这是用户文件夹里的沙箱副本。订单只登记了文件名，没有带来正文。${kind}\n`;
}

async function saveProposal() {
  const editor = qs<HTMLTextAreaElement>("[data-file-editor]");
  const row = proposals.find((p) => `proposal:${p.id}` === selectedKey);
  if (!row || !editor || writing) return;
  if (isPdfFile(row.name)) {
    toast("PDF 只提供阅读和复制", "warn");
    return;
  }
  if (editor.value === currentText(row)) {
    toast("和当前这一版一样，没有新记录", "warn");
    return;
  }
  writing = true;
  try {
    const saved = await mirrorCall({
      op: "save",
      id: row.id,
      folder: row.folder,
      name: row.name,
      orderId: row.orderId,
      sourceName: row.sourceName,
      text: editor.value,
    });
    await classifyMirror(saved.file);
    writing = false;
    remember(saved.file);
    openKey(selectedKey);
    const written = versionLabel(saved.file, saved.file.versions.length - 1);
    toast(saved.engine === "docker" ? `已在容器里写下 ${written}。源文件没有改。` : `容器没有应答，本机脚本写下 ${written}。源文件没有改。`);
  } catch (error) {
    writing = false;
    toast((error as Error).message, "bad");
  }
}

async function classifyMirror(file: Proposal) {
  try {
    const response = await fetch("/api/sandbox/mirror", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ op: "classify", box: sandboxBox(), id: file.id }),
    });
    const result = await response.json() as { classification?: Proposal["classification"]; suggestion?: Proposal["classificationSuggestion"] };
    if (!response.ok) return;
    file.classification = result.classification;
    file.classificationSuggestion = result.suggestion;
  } catch {
    /* 分类失败不影响副本保存，服务端仍按 internal 保护。 */
  }
}

async function newPersonal() {
  if (writing) return;
  const name = window.prompt("用户文件夹里的文件名。文本用 .md / .txt / .json / .csv，Office 用 .docx / .xlsx / .pptx", "笔记.md");
  if (!name) return;
  if (!(isTextFile(name) || isOfficeFile(name)) || name.includes("/") || name.includes("\\") || name.includes("..")) {
    toast("只接受 md、txt、json、csv、docx、xlsx、pptx，不能带路径", "warn");
    return;
  }
  writing = true;
  try {
    const saved = await mirrorCall({
      op: "save",
      id: crypto.randomUUID(),
      folder: "user",
      name: name.trim(),
      orderId: "",
      sourceName: "",
      text: "",
    });
    writing = false;
    remember(saved.file);
    openKey(`proposal:${saved.file.id}`);
    toast(saved.engine === "docker" ? "已在容器里建好用户文件。" : "容器没有应答，已由本机脚本建好用户文件。");
  } catch (error) {
    writing = false;
    toast((error as Error).message, "bad");
  }
}

async function rollbackTo(index: number) {
  const row = proposals.find((p) => `proposal:${p.id}` === selectedKey);
  if (!row || writing) return;
  writing = true;
  try {
    const saved = await mirrorCall({ op: "rollback", id: row.id, version: index });
    writing = false;
    remember(saved.file);
    openKey(selectedKey);
    const written = versionLabel(saved.file, saved.file.versions.length - 1);
    toast(`已按 ${versionLabel(row, index)} 写下 ${written}。源文件没有改。`);
  } catch (error) {
    writing = false;
    toast((error as Error).message, "bad");
  }
}

function sourceSheet(name: string): { text: string; html: string } {
  const doc = orderDocs().find((item) => item.name === name);
  const kind = doc?.kind || "登记文件";
  const ext = name.includes(".") ? name.slice(name.lastIndexOf(".") + 1).toLowerCase() : "";
  const sample = ext ? pluginSample(ext) : null;
  const extra = sample && sample.note !== "没有阅读器" ? sample.html : "";
  const text = [`文件：${name}`, `类型：${kind}`, `订单：${selectedOrder || "未选"}`, "", "订单只登记了文件名。这一页用来打开查看，不是源文件正文，也不是已确认的检验结论。"].join("\n");
  const html = `<article class="wb-sheet"><b>${esc(name)}</b><p>${esc(kind)} · ${esc(selectedOrder || "未选订单")}</p><p>订单只登记了文件名。这一页用来打开查看，不是源文件正文。</p>${extra}</article>`;
  return { text, html };
}

qs("[data-file-tree]")?.addEventListener("click", (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-file-key]");
  const key = button?.dataset.fileKey;
  if (!key) return;
  openKey(key);
});
qs("[data-file-order]")?.addEventListener("change", (event) => {
  selectedOrder = (event.target as HTMLSelectElement).value;
  selectedKey = "";
  renderFiles();
});
qs("[data-file-save]")?.addEventListener("click", () => void saveProposal());
qs("[data-file-download]")?.addEventListener("click", () => {
  const row = proposals.find((p) => `proposal:${p.id}` === selectedKey);
  if (!row || !isOfficeFile(row.name)) {
    toast("先选一份 Word、Excel 或 PowerPoint 副本", "warn");
    return;
  }
  const url = `/api/sandbox/office?box=${encodeURIComponent(sandboxBox())}&id=${encodeURIComponent(row.id)}`;
  const link = document.createElement("a");
  link.href = url;
  link.download = row.name;
  link.click();
});
qs("[data-file-new]")?.addEventListener("click", () => void newPersonal());
qs("[data-file-history]")?.addEventListener("click", (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-file-rollback]");
  if (!button?.dataset.fileRollback) return;
  void rollbackTo(Number(button.dataset.fileRollback));
});

qs<HTMLDetailsElement>("[data-plugin-details]")?.addEventListener("toggle", (event) => {
  if ((event.currentTarget as HTMLDetailsElement).open) renderFeedback();
});

async function renderFeedback() {
  const list = qs<HTMLElement>("[data-plugin-list]");
  if (!list) return;
  try {
    const state = await kernelApi<{ events?: Array<{ to?: string; from: string; topic: string; summary: string }> }>("/state");
    const mine = (state.events || []).filter((e) => e.topic === "plugin.feedback" && e.to === "it" && e.from === dept);
    list.innerHTML = mine.length
      ? mine
          .slice(0, 6)
          .map((e) => `<li>${esc(e.summary.replace(/^\[给 IT\]\s*/, ""))}</li>`)
          .join("")
      : "";
  } catch {
    list.innerHTML = `<li>暂时读不到已发给 IT 的记录。</li>`;
  }
}

qs("[data-plugin-form]")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target as HTMLFormElement;
  const data = new FormData(form);
  const format = String(data.get("format") || "").trim();
  const title = String(data.get("title") || "").trim();
  const detail = String(data.get("detail") || "").trim();
  if (!format || !title || !detail) {
    toast("格式、标题和说明都要写", "warn");
    return;
  }
  try {
    await kernelApi(`/agents/${encodeURIComponent(dept)}/handoff`, {
      method: "POST",
      body: JSON.stringify({
        to: "it",
        topic: "plugin.feedback",
        summary: `[给 IT] ${format} · ${title} · ${detail}`.slice(0, 400),
      }),
    });
    form.reset();
    toast("已发给 IT。插件不会因此自动安装。");
    renderFeedback();
  } catch (error) {
    toast((error as Error).message, "bad");
  }
});

void kernelApi<{ data: OrderRow[] }>("/orders")
  .then((body) => {
    orders = body.data || [];
    selectedOrder = orders[0]?.id || "";
    if (paneFromUrl() === "files") renderFiles();
  })
  .catch(() => {
    orders = [];
  });

qs(".desk-rail")?.addEventListener("click", (event) => {
  const link = (event.target as HTMLElement).closest<HTMLAnchorElement>("[data-desk]");
  if (!link?.dataset.desk) return;
  event.preventDefault();
  const name = link.dataset.desk;
  if (name === "agent" || name === "files" || name === "plugins" || name === "customers" || name === "memory" || name === "query" || (name === "duty" && dutyAllowed())) {
    showPane(name);
  }
});

if (session?.deptId !== "cs") {
  document.querySelector('[data-desk="customers"]')?.remove();
}
applyFileLayout();
showPane(paneFromUrl());
document.addEventListener("qp-settings", () => {
  applyFileLayout();
  if (!location.pathname.includes("/workspace/agent")) return;
  if (new URLSearchParams(location.search).has("pane")) return;
  showPane(paneFromUrl());
});

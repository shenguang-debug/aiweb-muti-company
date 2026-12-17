import { bindCadRotate, paintCad, readCad } from "../lib/cad";
import { pluginSample, renderFileView } from "../lib/plugin-preview";
import { loadPrefs } from "../lib/prefs";
import { auth } from "../lib/store";
import { kernelApi } from "../lib/api";
import { esc, qs, qsa, toast } from "../lib/ui";
import {
  currentText,
  isMirrorableFile,
  isOfficeFile,
  isPdfFile,
  isSpecialFile,
  isTextFile,
  loadProposals,
  randomId,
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
const DUTY_IDS = new Set(["warehouse", "hr"]);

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

function headIndex(row: Proposal): number {
  const total = row.versions.length;
  if (!total) return -1;
  const head = row.head;
  return typeof head === "number" && Number.isInteger(head) && head >= 0 && head < total ? head : total - 1;
}

function parentIndex(row: Proposal, index: number): number | null {
  const version = row.versions[index];
  if (!version) return null;
  if (version.parent === null) return null;
  if (typeof version.parent === "number" && Number.isInteger(version.parent)) return version.parent;
  return index > 0 ? index - 1 : null;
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
      const head = Math.max(headIndex(p), 0);
      const label = p.sourceName ? `沙箱副本 · ${versionLabel(p, head)}` : `用户文件 · ${versionLabel(p, head)}`;
      return `<button type="button" class="file-row${selectedKey === key ? " on" : ""}" data-file-key="${esc(key)}"><b>${esc(p.name)}</b><span>${label}</span></button>`;
    })
    .join("");
  tree.innerHTML = `<section class="file-folder"><h4>用户文件夹 <span>沙箱副本，在这里改</span></h4>${copyHtml || `<div class="file-empty">还没有副本。点下面的源文件，会直接镜像进来。</div>`}</section><section class="file-folder"><h4>项目文件夹 <span>订单源文件，点一下即镜像</span></h4>${sourceHtml || `<div class="file-empty">这个订单没有源文件</div>`}</section>`;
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
    meta.textContent = `${name} · 已打开 · 源文件只读`;
    showCad("", "");
    void fetchSourceText(name).then((real) => {
      if (!real || selectedKey !== key) return;
      editor.value = real;
      const html = renderFileView(name, real);
      if (view) {
        view.hidden = !html;
        if (html) view.innerHTML = html;
      }
      const cad = isSpecialFile(name);
      showCad(cad ? name : "", cad ? real : "");
    });
  } else {
    const row = proposals.find((p) => `proposal:${p.id}` === key);
    const pdf = Boolean(row && isPdfFile(row.name));
    editor.value = row ? currentText(row) : "";
    paintFileView(row?.name || "", editor.value);
    editor.readOnly = pdf || !row;
    save.disabled = !row || pdf || writing;
    const cad = Boolean(row && isSpecialFile(row.name));
    meta.textContent = row
      ? `用户文件夹 · ${row.sourceName ? `源自 ${row.sourceName}` : "新建文件"} · ${pdf ? "PDF 只读" : cad ? "图纸阅读" : engineNote(row.versions[Math.max(headIndex(row), 0)]?.engine)} · 源文件未改`
      : "没有选中副本";
    showCad(cad && row ? row.name : "", cad && row ? currentText(row) : "");
  }
  renderFiles();
  renderHistory(key.startsWith("proposal:") ? proposals.find((p) => `proposal:${p.id}` === key) : undefined);
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function fullTime(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

function lineDiff(prev: string, next: string): { added: number; removed: number } {
  const before = prev ? prev.split(/\r?\n/) : [];
  const after = next ? next.split(/\r?\n/) : [];
  const counts = new Map<string, number>();
  for (const line of before) counts.set(line, (counts.get(line) ?? 0) + 1);
  let matched = 0;
  for (const line of after) {
    const left = counts.get(line) ?? 0;
    if (left > 0) {
      counts.set(line, left - 1);
      matched += 1;
    }
  }
  return { added: Math.max(after.length - matched, 0), removed: Math.max(before.length - matched, 0) };
}

function previewText(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (!flat) return "（空）";
  return flat.length > 160 ? `${flat.slice(0, 160)}…` : flat;
}

const GRAPH_ROW = 24;
const GRAPH_LANE = 20;
const GRAPH_HIT = 18;

function historyLanes(row: Proposal): number[] {
  const total = row.versions.length;
  const lanes: number[] = [];
  const firstChild = new Map<number, number>();
  let next = 0;
  for (let index = 0; index < total; index++) {
    const parent = parentIndex(row, index);
    if (parent !== null && parent >= 0 && parent < index) {
      if (!firstChild.has(parent)) {
        firstChild.set(parent, index);
        lanes[index] = lanes[parent];
        continue;
      }
      lanes[index] = next++;
      continue;
    }
    lanes[index] = next++;
  }
  return lanes;
}

function historyActive(row: Proposal, head: number): Set<number> {
  const total = row.versions.length;
  const active = new Set<number>();
  let cursor: number | null = head;
  while (cursor !== null && cursor >= 0 && cursor < total && !active.has(cursor)) {
    active.add(cursor);
    cursor = parentIndex(row, cursor);
  }
  return active;
}

function historyTip(row: Proposal, index: number): string {
  const version = row.versions[index];
  const parent = parentIndex(row, index);
  const prevText = parent !== null && row.versions[parent] ? row.versions[parent].text : "";
  const diff = lineDiff(prevText, version.text);
  return `${fullTime(version.at)} +${diff.added} -${diff.removed} · 更改人：${version.author || "未记录"}`;
}

function historyGraph(row: Proposal, active: Set<number>, lanes: number[]): string {
  const total = row.versions.length;
  const head = headIndex(row);
  const laneCount = lanes.length ? Math.max(...lanes) + 1 : 1;
  const cx = (lane: number) => lane * GRAPH_LANE + GRAPH_LANE / 2;
  const cy = (index: number) => index * GRAPH_ROW + GRAPH_ROW / 2;
  const paths: string[] = [];
  const spans = new Map<number, { first: number; last: number }>();
  lanes.forEach((lane, index) => {
    const span = spans.get(lane);
    if (!span) spans.set(lane, { first: index, last: index });
    else span.last = index;
  });
  for (const [lane, span] of spans) {
    if (span.last > span.first) paths.push(`M ${cx(lane)} ${cy(span.first)} L ${cx(lane)} ${cy(span.last)}`);
  }
  lanes.forEach((lane, index) => {
    const parent = parentIndex(row, index);
    if (parent === null || parent < 0 || parent >= index || lanes[parent] === lane) return;
    const px = cx(lanes[parent]);
    const py = cy(parent);
    const tx = cx(lane);
    const bend = py + GRAPH_ROW;
    const end = cy(index);
    paths.push(`M ${px} ${py} C ${px} ${py + GRAPH_ROW * 0.5} ${tx} ${bend - GRAPH_ROW * 0.5} ${tx} ${bend}${end > bend ? ` L ${tx} ${end}` : ""}`);
  });
  const width = laneCount * GRAPH_LANE;
  const height = total * GRAPH_ROW;
  const dots = row.versions
    .map((version, index) => {
      const label = versionLabel(row, index);
      const current = index === head;
      const kept = !active.has(index);
      const parent = parentIndex(row, index);
      const fork = parent !== null && parent >= 0 && parent < index && lanes[parent] !== lanes[index];
      const branch = version.branch && version.branch !== "主线" ? version.branch : "";
      const tip = historyTip(row, index);
      const state = [current ? "当前" : "", kept ? "保留" : "", fork && branch ? branch : ""].filter(Boolean).join(" · ");
      const aria = `${label}${state ? ` · ${state}` : ""} · ${tip}`;
      return `<button class="file-node${current ? " is-current" : ""}${kept ? " is-kept" : ""}${fork ? " is-fork" : ""}" type="button" data-file-node="${index}" data-lane="${lanes[index]}" style="left:${cx(lanes[index]) - GRAPH_HIT / 2}px;top:${cy(index) - GRAPH_HIT / 2}px" title="${esc(tip)}" aria-label="${esc(aria)}" aria-haspopup="dialog"><span class="file-node-dot" aria-hidden="true"></span></button>`;
    })
    .join("");
  return `<div class="file-graph" data-lanes="${laneCount}"><div class="file-graph-canvas" style="width:${width}px;height:${height}px"><svg class="file-graph-lines" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true">${paths.map((d) => `<path d="${d}"></path>`).join("")}</svg>${dots}</div></div>`;
}

const historyModal = qs<HTMLElement>("[data-history-modal]");
let historyFocus: number | null = null;

function closeHistoryModal() {
  if (!historyModal || historyModal.hidden) return;
  historyModal.hidden = true;
  historyModal.classList.remove("is-on");
  historyModal.querySelector(".modal-card")?.classList.remove("is-on");
  historyModal.setAttribute("aria-hidden", "true");
  historyFocus = null;
  qs<HTMLButtonElement>("[data-file-history-open]")?.setAttribute("aria-expanded", "false");
}

function renderHistoryModal(focus: number | null = null) {
  if (!historyModal) return;
  const body = qs<HTMLElement>("[data-history-body]");
  const title = qs<HTMLElement>("[data-history-title]");
  const sub = qs<HTMLElement>("[data-history-sub]");
  const row = proposals.find((p) => `proposal:${p.id}` === selectedKey);
  if (!row || !body) {
    closeHistoryModal();
    return;
  }
  const total = row.versions.length;
  const head = headIndex(row);
  const active = historyActive(row, head);
  const lanes = historyLanes(row);
  if (title) title.textContent = `修改记录详情 · ${row.name}`;
  if (sub) {
    sub.textContent = `共 ${total} 版${head >= 0 ? ` · 当前 ${versionLabel(row, head)}` : ""} · 圆圈悬停可看修改时间与增删行数，点圆圈可定位到对应节点`;
  }
  body.innerHTML = `<div class="file-detail-list">${row.versions
    .map((version, index) => {
      const label = versionLabel(row, index);
      const current = index === head;
      const kept = !active.has(index);
      const parent = parentIndex(row, index);
      const fork = parent !== null && parent >= 0 && parent < index && lanes[parent] !== lanes[index];
      const branch = version.branch && version.branch !== "主线" ? version.branch : "";
      const author = version.author || "未记录";
      const prevText = parent !== null && row.versions[parent] ? row.versions[parent].text : "";
      const diff = lineDiff(prevText, version.text);
      const stats = `+${diff.added} -${diff.removed}`;
      const when = fullTime(version.at);
      const tags = [
        current ? `<span class="file-node-tag">当前</span>` : "",
        branch ? `<span class="file-node-tag file-node-tag-branch">${esc(branch)}</span>` : "",
        kept ? `<span class="file-node-tag file-node-tag-kept">保留</span>` : "",
      ].join("");
      const origin = parent === null ? "首个节点" : `父节点 ${versionLabel(row, parent)}${fork ? " · 从这一版开新分支" : ""}`;
      return `<article class="file-detail${current ? " is-current" : ""}${kept ? " is-kept" : ""}${focus === index ? " is-focus" : ""}" data-detail-node="${index}"><header class="file-detail-head"><b class="file-detail-label">${esc(label)}</b><span class="file-node-tags">${tags}</span>${
        current ? `<span class="small faint">当前版本</span>` : `<button class="btn sm" type="button" data-file-rollback="${index}">回滚到这一版</button>`
      }</header><div class="file-detail-grid"><div class="file-node-detail"><span>修改时间</span><b>${esc(when)}</b></div><div class="file-node-detail"><span>更改人</span><b>${esc(author)}</b></div><div class="file-node-detail"><span>节点来源</span><b>${esc(origin)}${branch ? ` · ${esc(branch)}` : ""}</b></div><div class="file-node-detail"><span>引擎</span><b>${esc(engineLabel(version.engine))}</b></div><div class="file-node-detail"><span>变更行数</span><b>${esc(stats)}</b></div><div class="file-node-detail file-node-preview"><span>正文摘要</span><b>${esc(previewText(version.text))}</b></div></div></article>`;
    })
    .join("")}</div>`;
  if (focus !== null) body.querySelector<HTMLElement>(`[data-detail-node="${focus}"]`)?.scrollIntoView({ block: "nearest" });
}

function openHistoryModal(focus: number | null = null) {
  if (!historyModal) return;
  const row = proposals.find((p) => `proposal:${p.id}` === selectedKey);
  if (!row) return;
  historyFocus = focus;
  historyModal.hidden = false;
  historyModal.classList.add("is-on");
  historyModal.querySelector(".modal-card")?.classList.add("is-on");
  historyModal.setAttribute("aria-hidden", "false");
  qs<HTMLButtonElement>("[data-file-history-open]")?.setAttribute("aria-expanded", "true");
  renderHistoryModal(focus);
  historyModal.querySelector<HTMLElement>(".modal-card")?.focus();
}

function renderHistory(row: Proposal | undefined) {
  const host = qs<HTMLElement>("[data-file-history]");
  if (!host) return;
  if (!row) {
    host.innerHTML = "";
    closeHistoryModal();
    return;
  }
  const total = row.versions.length;
  const head = headIndex(row);
  const active = historyActive(row, head);
  const lanes = historyLanes(row);
  host.innerHTML = `<div class="file-history-head"><h4>修改记录 <span>共 ${total} 版${head >= 0 ? ` · 当前 ${esc(versionLabel(row, head))}` : ""}</span></h4><button class="btn sm file-history-open" type="button" data-file-history-open aria-haspopup="dialog" aria-expanded="false">展开</button></div>${historyGraph(row, active, lanes)}`;
  if (historyModal && !historyModal.hidden) renderHistoryModal(historyFocus);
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

async function fetchSourceText(name: string): Promise<string | null> {
  try {
    const response = await fetch(`/api/sandbox/source?name=${encodeURIComponent(name)}`, { credentials: "same-origin" });
    if (!response.ok) return null;
    const json = (await response.json()) as { text?: string };
    return typeof json.text === "string" && json.text.trim() ? json.text : null;
  } catch {
    return null;
  }
}

async function copySource() {
  if (writing) return;
  if (!selectedKey.startsWith("source:")) {
    toast("先选项目文件夹里的源文件", "warn");
    return;
  }
  const name = selectedKey.slice(7);
  if (!isMirrorableFile(name)) {
    toast("这个格式只读预览，不能镜像进沙箱", "warn");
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
    const sourceText = (await fetchSourceText(name)) ?? sourceSheet(name).text;
    const saved = await mirrorCall({
      op: "save",
      id: randomId(),
      folder: "user",
      name: name.replace(/(\.[^.]+)?$/, ".sandbox$1"),
      orderId: selectedOrder,
      sourceName: name,
      text: sourceText,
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
    const written = versionLabel(saved.file, Math.max(headIndex(saved.file), 0));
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
  const name = window.prompt("用户文件夹里的文件名。文本用 .md / .txt / .json / .csv / .svg / .dxf / .step，Office 用 .docx / .xlsx / .pptx", "笔记.md");
  if (!name) return;
  if (!(isTextFile(name) || isOfficeFile(name)) || name.includes("/") || name.includes("\\") || name.includes("..")) {
    toast("只接受 md、txt、json、csv、svg、dxf、step、docx、xlsx、pptx，不能带路径", "warn");
    return;
  }
  writing = true;
  try {
    const saved = await mirrorCall({
      op: "save",
      id: randomId(),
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
  if (index === headIndex(row)) return;
  const label = versionLabel(row, index);
  const keptCount = Math.max(row.versions.length - 1 - index, 0);
  if (!window.confirm(`回滚到 ${label}？\n\n后面的 ${keptCount} 个版本会保留，不会删除，也不会新增回滚记录；下次保存会从这一版开新分支。源文件不会改。`)) return;
  writing = true;
  try {
    const saved = await mirrorCall({ op: "rollback", id: row.id, version: index });
    writing = false;
    remember(saved.file);
    openKey(selectedKey);
    closeHistoryModal();
    const keptLabel = versionLabel(saved.file, Math.max(headIndex(saved.file), 0));
    const remaining = Math.max(saved.file.versions.length - 1 - index, 0);
    toast(`已回滚到 ${keptLabel}，后面的 ${remaining} 个版本仍保留；下次保存会从这一版开新分支。源文件没有改。`);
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
  if (key.startsWith("source:")) {
    const name = key.slice(7);
    if (isMirrorableFile(name)) void copySource();
  }
});
qs("[data-file-order]")?.addEventListener("change", (event) => {
  selectedOrder = (event.target as HTMLSelectElement).value;
  selectedKey = "";
  renderFiles();
});
qs("[data-file-save]")?.addEventListener("click", () => void saveProposal());
qs("[data-file-new]")?.addEventListener("click", () => void newPersonal());
document.addEventListener("desk:mirrors-refresh", () => {
  void refreshMirrors();
});
qs("[data-file-history]")?.addEventListener("click", (event) => {
  const target = event.target as HTMLElement;
  if (target.closest("[data-file-history-open]")) {
    openHistoryModal(null);
    return;
  }
  const node = target.closest<HTMLButtonElement>("[data-file-node]");
  if (node?.dataset.fileNode) openHistoryModal(Number(node.dataset.fileNode));
});
historyModal?.addEventListener("click", (event) => {
  const target = event.target as HTMLElement;
  if (target.closest("[data-history-close]")) {
    closeHistoryModal();
    return;
  }
  const button = target.closest<HTMLButtonElement>("[data-file-rollback]");
  if (button?.dataset.fileRollback) void rollbackTo(Number(button.dataset.fileRollback));
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && historyModal && !historyModal.hidden) closeHistoryModal();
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

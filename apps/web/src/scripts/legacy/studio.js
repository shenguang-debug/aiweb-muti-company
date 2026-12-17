/* Agent Studio 工作台前端：无框架、无构建，直接吃 /api/v1/studio 的文档。 */
import { AFFAIR_KINDS, AFFAIR_NOTE, affairKind, affairLine, affairStatus } from "../affairs-kinds.js";
import { loadPrefs, savePrefs } from "../../lib/prefs";
import { renderMarkdown } from "../../lib/markdown";
import { pluginSample } from "../../lib/plugin-preview";

const state = {
  doc: null,
  tab: "overview",
  sel: { agents: null, workflows: null, sql: null },
  newAgent: null,
  schema: [],
  audit: [],
  editCol: null,
  addColFor: null,
  addTable: false,
  newTable: null,
  consoleSql: null,
  consoleResult: null,
  lastRun: null,
  kbList: [],
  kbSel: null,
  kbDocs: [],
  kbStats: {},
  kbHits: null,
  optimize: null,
  providerModels: null,
  chat: { open: false, messages: [], loading: false, draft: "", error: "" },
  kbIngest: null,
  monitor: null,
  pluginTab: "skills",
  skillEdit: null,
  localSkills: null,
  monNav: { dept: null, subject: null, open: null },
  memory: null,
  memoryAgent: null,
  memoryReview: null,
  memoryDept: "cs",
  parts: [],
  faults: [],
  dataLoaded: false,
  fileNodes: null,
  fileNodeSel: "",
  fileNodeModal: null,
  staffEdit: null,
  hire: null,
  mail: { directory: null, room: "group:company", notes: [], title: "", error: "", loading: false },
  affairs: [],
  wbFile: 0,
  desk: null,
  deskPane: "account",
  deskChat: null,
  deskMonSearch: "",
  dirty: false,
};

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const KIND_LABEL = { task: "任务", approval: "审批", auto: "自动", handoff: "交接", sql: "SQL 写入" };
const SKILL_LABEL = { prompt: "提示词", tool: "工具", sql: "SQL", http: "HTTP", other: "其他" };
const STATUS_LABEL = { ok: "完成", paused: "等待审批", failed: "失败" };
const STATUS_CLASS = { ok: "green", paused: "amber", failed: "red" };

const esc = (value) =>
  String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const GITHUB_SKILLS = [
  { name: "docx", desc: "Word 文档：读、改、批注、保留格式", url: "https://github.com/anthropics/skills/tree/main/skills/docx" },
  { name: "ppt", desc: "PPT：建页、套模板、图表与自动排版", url: "https://github.com/anthropics/skills/tree/main/skills/pptx" },
  { name: "excel", desc: "Excel：公式、格式、数据分析与图表", url: "https://github.com/anthropics/skills/tree/main/skills/xlsx" },
  { name: "sql", desc: "只读 SQL：查询、EXPLAIN、索引与迁移", url: "https://github.com/23blocks-OS/agentic-sql" },
];

const nid = (prefix) =>
  prefix + Math.random().toString(36).slice(2, 7) + Date.now().toString(36).slice(-3);

const fmtTime = (ms) =>
  ms ? new Date(ms).toLocaleString("zh-CN", { hour12: false }) : "—";

function toast(message, isError = false) {
  const el = $("#toast");
  el.textContent = message;
  el.className = "toast show" + (isError ? " err" : "");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => (el.className = "toast"), 2600);
}

function fail(error) {
  toast(error.message, true);
}

function scopeOptions(selected) {
  return [
    ["agent", "部门共用"],
    ["global", "全局"],
    ["owner", "指定个人"],
  ]
    .map(([value, label]) => `<option value="${value}"${selected === value ? " selected" : ""}>${label}</option>`)
    .join("");
}

function sideList(title, action, label, items) {
  return `
      <h3>${title}</h3>
      <button class="primary add" data-act="${action}">${label}</button>
      <div class="list">${items
        .map(
          (item) => `
        <button class="item ${item.active ? "active" : ""}"
                data-select="${item.kind}" data-id="${esc(item.id)}">
          <b>${item.title}</b>
          <span>${item.sub}</span>
        </button>`
        )
        .join("")}</div>`;
}

function markDirty() {
  state.dirty = true;
}

function guardDirty() {
  if (!state.dirty) return true;
  return confirm("当前有未保存的修改，切换会丢失。继续吗？");
}

async function api(path, method = "GET", body) {
  const res = await fetch("/api/v1" + path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = { error: "bad_json", message: "服务端返回的不是 JSON" };
  }
  if (!res.ok) throw new Error(data.message || data.error || "请求失败 " + res.status);
  return data;
}

/* ------------------------------------------------------------------ 启动 */

async function boot() {
  try {
    const data = await api("/studio");
    state.doc = data.doc;
    state.sel.agents = state.doc.agents[0]?.id || null;
    state.sel.workflows = state.doc.workflows[0]?.id || null;
    state.sel.sql = state.doc.sqlProjects[0]?.id || null;
    await loadKnowledge().catch(() => {});
    if (new URLSearchParams(location.search).get("tab") === "knowledge") state.tab = "knowledge";
    paintStudioMe();
    stampDates(document);
    new MutationObserver(() => stampDates()).observe(document.body, { childList: true, subtree: true });
    render();
    if (state.sel.sql) await refreshSql(state.sel.sql);
    render();
  } catch (e) {
    console.error(e);
    $("#panel").innerHTML = `<div class="callout warn">读取工作台失败：${esc(
      e.message
    )}<pre style="white-space:pre-wrap;font-size:11px">${esc(e.stack || "")}</pre></div>`;
  }
}

/* ------------------------------------------------------------ 通用渲染 */

function currentAgent() {
  return state.doc.agents.find((a) => a.id === state.sel.agents) || null;
}
function currentWorkflow() {
  return state.doc.workflows.find((w) => w.id === state.sel.workflows) || null;
}
function currentSql() {
  return state.doc.sqlProjects.find((p) => p.id === state.sel.sql) || null;
}
function uniqueAgentName(base) {
  const names = new Set((state.doc.agents || []).map((a) => a.name));
  if (!names.has(base)) return base;
  let i = 2;
  while (names.has(`${base} ${i}`)) i += 1;
  return `${base} ${i}`;
}

function agentsOptions(selected) {
  return (
    `<option value="">未分配</option>` +
    state.doc.agents
      .map(
        (a) =>
          `<option value="${esc(a.id)}" ${a.id === selected ? "selected" : ""}>${esc(
            a.name
          )}</option>`
      )
      .join("")
  );
}
function sqlOptions(selected) {
  return (
    `<option value="">选择 SQL 项目</option>` +
    state.doc.sqlProjects
      .map(
        (p) =>
          `<option value="${esc(p.id)}" ${p.id === selected ? "selected" : ""}>${esc(
            p.name
          )}</option>`
      )
      .join("")
  );
}

function render() {
  $$("#tabs .tab").forEach((t) =>
    t.classList.toggle("active", t.dataset.tab === state.tab)
  );
  const layout = $(".layout");
  layout.classList.toggle(
    "solo",
    state.tab === "overview" || state.tab === "runs" || state.tab === "monitor" || state.tab === "data" || state.tab === "files" || state.tab === "matrix" || state.tab === "accounts" || state.tab === "staff" || state.tab === "mail" || state.tab === "affairs"
  );
  renderSidebar();
  switch (state.tab) {
    case "agents":
      renderAgentPanel();
      break;
    case "workflows":
      renderWorkflowPanel();
      break;
    case "sql":
      renderSqlPanel();
      break;
    case "data":
      renderDataPanel();
      break;
    case "files":
      renderFileNodesPanel();
      break;
    case "matrix":
      renderMatrixPanel();
      break;
    case "accounts":
      renderAccountsPanel();
      break;
    case "staff":
      renderStaffPanel();
      break;
    case "affairs":
      renderAffairsPanel();
      break;
    case "mail":
      renderMailPanel();
      break;
    case "knowledge":
      renderKnowledgePanel();
      break;
    case "runs":
      renderRunsPanel();
      break;
    case "monitor":
      renderMonitorPanel();
      break;
    case "memory":
      renderMemoryPanel();
      break;
    default:
      renderOverview();
  }
  renderModal();
  stampDates();
}

function renderSidebar() {
  const sb = $("#sidebar");
  if (state.tab === "agents") {
    sb.innerHTML = sideList("部门 Agent", "add-agent", "+ 新建 Agent", state.doc.agents.map((a) => ({
      kind: "agents",
      id: a.id,
      active: a.id === state.sel.agents,
      title: `<span class="dot ${a.enabled ? "" : "off"}"></span>${esc(a.name)}`,
      sub: `${esc(a.role || "未写职能")} · ${a.rules.length} 规则 · ${a.skills.length} 技能`,
    })));
  } else if (state.tab === "workflows") {
    sb.innerHTML = sideList("工作流", "add-workflow", "+ 新建工作流", state.doc.workflows.map((w) => ({
      kind: "workflows",
      id: w.id,
      active: w.id === state.sel.workflows,
      title: `<span class="dot ${w.enabled ? "" : "off"}"></span>${esc(w.name)}`,
      sub: `${w.steps.length} 步 · ${esc(w.trigger || "无触发条件")}`,
    })));
  } else if (state.tab === "knowledge") {
    sb.innerHTML = sideList("向量知识库", "add-kb", "+ 新建知识库", state.kbList.map((item) => ({
      kind: "knowledge",
      id: item.kb.id,
      active: item.kb.id === state.kbSel,
      title: esc(item.kb.name),
      sub: `${item.stats?.docs || 0} 文档 · ${item.stats?.chunks || 0} 切片 · ${item.kb.dim} 维`,
    })));
  } else if (state.tab === "sql") {
    sb.innerHTML = sideList("SQL 项目", "add-sql", "+ 新建 SQL 项目", state.doc.sqlProjects.map((p) => ({
      kind: "sql",
      id: p.id,
      active: p.id === state.sel.sql,
      title: esc(p.name),
      sub: `${esc(p.dialect || "sqlite")} · ${esc(p.purpose || "未写用途")}`,
    })));
  } else {
    sb.innerHTML = "";
  }
}

/* ---------------------------------------------------------------- 总览 */

function renderOverview() {
  const doc = state.doc;
  const rules = doc.agents.reduce((n, a) => n + a.rules.length, 0);
  const skills = doc.agents.reduce((n, a) => n + a.skills.length, 0);
  const steps = doc.workflows.reduce((n, w) => n + w.steps.length, 0);
  const lastRuns = doc.runs.slice(0, 5);

  $("#panel").innerHTML = `
    <div class="block" data-cockpit-host><div class="empty">正在读取经营驾驶舱…</div></div>

    <div class="panel-head">
      <div>
        <h1>Agent 构建工作台</h1>
        <div class="sub">配置 Agent 的职能、规则与技能；把工作拆成步骤编成工作流；让 Agent 把结果写进 SQL 项目。</div>
      </div>
      <div class="actions">
        <button class="primary" data-act="run-selfcheck">运行自检工作流</button>
      </div>
    </div>

    <div class="stats">
      <div class="stat"><b>${doc.agents.length}</b><span>Agent（职能）</span></div>
      <div class="stat"><b>${rules}</b><span>规则 rule</span></div>
      <div class="stat"><b>${skills}</b><span>技能 skill</span></div>
      <div class="stat"><b>${doc.workflows.length} / ${steps}</b><span>工作流 / 步骤</span></div>
      <div class="stat"><b>${doc.sqlProjects.length}</b><span>SQL 项目</span></div>
      <div class="stat"><b>${doc.runs.length}</b><span>运行记录</span></div>
      <div class="stat"><b>${doc.runs.reduce((n, r) => n + (r.writes || 0), 0)}</b><span>累计 SQL 写入行</span></div>
      <div class="stat"><b>${doc.agents.filter((a) => a.enabled).length}</b><span>启用中的 Agent</span></div>
    </div>

    <div class="block">
      <header><h3>四个概念，一条链路</h3><span class="hint">从「谁来做」到「做完写哪」</span></header>
      <div class="steps-guide">
        <div class="guide"><span class="n">1</span><b>Agent 配置</b><span>给每个部门写职能、模型、系统提示词，再逐条写规则（不编价格、毛利低于 18% 驳回…）。</span></div>
        <div class="guide"><span class="n">2</span><b>技能</b><span>挂在 Agent 上的能力：提示词、工具、SQL、HTTP。技能写「怎么调、读什么数据」。</span></div>
        <div class="guide"><span class="n">3</span><b>工作流</b><span>把工作拆成有序步骤：每步写清工作内容、输入输出、负责 Agent、SLA、是否要审批。</span></div>
        <div class="guide"><span class="n">4</span><b>SQL 项目</b><span>定义表与字段；「SQL 写入」类型的步骤由 Agent 真正写入 SQLite，工作台可查结构与审计。</span></div>
      </div>
    </div>

    <div class="block">
      <header><h3>最近运行</h3><span class="hint">审批步骤会暂停，SQL 步骤会写库</span></header>
      ${
        lastRuns.length
          ? lastRuns
              .map(
                (r) => `
        <div class="run-card">
          <header>
            <span class="tag ${STATUS_CLASS[r.status]}">${STATUS_LABEL[r.status] || r.status}</span>
            <b>${esc(r.workflowName)}</b>
            <time>${fmtTime(r.at)}</time>
            <span class="grow"></span>
            <span class="tag">${r.steps.length} 步 · 写入 ${r.writes} 行</span>
          </header>
          <div class="run-steps">${r.steps
            .map(
              (s) => `<div class="step-line"><span class="st tag ${
                s.status === "ok" ? "green" : s.status === "waiting" ? "amber" : "red"
              }">${esc(s.status)}</span><span>${esc(s.name)}</span><span class="grow"></span><span class="muted">${esc(
                s.detail
              ).slice(0, 80)}</span></div>`
            )
            .join("")}</div>
        </div>`
              )
              .join("")
          : `<div class="empty">还没有运行记录。点右上角「运行自检工作流」。</div>`
      }
    </div>
  `;
  document.dispatchEvent(new CustomEvent("studio:cockpit"));
}

/* ---------------------------------------------------------------- Agent */

async function loadLocalSkills() {
  const data = await api("/studio/skills/local");
  state.localSkills = data.data || [];
  render();
}

function renderAgentPanel() {
  const a = currentAgent();
  if (!a) {
    $("#panel").innerHTML = `<div class="empty">左侧新建一个 Agent。</div>`;
    return;
  }
  const wb = a.workbench || workbenchFallback(a.id);
  const wbExts = wb.previewTypes || [];
  const wbFiles = wbExts.map((x, i) => `预览-${i + 1}.${x}`);
  const wbIndex = Math.min(state.wbFile || 0, Math.max(wbFiles.length - 1, 0));
  const wbExt = wbExts[wbIndex] || "txt";
  const wbShown = pluginSample(wbExt);
  $("#panel").innerHTML = `
    <div class="panel-head">
      <div>
        <h1>${esc(a.name)}</h1>
        <div class="sub">${esc(a.role || "未写职能")} · ${esc(a.model)} · 温度 ${a.temperature}</div>
      </div>
      <div class="actions">
        <button class="ghost danger" data-act="del-agent">删除</button>
        <button class="primary" data-act="save-agent">保存 Agent</button>
      </div>
    </div>

    <div class="block">
      <header><h3>模型信息</h3><span class="hint">名称、职能、默认模型与温度</span>
        <span class="grow"></span>
        <label class="row"><input id="a-enabled" type="checkbox" ${a.enabled ? "checked" : ""} /> 启用</label>
      </header>
    <div class="grid2">
      <label class="field"><span>名称</span><input id="a-name" type="text" value="${esc(a.name)}" /></label>
      <label class="field"><span>职能 / 角色（分配职能）</span><input id="a-role" type="text" value="${esc(
        a.role
      )}" /></label>
      <label class="field"><span>模型</span><input id="a-model" type="text" value="${esc(
        a.model
      )}" /></label>
      <label class="field"><span>温度（0–2）</span><input id="a-temp" type="number" step="0.1" min="0" max="2" value="${
        a.temperature
      }" /></label>
    </div>

          <label class="field" style="display:block;margin-top:14px"><span>系统提示词</span>
        <textarea id="a-prompt" rows="7">${esc(a.systemPrompt)}</textarea>
      </label>
    </div>

    <div class="block">
      <header>
        <h3>文件工作台</h3>
        <span class="hint">${esc(wb.template)} · ${esc(wb.layout)} · ${esc(wb.filePlugin)} 文件插件</span>
        <span class="grow"></span>
        <button class="small ghost" data-act="workbench-redesign">重新生成</button>
      </header>
      <div class="wb-chips">
        ${(wb.modules || []).map((m) => `<span class="tag">${esc((WORKBENCH_MODULES.find((x) => x[0] === m) || [m, m])[1])}</span>`).join("")}
        <span class="tag blue">${(wb.previewTypes || []).length} 种文件预览</span>
      </div>
      <div class="wb-shell ${esc(wb.layout)}">
        ${
          (wb.modules || []).includes("files")
            ? `<aside class="wb-files"><b>文件</b>${wbFiles.map((f, i) => `<button type="button" class="${i === wbIndex ? "on" : ""}" data-act="wb-file" data-i="${i}">${esc(f)}</button>`).join("")}</aside>`
            : ""
        }
        <main class="wb-editor">
          <div class="wb-file-title">${esc(wbFiles[wbIndex] || "工作台")}</div>
          <div class="wb-preview">
            <span class="tag green">预览插件 · ${esc(wb.filePlugin)} · ${esc(wbExt)}</span>
            ${wbShown.html}
            <p>${esc(wbShown.note)}</p>
          </div>
        </main>
        ${
          (wb.modules || []).includes("chat")
            ? `<aside class="wb-chat"><b>Agent</b><div>这个文件按公司模板检查了吗？</div><div class="me">已检查：字段齐全，可以接手。</div></aside>`
            : ""
        }
      </div>
      <div class="wb-foot">
        <span>文件预览：${(wb.previewTypes || []).map((x) => `<span class="chip">${esc(x)}</span>`).join("") || "未配置"}</span>
        <span class="muted small">要新格式？新建 Agent 时在向导里勾选或填写扩展名。</span>
      </div>
    </div>

    <div class="block">
      <header>
        <h3>供应商接入</h3>
        <span class="hint">本地 Ollama 或 OpenAI 兼容 API；密钥留空时读 STUDIO_API_KEY / DEEPSEEK_API_KEY / OPENAI_API_KEY</span>
        <span class="grow"></span>
        <span id="prov-result" class="hint"></span>
        <button class="small" data-act="detect-models">自动识别</button>
        <button class="small" data-act="test-provider">测试连接</button>
      </header>
      <div class="grid2">
        <label class="field"><span>接入方式</span>
          <select id="p-vendor">
            <option value="ollama" ${a.provider.vendor === "ollama" ? "selected" : ""}>本地 Ollama（127.0.0.1）</option>
            <option value="deepseek" ${a.provider.vendor === "deepseek" ? "selected" : ""}>DeepSeek API</option>
            <option value="openai" ${a.provider.vendor === "openai" ? "selected" : ""}>OpenAI 兼容 API</option>
            <option value="custom" ${a.provider.vendor === "custom" ? "selected" : ""}>自定义（OpenAI 兼容）</option>
          </select>
        </label>
        <label class="field"><span>Base URL</span><input id="p-base" type="text" value="${esc(a.provider.baseUrl)}" placeholder="http://127.0.0.1:11434 或 https://api.deepseek.com/v1" /></label>
        <label class="field"><span>模型名</span>
          <input id="p-model" type="text" value="${esc(a.provider.model)}" list="model-suggest" placeholder="gemma4:kb / deepseek-chat / gpt-4o-mini" />
          <datalist id="model-suggest">
            <option value="gemma4:kb"></option>
            <option value="qwen2.5:7b"></option>
            <option value="deepseek-chat"></option>
            <option value="gpt-4o-mini"></option>
          </datalist>
        </label>
        <label class="field"><span>API Key（本地模型可留空）</span><input id="p-key" type="password" value="${esc(a.provider.apiKey)}" autocomplete="off" placeholder="sk-…（留空读环境变量）" /></label>
        <label class="field"><span>温度</span><input id="p-temp" type="number" step="0.1" min="0" max="2" value="${a.provider.temperature}" /></label>
        <label class="field"><span>max tokens</span><input id="p-max" type="number" min="64" max="8192" value="${a.provider.maxTokens}" /></label>
        <label class="field"><span>超时（毫秒）</span><input id="p-timeout" type="number" min="2000" max="120000" value="${a.provider.timeoutMs}" /></label>
      </div>
      <div class="hint" style="margin-top:8px">
        填好地址和密钥后点「自动识别」，读取这个接口返回的模型。点一个名称就填进模型名。向量模型仍在「知识库 → 向量模型」里单独配置。
      </div>
      <div id="prov-models" class="prov-models">${modelChoices(a)}</div>
    </div>

    <div class="block">
      <header><h3>插件</h3><span class="hint">技能 / 工具 / 记忆。助手只起草，不代替人确认</span>
        <span class="grow"></span>
        <span class="hint">${state.pluginTab === "tools" ? a.tools.length + " 个工具" : state.pluginTab === "rules" ? "记忆和用户画像" : a.skills.length + " 个技能"}</span>
      </header>
      <div class="plugin-tabs">
        <button class="ptab ${state.pluginTab === "skills" ? "on" : ""}" data-act="plugin-tab" data-tab="skills">技能（skill）<b>${a.skills.length}</b></button>
        <button class="ptab ${state.pluginTab === "tools" ? "on" : ""}" data-act="plugin-tab" data-tab="tools">工具（tool）<b>${a.tools.length}</b></button>
        <button class="ptab ${state.pluginTab === "rules" ? "on" : ""}" data-act="plugin-tab" data-tab="rules">记忆<b>${(a.rules || []).some((r) => String(r.content || "").trim()) ? 1 : 0}</b></button>
      </div>
      ${
        state.pluginTab === "tools"
          ? `<div class="plugin-pane"><div class="row wrap" style="margin-bottom:8px;gap:8px">
        <input id="tool-input" type="text" style="max-width:220px" placeholder="测试输入（订单号/关键词）" />
        <button class="small" data-act="test-tools">测试全部</button>
        <button class="small" data-act="add-tool">+ 工具</button>
      </div>
      <div id="tool-out" class="hint" style="margin-bottom:8px"></div>
      <div id="tools">
        ${
          a.tools.length
            ? a.tools
                .map(
                  (t, i) => `
          <div class="card" data-i="${i}">
            <div class="row wrap">
              <input class="t-id" type="text" style="width:150px" value="${esc(t.id)}" placeholder="标识，如 orders.lookup" />
              <input class="t-name" type="text" style="width:140px" value="${esc(t.name)}" placeholder="名称" />
              <select class="t-kind" style="width:110px">
                <option value="builtin" ${t.kind === "builtin" ? "selected" : ""}>内置</option>
                <option value="http" ${t.kind === "http" ? "selected" : ""}>HTTP</option>
              </select>
              <label class="row"><input class="t-enabled" type="checkbox" ${t.enabled ? "checked" : ""} /> 启用</label>
              <button class="ghost danger small" data-act="del-tool" data-i="${i}">删除</button>
            </div>
            <div class="grid3" style="margin-top:8px">
              <label class="field"><span>方法（仅 HTTP）</span>
                <select class="t-method" ${t.kind === "builtin" ? "disabled" : ""}>
                  ${["GET", "POST", "PUT", "DELETE"].map((m) => `<option value="${m}" ${t.method === m ? "selected" : ""}>${m}</option>`).join("")}
                </select>
              </label>
              <label class="field"><span>URL / 内置标识</span><input class="t-url" type="text" ${t.kind === "builtin" ? "readonly" : ""} value="${esc(t.url)}" placeholder="内置：orders.lookup / catalog.search / clock；HTTP：https://..." /></label>
              <label class="field"><span>超时 ms / 缓存 ms</span>
                <div class="row"><input class="t-timeout" type="number" min="200" max="10000" value="${t.timeoutMs}" /><input class="t-ttl" type="number" min="0" max="600000" value="${t.cacheTtlMs}" /></div>
              </label>
            </div>
          </div>`
                )
                .join("")
            : `<div class="empty">还没有工具。内置工具：orders.lookup / catalog.search / clock。</div>`
        }
      </div></div>`
          : state.pluginTab === "rules"
            ? `<div class="plugin-pane">
                 <div class="hint" style="margin-bottom:8px">两份笔记，和 Hermes 一样。记忆是助手自己的步骤，用户画像只记称呼和职责。不写未确认的价格、交期和验收标准。做完一次任务后，会在本部门技能目录里再留一份 SKILL.md。</div>
                 <label class="field"><span>记忆 MEMORY.md</span>
                   <textarea id="a-memory" rows="8" placeholder="一条一条写。例如：对不上型号时先问排量，不要补参数。">${esc(noteContent(a, "memory"))}</textarea>
                 </label>
                 <label class="field" style="margin-top:10px"><span>用户画像 USER.md</span>
                   <textarea id="a-user" rows="6" placeholder="例如：李倩，客服专员，常问订单进度。不记口令。">${esc(noteContent(a, "user"))}</textarea>
                 </label>
               </div>`
            : `<div class="plugin-pane"><div class="row wrap" style="margin-bottom:8px;gap:8px">
        <button class="small" data-act="add-skill">+ 技能</button>
        <button class="small ghost" data-act="toggle-skill-gallery">GitHub 技能库</button>
        <button class="small" data-act="refresh-local-skills">刷新本地技能</button>
        <span class="hint">把技能放到 kernel/var/skills/&lt;名称&gt;/SKILL.md，点刷新即可出现在下面</span>
      </div>
      <div class="local-skills">
        <div class="local-skills-head">
          <b>本地技能文件夹</b>
          <span class="muted small">kernel/var/skills/&lt;名称&gt;/SKILL.md</span>
          <span class="grow"></span>
          <button class="small ghost" data-act="refresh-local-skills">刷新</button>
        </div>
        ${
          state.localSkills === null
            ? `<p class="muted small" style="margin:8px 0 0">还没读取本地技能。放好文件后点「刷新本地技能」。</p>`
            : state.localSkills.length
            ? state.localSkills
                .map((sk) => {
                  const assigned = (sk.assignedAgents || []).includes(a.id);
                  return `<div class="local-skill-row">
                    <div class="plugin-main"><div class="plugin-name">${esc(sk.title || sk.name)}
                      <span class="tag">${esc(sk.path)}</span>
                      ${assigned ? '<span class="tag green">已分配</span>' : ""}
                    </div>
                    <div class="plugin-desc">${esc(sk.desc || "没有说明")}${(sk.assignedAgents || []).length ? ` · 已被 ${sk.assignedAgents.length} 个 Agent 使用` : ""}</div></div>
                    <button class="small ${assigned ? "ghost" : "primary"}" data-act="assign-local-skill" data-path="${esc(sk.path)}" data-name="${esc(sk.title || sk.name)}" ${assigned ? "disabled" : ""}>${assigned ? "已分配" : "分配给当前 Agent"}</button>
                  </div>`;
                })
                .join("")
            : `<p class="muted small" style="margin:8px 0 0">文件夹还是空的。新建 kernel/var/skills/名称/SKILL.md 后刷新。</p>`
        }
      </div>
      ${
        state.skillGallery
          ? `<div class="card" style="margin-bottom:10px">
              <div class="sub" style="margin-bottom:8px">GitHub 技能库（anthropics/skills）</div>
              <div class="skill-gallery">
                ${GITHUB_SKILLS.map(
                  (g, gi) => `<div class="skill-card">
                    <div class="skill-card-head"><b>${esc(g.name)}</b><span class="grow"></span>
                      <button class="small primary" data-act="add-catalog-skill" data-i="${gi}">添加</button>
                    </div>
                    <div class="skill-card-desc">${esc(g.desc)}</div>
                    <a class="skill-card-src" href="${esc(g.url)}" target="_blank" rel="noopener" title="${esc(g.url)}">GitHub ↗</a>
                  </div>`
                ).join("")}
              </div>
              <div class="row wrap" style="margin-top:10px;gap:8px">
                <input id="skill-repo-url" type="text" style="flex:1;min-width:280px" placeholder="或粘贴 GitHub 仓库地址：https://github.com/owner/repo" />
                <button class="small" data-act="add-repo-skill">从链接添加</button>
              </div>
            </div>`
          : ""
      }
      <div id="skills" class="plugin-list">
        ${
          a.skills.length
            ? a.skills
                .map(
                  (s, i) => `
          <div class="plugin-row" data-i="${i}">
            <div class="plugin-ico">✦</div>
            <div class="plugin-main" data-act="toggle-skill-edit" data-i="${i}">
              <div class="plugin-name">${esc(s.name || "未命名技能")}
                <span class="tag">${SKILL_LABEL[s.kind] || s.kind}</span>
                <span class="tag ${s.enabled ? "green" : "red"}">${s.enabled ? "启用" : "停用"}</span>
              </div>
              <div class="plugin-desc">${esc(String(s.config || "").split("\n")[0].slice(0, 160)) || "没写说明"}</div>
            </div>
            <button class="small" data-act="toggle-skill-edit" data-i="${i}">${state.skillEdit === i ? "收起" : "编辑"}</button>
            <button class="ghost danger small" data-act="del-skill" data-i="${i}">删除</button>
          </div>
          ${
            state.skillEdit === i
              ? `<div class="card skill-editor" data-i="${i}" style="margin:0 0 10px">
                  <div class="row wrap">
                    <input class="s-name" type="text" style="flex:1 1 180px" value="${esc(s.name)}" placeholder="技能名，例如：选型速查" />
                    <select class="s-kind" style="width:120px">${Object.entries(SKILL_LABEL)
                      .map(
                        ([k, label]) =>
                          `<option value="${k}" ${s.kind === k ? "selected" : ""}>${label}</option>`
                      )
                      .join("")}</select>
                    <label class="row"><input class="s-enabled" type="checkbox" ${
                      s.enabled ? "checked" : ""
                    } /> 启用</label>
                    <button class="small" data-act="opt-skill" data-i="${i}">生成 / 优化</button>
                  </div>
                  <textarea class="s-config" rows="4" style="margin-top:8px" placeholder="本地技能写 file:sql/SKILL.md；纯提示词直接写怎么用：输入 → 输出">${esc(
                    s.config
                  )}</textarea>
                </div>`
              : ""
          }`
                )
                .join("")
            : `<div class="empty">还没有技能。可从 GitHub 技能库添加，或点「+ 技能」手写。</div>`
        }
      </div>
      </div>`
      }
    </div>

    <div class="block">
      <header><h3>上下文</h3><span class="hint">额外口径 + 绑定知识库；试运行时按 topK 检索片段注入</span></header>
      <label class="field"><span>额外上下文</span>
        <textarea id="a-context" rows="3" placeholder="术语表、业务口径、联系人……">${esc(a.context.instructions)}</textarea>
      </label>
      <div class="grid2" style="margin-top:10px">
        <label class="field"><span>检索 topK</span><input id="c-topk" type="number" min="1" max="20" value="${a.context.topK}" /></label>
        <label class="field"><span>注入上限（字符）</span><input id="c-max" type="number" min="200" max="20000" value="${a.context.maxChars}" /></label>
      </div>
      <div style="margin-top:10px">
        <span class="hint">绑定知识库</span>
        <div class="row wrap" style="margin-top:6px">
          ${
            state.kbList.length
              ? state.kbList
                  .map(
                    (item) => `<label class="row" style="margin-right:14px"><input type="checkbox" class="kb-bind" value="${esc(item.kb.id)}" ${
                      a.context.knowledgeIds.includes(item.kb.id) ? "checked" : ""
                    } /> ${esc(item.kb.name)}</label>`
                  )
                  .join("")
              : `<span class="muted">还没有知识库，去「知识库」页新建。</span>`
          }
        </div>
      </div>
    </div>

        <div class="block">
      <header><h3>试运行</h3><span class="hint">带上提示词、规则、技能、检索上下文、工具结果，再调供应商</span>
        <span class="grow"></span>
        <button class="primary small" data-act="open-chat">打开对话</button>
      </header>
    </div>
  `;

  const bind = (sel, fn, ev = "input") => {
    const el = $(sel);
    if (!el) return;
    el.addEventListener(ev, () => {
      fn(el);
      markDirty();
    });
  };
  bind("#a-name", (el) => (a.name = el.value));
  bind("#a-role", (el) => (a.role = el.value));
  bind("#a-model", (el) => (a.model = el.value));
  bind("#a-temp", (el) => (a.temperature = Number(el.value) || 0));
  bind("#a-prompt", (el) => (a.systemPrompt = el.value));
  bind("#a-enabled", (el) => (a.enabled = el.checked), "change");
  const syncNotes = () => {
    a.rules = [
      { id: "memory", title: "MEMORY", content: $("#a-memory")?.value || "", enabled: true, tags: [] },
      { id: "user", title: "USER", content: $("#a-user")?.value || "", enabled: true, tags: [] },
    ];
  };
  bind("#a-memory", syncNotes);
  bind("#a-user", syncNotes);
  if (state.pluginTab === "rules" && state.notesAgent !== a.id && !state.dirty) {
    const agentId = a.id;
    state.notesAgent = agentId;
    api(`/studio/agents/${encodeURIComponent(agentId)}/notes`)
      .then((data) => {
        if (state.dirty || state.sel.agents !== agentId || state.pluginTab !== "rules") return;
        const agent = currentAgent();
        if (!agent) return;
        const memory = String(data.memory || "").trim();
        const user = String(data.user || "").trim();
        if (!memory && !user) return;
        agent.rules = [
          { id: "memory", title: "MEMORY", content: data.memory || "", enabled: true, tags: [] },
          { id: "user", title: "USER", content: data.user || "", enabled: true, tags: [] },
        ];
        render();
      })
      .catch(() => {});
  }
  $$("#skills .skill-editor").forEach((card) => {
    const i = Number(card.dataset.i);
    const s = a.skills[i];
    if (!s) return;
    card.querySelector(".s-name").addEventListener("input", (e) => {
      s.name = e.target.value;
      markDirty();
    });
    card.querySelector(".s-kind").addEventListener("change", (e) => {
      s.kind = e.target.value;
      markDirty();
    });
    card.querySelector(".s-config").addEventListener("input", (e) => {
      s.config = e.target.value;
      markDirty();
    });
    card.querySelector(".s-enabled").addEventListener("change", (e) => {
      s.enabled = e.target.checked;
      markDirty();
    });
  });

  bind("#p-vendor", (el) => {
    a.provider.vendor = el.value;
    const presets = {
      ollama: { base: "http://127.0.0.1:11434", model: "gemma4:kb" },
      deepseek: { base: "https://api.deepseek.com/v1", model: "deepseek-chat" },
      openai: { base: "https://api.openai.com/v1", model: "gpt-4o-mini" },
    };
    const p = presets[el.value];
    if (p) {
      a.provider.baseUrl = p.base;
      a.provider.model = p.model;
      $("#p-base").value = p.base;
      $("#p-model").value = p.model;
    }
    markDirty();
  }, "change");
  bind("#p-base", (el) => (a.provider.baseUrl = el.value));
  bind("#p-model", (el) => (a.provider.model = el.value));
  bind("#p-key", (el) => (a.provider.apiKey = el.value));
  bind("#p-temp", (el) => (a.provider.temperature = Number(el.value) || 0));
  bind("#p-max", (el) => (a.provider.maxTokens = Number(el.value) || 512));
  bind("#p-timeout", (el) => (a.provider.timeoutMs = Number(el.value) || 20000));
  bind("#a-context", (el) => (a.context.instructions = el.value));
  bind("#c-topk", (el) => (a.context.topK = Number(el.value) || 4));
  bind("#c-max", (el) => (a.context.maxChars = Number(el.value) || 2400));
  $$(".kb-bind").forEach((cb) =>
    cb.addEventListener("change", () => {
      a.context.knowledgeIds = $$(".kb-bind")
        .filter((x) => x.checked)
        .map((x) => x.value);
      markDirty();
    })
  );
  $$("#tools .card").forEach((card, i) => {
    const t = a.tools[i];
    if (!t) return;
    const on = (sel, fn, ev = "input") => {
      const el = card.querySelector(sel);
      if (el) el.addEventListener(ev, () => { fn(el); markDirty(); });
    };
    on(".t-id", (el) => (t.id = el.value));
    on(".t-name", (el) => (t.name = el.value));
    on(".t-kind", (el) => (t.kind = el.value), "change");
    on(".t-method", (el) => (t.method = el.value), "change");
    on(".t-url", (el) => (t.url = el.value));
    on(".t-timeout", (el) => (t.timeoutMs = Number(el.value) || 1500));
    on(".t-ttl", (el) => (t.cacheTtlMs = Number(el.value) || 0));
    on(".t-enabled", (el) => (t.enabled = el.checked), "change");
  });
}

/* -------------------------------------------------------------- 工作流 */

function stepKindOptions(kind) {
  return Object.entries(KIND_LABEL)
    .map(([k, label]) => `<option value="${k}" ${kind === k ? "selected" : ""}>${label}</option>`)
    .join("");
}

function agentName(id) {
  const a = (state.doc.agents || []).find((x) => x.id === id);
  return a ? a.name : id || "未设置";
}

function nextAgent(w, i) {
  const step = w.steps[i + 1];
  return step ? step.agentId : w.steps[i]?.agentId || "";
}

function renderWorkflowPanel() {
  const w = currentWorkflow();
  if (!w) {
    $("#panel").innerHTML = `<div class="empty">左侧新建一个工作流。</div>`;
    return;
  }
  $("#panel").innerHTML = `
    <div class="panel-head">
      <div>
        <h1>${esc(w.name)}</h1>
        <div class="sub">${w.steps.length} 步 · ${esc(w.trigger || "无触发条件")}</div>
      </div>
      <div class="actions">
        <button class="ghost danger" data-act="del-workflow">删除</button>
        <button data-act="run-workflow">运行</button>
        <button class="primary" data-act="save-workflow">保存工作流</button>
      </div>
    </div>

    <div class="workflow-meta">
      <label class="field"><span>名称</span><input id="w-name" type="text" value="${esc(w.name)}" /></label>
      <label class="field"><span>触发条件</span><input id="w-trigger" type="text" value="${esc(
        w.trigger
      )}" placeholder="例如：门户新询价 / 手动运行" /></label>
      <label class="field"><span>说明</span><input id="w-desc" type="text" value="${esc(
        w.description
      )}" /></label>
      <label class="field"><span>运行订单（可选）</span><input id="w-run-order" type="text" placeholder="填账单ID，运行时带入该订单上下文" /></label>
      <label class="field"><span>状态</span>
        <div class="row"><input id="w-enabled" type="checkbox" ${
          w.enabled ? "checked" : ""
        } /> 启用</label></div>
    </div>

    <div class="block">
      <header><h3>步骤</h3><span class="hint">顺序执行；审批步骤暂停；sql 步骤写库</span>
        <span class="grow"></span>
        <button class="small" data-act="add-step">+ 步骤</button>
      </header>
      <div id="steps">
        ${w.steps
          .map(
            (s, i) => `
        <div class="card step" data-i="${i}">
          <div class="step-head">
            <span class="idx">${i + 1}</span>
            <input class="s-name" type="text" value="${esc(s.name)}" placeholder="步骤名" />
            <select class="s-kind">${stepKindOptions(s.kind)}</select>
            <select class="s-agent">${agentsOptions(s.agentId)}</select>
            <label class="row"><input class="s-approval" type="checkbox" ${
              s.approval ? "checked" : ""
            } /> 需审批</label>
            <span class="grow"></span>
            <button class="ghost small" data-act="step-up" data-i="${i}" ${
              i === 0 ? "disabled" : ""
            }>↑</button>
            <button class="ghost small" data-act="step-down" data-i="${i}" ${
              i === w.steps.length - 1 ? "disabled" : ""
            }>↓</button>
            <button class="ghost danger small" data-act="del-step" data-i="${i}">删除</button>
          </div>
          <textarea class="s-instructions" rows="2" style="margin-top:8px" placeholder="工作内容：这一步具体做什么、边界在哪">${esc(
            s.instructions
          )}</textarea>
          <div class="grid3" style="margin-top:8px">
            <label class="field"><span>输入</span><input class="s-inputs" type="text" value="${esc(
              s.inputs
            )}" /></label>
            <label class="field"><span>输出</span><input class="s-outputs" type="text" value="${esc(
              s.outputs
            )}" /></label>
            <label class="field"><span>SLA</span><input class="s-sla" type="text" value="${esc(
              s.sla
            )}" /></label>
          </div>
          <div class="sqlbox ${s.kind === "sql" ? "" : "hidden"}">
            <div class="row wrap" style="margin-bottom:8px">
              <span class="tag blue">Agent 写入</span>
              <select class="s-project" style="width:220px">${sqlOptions(s.sqlProjectId)}</select>
              <span class="muted" style="font-size:12px">支持占位符 {{run_id}} {{at}} {{order_id}} {{customer}} {{amount}}</span>
            </div>
            <textarea class="s-sql code" rows="4" placeholder="INSERT INTO ...">${esc(s.sql)}</textarea>
          </div>
          <details class="handoff-box">
            <summary>
              <b>交接</b>
              <span class="tag">→ ${esc(agentName(s.handoffTo || nextAgent(w, i)))}</span>
              <span class="muted small">${(s.handoffRequired || "").split("\n").filter(Boolean).length} 项必交 · ${(s.handoffAccept || "").split("\n").filter(Boolean).length} 条接收标准</span>
            </summary>
            <div class="handoff-grid">
              <label class="field"><span>交接给</span>
                <select class="s-handoff-to">${agentsOptions(s.handoffTo || nextAgent(w, i))}</select>
              </label>
              <label class="field"><span>交接说明</span>
                <input class="s-handoff-note" type="text" value="${esc(s.handoffNote)}" placeholder="为什么交、交完下一步做什么" />
              </label>
              <label class="field"><span>A 必须提交（每行：key|中文名）</span>
                <textarea class="s-handoff-required" rows="4" placeholder="customer|客户\nmodel|机型\ndisplacement|排量">${esc(s.handoffRequired)}</textarea>
              </label>
              <label class="field"><span>B 接收标准（每行：key / key>0 / key=值 / key~包含）</span>
                <textarea class="s-handoff-accept" rows="4" placeholder="customer\nmodel\ndisplacement>0">${esc(s.handoffAccept)}</textarea>
              </label>
            </div>
            <div class="handoff-test">
              <div class="row wrap" style="margin-bottom:6px">
                <span class="small muted">交接自检：按 A 的必交内容填，B 按标准自动检查。</span>
                <span class="grow"></span>
                <button class="small primary" data-act="test-handoff" data-i="${i}">提交给接收方检查</button>
              </div>
              <div class="ho-fields">${handoffFields(s.handoffRequired)}</div>
              <div class="row wrap" style="margin-top:8px">
                <input class="s-ho-order" type="text" placeholder="可选：填账单ID，从任意订单带入客户/金额" />
                <button class="small" data-act="fill-handoff" data-i="${i}" type="button">从订单带入</button>
                <span class="muted small">只带入当前订单的客户、金额、账期等，不写死任何客户。</span>
              </div>
              <details class="ho-extra" style="margin-top:8px">
                <summary class="small">补充字段（可选）</summary>
                <textarea class="s-handoff-payload" rows="2" placeholder="其他 key=value，一行一项"></textarea>
              </details>
              <div class="ho-result"></div>
            </div>
          </details>
        </div>`
          )
          .join("")}
      </div>
      <div id="run-result">${renderRunResult(state.lastRun)}</div>
    </div>

    <div class="block">
      <header><h3>交接记录</h3><span class="hint">A 提交 → B 检查；退回的记录带具体问题</span></header>
      <div id="handoff-log"><p class="muted small">读取中…</p></div>
    </div>
  `;

  const bind = (sel, fn, ev = "input") => {
    const el = $(sel);
    if (!el) return;
    el.addEventListener(ev, () => {
      fn(el);
      markDirty();
    });
  };
  bind("#w-name", (el) => (w.name = el.value));
  bind("#w-trigger", (el) => (w.trigger = el.value));
  bind("#w-desc", (el) => (w.description = el.value));
  bind("#w-enabled", (el) => (w.enabled = el.checked), "change");

  $$("#steps .step").forEach((card, i) => {
    const s = w.steps[i];
    card.querySelector(".s-name").addEventListener("input", (e) => {
      s.name = e.target.value;
      markDirty();
    });
    card.querySelector(".s-kind").addEventListener("change", (e) => {
      s.kind = e.target.value;
      markDirty();
      card.querySelector(".sqlbox").classList.toggle("hidden", s.kind !== "sql");
    });
    card.querySelector(".s-agent").addEventListener("change", (e) => {
      s.agentId = e.target.value;
      markDirty();
    });
    card.querySelector(".s-approval").addEventListener("change", (e) => {
      s.approval = e.target.checked;
      markDirty();
    });
    card.querySelector(".s-instructions").addEventListener("input", (e) => {
      s.instructions = e.target.value;
      markDirty();
    });
    ["inputs", "outputs", "sla"].forEach((key) => {
      const el = card.querySelector(".s-" + key);
      el.addEventListener("input", (e) => {
        s[key] = e.target.value;
        markDirty();
      });
    });
    const proj = card.querySelector(".s-project");
    if (proj)
      proj.addEventListener("change", (e) => {
        s.sqlProjectId = e.target.value;
        markDirty();
      });
    const sql = card.querySelector(".s-sql");
    if (sql)
      sql.addEventListener("input", (e) => {
        s.sql = e.target.value;
        markDirty();
      });
    const hoTo = card.querySelector(".s-handoff-to");
    if (hoTo)
      hoTo.addEventListener("change", (e) => {
        s.handoffTo = e.target.value;
        markDirty();
      });
    ["handoffNote", "handoffRequired", "handoffAccept"].forEach((key) => {
      const el = card.querySelector(".s-" + key.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase()));
      if (el)
        el.addEventListener("input", (e) => {
          s[key] = e.target.value;
          markDirty();
        });
    });
    const test = card.querySelector('[data-act="test-handoff"]');
    if (test)
      test.addEventListener("click", () => testHandoff(w, i, card));
    const fill = card.querySelector('[data-act="fill-handoff"]');
    if (fill)
      fill.addEventListener("click", () => fillHandoffFromOrder(card, i));
  });

  loadHandoffLog(w.id);
  if (state.lastRun) {
    setTimeout(() => {
      document.querySelector("#run-result")?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 80);
  }
}

function handoffFields(required) {
  const lines = String(required || "")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));
  if (!lines.length) return '<p class="muted small">这一步没有必交字段，可直接提交补充说明。</p>';
  return lines
    .map((line) => {
      const [key, ...rest] = line.split("|");
      const label = (rest.join("|") || key).trim();
      return `<label class="field"><span>${esc(label)}</span><input class="ho-input" data-key="${esc(key.trim())}" placeholder="请输入${esc(label)}" /></label>`;
    })
    .join("");
}

async function fillHandoffFromOrder(card, i) {
  const input = card.querySelector(".s-ho-order");
  const target = card.querySelector(".ho-result");
  const no = (input?.value || "").trim();
  if (!no) {
    if (target) target.innerHTML = '<div class="ho-verdict bad"><b>先填账单ID</b><span>例如 b20261126102000。</span></div>';
    return;
  }
  try {
    const data = await api("/me/orders");
    const o = (data.data || []).find((x) => [x.billId, x.id, x.orderId].filter(Boolean).includes(no));
    if (!o) throw new Error(`没有找到账单 ${no}`);
    const map = {
      billId: o.billId || o.id,
      orderId: o.id,
      customer: o.customer,
      amount: o.amount,
      qty: o.qty,
      model: o.productName || o.product,
      dueAt: o.dueAt ? String(o.dueAt).slice(0, 10) : "",
    };
    card.querySelectorAll(".ho-input").forEach((el) => {
      const v = map[el.dataset.key];
      if (v != null && String(v).trim() !== "") el.value = v;
    });
  } catch (e) {
    if (target) target.innerHTML = `<div class="ho-verdict bad"><b>带入失败</b><span>${esc(e.message)}</span></div>`;
  }
}

async function testHandoff(w, i, card) {
  const s = w.steps[i];
  const target = card.querySelector(".ho-result");
  const payload = {};
  card.querySelectorAll(".ho-input").forEach((el) => {
    const k = el.dataset.key;
    const v = (el.value || "").trim();
    if (k && v) payload[k] = v;
  });
  const raw = card.querySelector(".s-handoff-payload")?.value || "";
  raw.split("\n").forEach((line) => {
    const t = line.trim();
    if (!t || !t.includes("=")) return;
    const k = t.slice(0, t.indexOf("=")).trim();
    const v = t.slice(t.indexOf("=") + 1).trim();
    if (k && v) payload[k] = v;
  });
  if (target) target.innerHTML = '<span class="muted small">接收方检查中…</span>';
  try {
    const data = await api(`/studio/workflows/${encodeURIComponent(w.id)}/handoff`, "POST", {
      stepId: s.id,
      payload,
      note: card.querySelector(".s-handoff-note")?.value || "",
    });
    if (!target) return;
    const ok = !!data.accepted;
    const checks = (data.checks || [])
      .map(
        (c) =>
          `<li class="${c.ok ? "ok" : "bad"}">${c.ok ? "✓" : "✕"} ${esc(c.rule)}：${esc(c.detail)}</li>`
      )
      .join("");
    const issues = (data.issues || []).map((x) => `<li>${esc(x)}</li>`).join("");
    target.innerHTML = `
      <div class="ho-verdict ${ok ? "ok" : "bad"}">
        <b>${ok ? `${esc(data.toName)} 已接手` : `已退回 ${esc(data.fromName)}`}</b>
        <span>${esc(data.note)}</span>
      </div>
      ${issues ? `<ul class="ho-issues">${issues}</ul>` : ""}
      <ul class="ho-checks">${checks}</ul>`;
  } catch (e) {
    if (target) target.innerHTML = `<div class="ho-verdict bad"><b>提交失败</b><span>${esc(e.message)}</span></div>`;
  }
}

async function loadHandoffLog(workflowId) {
  const box = document.querySelector("#handoff-log");
  if (!box) return;
  try {
    const data = await api("/studio/handoffs");
    const list = (data.data || []).filter((r) => r.workflowId === workflowId).slice(0, 8);
    if (!list.length) {
      box.innerHTML = '<p class="muted small">还没有交接记录。展开步骤里的「交接」，提交一次自检。</p>';
      return;
    }
    box.innerHTML = list
      .map((r) => {
        const ok = r.status === "accepted";
        const at = new Date(Number(r.at)).toLocaleString("zh-CN");
        const issues = (r.issues || []).map((x) => `<li>${esc(x)}</li>`).join("");
        return `<div class="ho-log ${ok ? "ok" : "bad"}">
          <div class="row wrap"><b>${esc(r.stepName)}</b>
            <span class="tag ${ok ? "green" : "red"}">${ok ? "已接手" : "已退回"}</span>
            <span class="muted small">${esc(agentName(r.fromAgent))} → ${esc(agentName(r.toAgent))} · ${esc(at)}</span>
          </div>
          ${issues ? `<ul>${issues}</ul>` : '<p class="small">接收方检查通过，无退回问题。</p>'}
        </div>`;
      })
      .join("");
  } catch (e) {
    box.innerHTML = `<p class="muted small">交接记录读取失败：${esc(e.message)}</p>`;
  }
}

function renderRunResult(run) {
  if (!run) return "";
  const cls = STATUS_CLASS[run.status] || "";
  return `
    <div class="card run-result">
      <header class="row wrap" style="margin-bottom:6px">
        <span class="tag ${cls}">${STATUS_LABEL[run.status] || run.status}</span>
        <b>${esc(run.workflowName)}</b>
        <span class="muted">${fmtTime(run.at)} · 写入 ${run.writes} 行</span>
      </header>
      ${run.steps
        .map(
          (s) => `
        <div class="step-line">
          <span class="st tag ${
            s.status === "ok" ? "green" : s.status === "waiting" ? "amber" : "red"
          }">${esc(s.status)}</span>
          <b>${esc(s.name)}</b>
          <span class="tag">${KIND_LABEL[s.kind] || s.kind}</span>
          <span class="grow"></span>
          <span class="muted">${esc(s.detail).slice(0, 120)}</span>
        </div>`
        )
        .join("")}
    </div>`;
}

/* ---------------------------------------------------------------- SQL */

async function refreshSql(id) {
  if (!id) return;
  const [schema, audit] = await Promise.all([
    api(`/studio/sql/${id}/schema`).catch(() => ({ tables: [] })),
    api(`/studio/sql/${id}/audit`).catch(() => ({ entries: [] })),
  ]);
  state.schema = schema.tables || [];
  state.audit = audit.entries || [];
}

function noteFor(project, tableName) {
  let note = project.tables.find((t) => t.name === tableName);
  if (!note) {
    note = { name: tableName, purpose: "", columns: [] };
    project.tables.push(note);
  }
  return note;
}
function columnNoteFor(note, columnName) {
  let col = note.columns.find((c) => c.name === columnName);
  if (!col) {
    col = { name: columnName, purpose: "" };
    note.columns.push(col);
  }
  return col;
}

function renderSqlPanel() {
  const p = currentSql();
  if (!p) {
    $("#panel").innerHTML = `<div class="empty">左侧新建一个 SQL 项目。</div>`;
    return;
  }
  $("#panel").innerHTML = `
    <div class="panel-head">
      <div>
        <h1>${esc(p.name)}</h1>
        <div class="sub">${esc(p.dialect || "sqlite")} · ${state.schema.length} 张表 · ${esc(
    p.purpose || "未写用途"
  )}</div>
      </div>
      <div class="actions">
        <button class="ghost danger" data-act="del-sql">删除项目</button>
        <button class="primary" data-act="save-sql">保存并应用 DDL</button>
      </div>
    </div>

    <div class="callout sql-guide">
      <b>这个 SQL 页面怎么用</b>
      <ol>
        <li><b>表结构</b>：这里是当前库的真实结构；点字段可改名/改类型，右上「+ 表」「+ 列」可扩展，改完点「保存字段说明」。</li>
        <li><b>使用说明</b>：左边这段文字会随项目保存，是给人和 Agent 看的「这个库是什么、怎么查、怎么写」；建议按「作用 / 怎么用 / 怎么写 / 注意」四段写。</li>
        <li><b>DDL</b>：只放 <span class="mono">CREATE TABLE IF NOT EXISTS</span>；点「保存并应用 DDL」会在本库执行，不会动其他项目。</li>
        <li><b>SQL 控制台</b>：验证语句用，单条执行，<span class="mono">SELECT</span> 最多返回 500 行；<span class="mono">ATTACH / PRAGMA</span> 被禁止，改数据请写明确的 <span class="mono">UPDATE/DELETE ... WHERE</span>。</li>
        <li><b>Agent 写入</b>：在工作流里把某一步设为「SQL 写入」，选这个项目并填 INSERT/UPDATE；运行时会以该步骤的 Agent 身份执行，并写入 <span class="mono">sql_audit</span>（谁、什么时候、改了几行）。</li>
        <li><b>执行审计</b>：本页控制台与工作流的每次执行都会留痕，失败也记录错误信息，排错先看这里。</li>
      </ol>
      <div class="hint" style="margin-top:6px">跨库查询不能直接 JOIN：两个库是独立 SQLite 文件，需要先导出或由代码分别查询后再合并。</div>
    </div>

    <div class="grid2" style="margin-top:16px">
      <label class="field"><span>名称</span><input id="q-name" type="text" value="${esc(p.name)}" /></label>
      <label class="field"><span>用途（一句话）</span><input id="q-purpose" type="text" value="${esc(
        p.purpose
      )}" /></label>
    </div>

    <div class="notes-grid" style="margin-top:14px">
      <label class="field"><span>使用说明：这个库的作用 / 怎么用 / 怎么写</span>
        <textarea id="q-notes" rows="14" placeholder="## 作用&#10;这个库存什么、谁在用。&#10;&#10;## 怎么用&#10;Agent 在什么场景查它、查之前要确认什么。&#10;&#10;## 怎么写&#10;新增/修改的字段规则、必填项、编号规则。&#10;&#10;## 注意&#10;权限、时间/金额单位、不要动的字段。">${esc(
          p.notes
        )}</textarea>
      </label>
      <label class="field"><span>DDL（只放 CREATE TABLE IF NOT EXISTS；保存即应用）</span>
        <textarea id="q-ddl" class="code" rows="14">${esc(p.ddl)}</textarea>
      </label>
    </div>

    <div class="block">
      <header><h3>表结构</h3><span class="hint">点字段可改名 / 改类型；支持加表、加列、删列</span>
        <span class="grow"></span>
        <button class="small" data-act="table-add-open">+ 表</button>
        <button class="small" data-act="refresh-schema">刷新结构</button>
        <button class="small" data-act="save-tables">保存字段说明</button>
        <button class="small danger" data-act="rebuild-sql">重建数据库</button>
      </header>
      <div id="new-table" class="card new-table-form hidden">
        <div class="grid3">
          <label class="field"><span>表名</span><input id="nt-name" type="text" placeholder="例如 agent_scores" /></label>
          <label class="field"><span>第一列</span><input id="nt-col" type="text" placeholder="例如 score" /></label>
          <label class="field"><span>类型</span><select id="nt-type">${typeOptions("TEXT")}</select></label>
        </div>
        <label class="field"><span>表用途（这张表回答什么问题）</span><input id="nt-purpose" type="text" placeholder="例如：每个 Agent 的评分与理由" /></label>
        <div class="row">
          <label class="row"><input id="nt-id" type="checkbox" checked /> 自动加 id 主键</label>
          <span class="grow"></span>
          <button class="ghost" data-act="cancel-new-table">取消</button>
          <button class="primary" data-act="save-new-table">创建表</button>
        </div>
      </div>
      <div id="schema" class="tables">${renderSchema(p)}</div>
    </div>

    <div class="block sql-console">
      <header><h3>SQL 控制台</h3><span class="hint">单条语句；SELECT 最多返回 500 行；ATTACH/PRAGMA 被禁止</span>
        <span class="grow"></span>
        <button class="primary small" data-act="exec-sql">执行 ⌘/Ctrl+Enter</button>
      </header>
      <textarea id="q-sql" class="code" rows="5" placeholder="SELECT * FROM agent_runs ORDER BY started_at DESC LIMIT 20;">${esc(
        state.consoleSql || "SELECT * FROM agent_runs ORDER BY started_at DESC LIMIT 20;"
      )}</textarea>
      <div id="out" class="console-out">${renderConsoleOut()}</div>
    </div>

    <div class="block">
      <header><h3>执行审计</h3><span class="hint">每次执行（成功/失败）都留痕</span></header>
      <div id="audit">${renderAudit()}</div>
    </div>
  `;

  const bind = (sel, fn) => {
    const el = $(sel);
    if (!el) return;
    el.addEventListener("input", () => {
      fn(el);
      markDirty();
    });
  };
  bind("#q-name", (el) => (p.name = el.value));
  bind("#q-purpose", (el) => (p.purpose = el.value));
  bind("#q-notes", (el) => (p.notes = el.value));
  bind("#q-ddl", (el) => (p.ddl = el.value));

  $$("#schema .table-card[data-table] .t-purpose").forEach((input) => {
    const card = input.closest(".table-card");
    const note = noteFor(p, card.dataset.table);
    input.addEventListener("input", () => {
      note.purpose = input.value;
      markDirty();
    });
  });
  $$("#schema tr[data-col] .c-purpose").forEach((input) => {
    const card = input.closest(".table-card");
    if (!card?.dataset.table) return;
    input.addEventListener("input", () => {
      const note = noteFor(p, card.dataset.table);
      columnNoteFor(note, input.closest("tr").dataset.col).purpose = input.value;
      markDirty();
    });
  });

  const sqlBox = $("#q-sql");
  sqlBox.addEventListener("input", () => {
    state.consoleSql = sqlBox.value;
  });
  sqlBox.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      execSql();
    }
  });
}

const SQL_TYPES = ["INTEGER", "TEXT", "REAL", "BLOB", "NUMERIC", "BOOLEAN", "DATE", "DATETIME", "TIMESTAMP", "JSON"];

function typeOptions(selected) {
  const list = [...SQL_TYPES];
  const cur = String(selected || "TEXT").toUpperCase();
  if (!list.includes(cur)) list.push(cur);
  return list
    .map((t) => `<option value="${t}" ${t === cur ? "selected" : ""}>${t}</option>`)
    .join("");
}

function renderColumnRow(table, col, note) {
  const editing =
    state.editCol && state.editCol.table === table.name && state.editCol.name === col.name;
  const purpose = note?.columns?.find((x) => x.name === col.name)?.purpose || col.purpose || "";
  if (editing) {
    return `<tr class="editing" data-col="${esc(col.name)}">
      <td><input class="edit-name" value="${esc(col.name)}" /></td>
      <td><select class="edit-type">${typeOptions(col.kind)}</select></td>
      <td><label class="row"><input type="checkbox" class="edit-nn" ${
        col.notNull ? "checked" : ""
      } /> 非空</label></td>
      <td><input class="edit-purpose" value="${esc(purpose)}" placeholder="字段用途" /></td>
      <td class="ops">
        <button class="small primary" data-act="col-save" data-table="${esc(table.name)}" data-col="${esc(
      col.name
    )}">保存</button>
        <button class="small danger" data-act="col-drop" data-table="${esc(table.name)}" data-col="${esc(
      col.name
    )}">删除列</button>
        <button class="small ghost" data-act="col-cancel">取消</button>
      </td></tr>`;
  }
  return `<tr data-col="${esc(col.name)}">
    <td class="col-name"><button class="link" data-act="col-open" data-table="${esc(
      table.name
    )}" data-col="${esc(col.name)}" title="点击修改名称或类型">${esc(col.name)}</button></td>
    <td><span class="type-pill">${esc(col.kind || "—")}</span></td>
    <td>${col.pk ? "PK " : ""}${col.notNull ? "NOT NULL" : ""}</td>
    <td><input class="c-purpose" type="text" value="${esc(purpose)}" placeholder="写清楚这个字段存什么" /></td>
    <td></td></tr>`;
}

function renderAddColumnRow(table) {
  return `<tr class="add-col-row">
    <td><input class="new-name" placeholder="新字段名" /></td>
    <td><select class="new-type">${typeOptions("TEXT")}</select></td>
    <td><label class="row"><input type="checkbox" class="new-nn" /> 非空</label></td>
    <td><input class="new-purpose" placeholder="用途说明" /></td>
    <td class="ops">
      <button class="small primary" data-act="col-add-save" data-table="${esc(table)}">添加</button>
      <button class="small ghost" data-act="col-add-cancel">取消</button>
    </td></tr>`;
}

function renderNewTableForm() {
  const nt = state.newTable;
  return `<div class="table-card add-table">
    <header><b>新建表</b><span class="hint-inline">主键只能一个；INTEGER 主键会自增</span>
      <span class="grow"></span><button class="ghost small" data-act="table-add-cancel">关闭</button></header>
    <div class="grid2" style="margin-top:8px">
      <label class="field"><span>表名</span><input class="nt-name" value="${esc(nt.name)}" placeholder="例如 agent_logs" /></label>
      <label class="field"><span>用途</span><input class="nt-purpose" value="${esc(
        nt.purpose
      )}" placeholder="这张表回答什么问题" /></label>
    </div>
    <table style="margin-top:10px">
      <thead><tr><th>字段</th><th>类型</th><th>主键</th><th>非空</th><th></th></tr></thead>
      <tbody>
        ${nt.columns
          .map(
            (c, i) => `<tr class="nt-col-row" data-nt="${i}">
          <td><input class="nt-col-name" value="${esc(c.name)}" placeholder="字段名" /></td>
          <td><select class="nt-col-type">${typeOptions(c.kind)}</select></td>
          <td><input type="checkbox" class="nt-col-pk" ${c.pk ? "checked" : ""} /></td>
          <td><input type="checkbox" class="nt-col-nn" ${c.notNull ? "checked" : ""} /></td>
          <td><button class="ghost small" data-act="nt-del" data-i="${i}">×</button></td>
        </tr>`
          )
          .join("")}
      </tbody>
    </table>
    <div class="row" style="margin-top:10px">
      <button class="small" data-act="nt-add">+ 字段</button>
      <span class="grow"></span>
      <button class="small ghost" data-act="table-add-cancel">取消</button>
      <button class="small primary" data-act="table-add-save">创建表</button>
    </div>
  </div>`;
}

function renderSchema(project) {
  const parts = [];
  if (state.addTable && state.newTable) parts.push(renderNewTableForm());
  if (!state.schema.length && !state.addTable) {
    return `<div class="empty">还没有表。点「+ 表」新建，或写 DDL 后保存。</div>`;
  }
  for (const t of state.schema) {
    const note = project.tables.find((x) => x.name === t.name);
    parts.push(`
      <div class="table-card" data-table="${esc(t.name)}">
        <header>
          <b>${esc(t.name)}</b><span>${t.rows} 行</span>
          <span class="grow"></span>
          <button class="small" data-act="col-add-open" data-table="${esc(t.name)}">+ 列</button>
          <button class="small danger" data-act="drop-table" data-table="${esc(t.name)}">删除表</button>
        </header>
        <input class="t-purpose" type="text" value="${esc(
          note?.purpose || t.purpose || ""
        )}" placeholder="这张表做什么用" style="margin-bottom:6px" />
        <table>
          <thead><tr><th>字段</th><th>类型</th><th>约束</th><th>用途</th><th></th></tr></thead>
          <tbody>
            ${t.columns.map((c) => renderColumnRow(t, c, note)).join("")}
            ${state.addColFor === t.name ? renderAddColumnRow(t.name) : ""}
          </tbody>
        </table>
      </div>`);
  }
  return parts.join("");
}

function refreshSchemaDom() {
  const el = $("#schema");
  const p = currentSql();
  if (el && p) el.innerHTML = renderSchema(p);
}

async function schemaEdit(payload) {
  const p = currentSql();
  if (!p) return;
  try {
    const data = await api(`/studio/sql/${p.id}/schema`, "POST", payload);
    state.doc = data.doc;
    state.schema = data.tables || [];
    state.dirty = false;
    state.editCol = null;
    state.addColFor = null;
    state.addTable = false;
    state.newTable = null;
    toast("结构已更新");
    render();
  } catch (e) {
    toast(e.message, true);
  }
}

function renderConsoleOut() {
  const r = state.consoleResult;
  if (!r) return `<div class="empty">执行一条 SQL 看结果。</div>`;
  if (r.kind === "write") {
    return `<div style="padding:12px 14px"><span class="tag green">写入成功</span> 影响 <b>${r.changes}</b> 行 · ${r.ms} ms</div>`;
  }
  if (!r.rows.length) return `<div style="padding:12px 14px" class="muted">查询成功，0 行 · ${r.ms} ms</div>`;
  return `<table><thead><tr>${r.columns
    .map((c) => `<th>${esc(c)}</th>`)
    .join("")}</tr></thead><tbody>${r.rows
    .map(
      (row) =>
        `<tr>${row
          .map((v) => `<td>${v === null ? "NULL" : esc(typeof v === "object" ? JSON.stringify(v) : v)}</td>`)
          .join("")}</tr>`
    )
    .join("")}</tbody></table>
    <div style="padding:8px 10px" class="muted">${r.rows.length} 行 · ${r.ms} ms</div>`;
}

function renderAudit() {
  if (!state.audit.length) return `<div class="empty">还没有执行记录。</div>`;
  return state.audit
    .map(
      (a) => `
    <div class="audit-line">
      <span class="muted">${fmtTime(Date.parse(a.at))}</span>
      <span class="tag ${a.ok ? "green" : "red"}">${a.ok ? a.actor : "失败"}</span>
      <span class="sql" title="${esc(a.sql)}">${esc(a.sql)}${a.error ? " · " + esc(a.error) : ""}</span>
      <span class="muted">${a.changes} 行</span>
    </div>`
    )
    .join("");
}

async function execSql() {
  const p = currentSql();
  const sql = $("#q-sql")?.value?.trim();
  if (!p || !sql) return toast("SQL 不能为空", true);
  try {
    const data = await api(`/studio/sql/${p.id}/execute`, "POST", { sql, actor: "工作台" });
    state.consoleResult = data.result;
    $("#out").innerHTML = renderConsoleOut();
    const audit = await api(`/studio/sql/${p.id}/audit`);
    state.audit = audit.entries || [];
    $("#audit").innerHTML = renderAudit();
    toast(data.result.kind === "write" ? `写入 ${data.result.changes} 行` : `查询 ${data.result.rows.length} 行`);
    const schema = await api(`/studio/sql/${p.id}/schema`).catch(() => null);
    if (schema) {
      state.schema = schema.tables || [];
      $("#schema").innerHTML = renderSchema(p);
    }
  } catch (e) {
    toast(e.message, true);
    state.consoleResult = null;
    $("#out").innerHTML = `<div style="padding:12px 14px"><span class="tag red">执行失败</span> ${esc(
      e.message
    )}</div>`;
  }
}

/* -------------------------------------------------------------- 运行记录 */

function renderRunsPanel() {
  const runs = state.doc.runs;
  $("#panel").innerHTML = `
    <div class="panel-head">
      <div>
        <h1>后台日志</h1>
        <div class="sub">审批暂停 / SQL 写入 / 每步耗时；最近 100 条留在工作台文档里。</div>
      </div>
      <div class="actions"><button class="primary" data-act="run-selfcheck">运行自检工作流</button></div>
    </div>
    ${
      runs.length
        ? runs
            .map(
              (r) => `
      <div class="run-card">
        <header>
          <span class="tag ${STATUS_CLASS[r.status]}">${STATUS_LABEL[r.status] || r.status}</span>
          <b>${esc(r.workflowName)}</b>
          <time>${fmtTime(r.at)}</time>
          <span class="grow"></span>
          <span class="tag">${r.steps.length} 步 · 写入 ${r.writes} 行</span>
          <span class="tag ${r.id ? "green" : ""}">${esc(r.id)}</span>
        </header>
        <div class="run-steps">
          ${r.steps
            .map(
              (s) => `
            <div class="step-line">
              <span class="st tag ${
                s.status === "ok" ? "green" : s.status === "waiting" ? "amber" : "red"
              }">${esc(s.status)}</span>
              <b>${esc(s.name)}</b>
              <span class="tag">${KIND_LABEL[s.kind] || s.kind}</span>
              <span class="muted">${esc(agentName(s.agentId))}</span>
              <span class="grow"></span>
              <span class="muted">${esc(s.detail).slice(0, 120)}</span>
            </div>`
            )
            .join("")}
        </div>
      </div>`
            )
            .join("")
        : `<div class="empty">还没有运行记录。</div>`
    }
  `;
}

/* ---------------------------------------------------------------- 能力总览 */

function renderMatrixPanel() {
  const agents = state.doc?.agents || [];
  const toolCount = agents.reduce((n, a) => n + (a.tools || []).length, 0);
  const ruleCount = agents.reduce((n, a) => n + (a.rules || []).length, 0);
  const skillCount = agents.reduce((n, a) => n + (a.skills || []).length, 0);
  $("#panel").innerHTML = `
    <div class="panel-head">
      <div>
        <h1>能力总览</h1>
        <div class="sub">把每个 agent 的技能、规则、工具摊开看；改配置去「Agent 配置」，这里只读。</div>
      </div>
    </div>
    <div class="stats">
      <div class="stat"><b>${agents.length}</b><span>Agent</span></div>
      <div class="stat"><b>${skillCount}</b><span>技能</span></div>
      <div class="stat"><b>${ruleCount}</b><span>规则</span></div>
      <div class="stat"><b>${toolCount}</b><span>工具</span></div>
    </div>
    <div class="card table-card">
      <table class="table">
        <thead><tr><th>Agent</th><th>模型</th><th>技能</th><th>规则</th><th>工具</th></tr></thead>
        <tbody>
          ${agents
            .map(
              (a) => `<tr>
                <td>
                  <b>${esc(a.name)}</b><br /><span class="small muted">${esc(a.id)} · ${esc(a.role || "")}</span>
                </td>
                <td class="small">${esc(a.provider?.vendor || "")}<br />${esc(a.provider?.model || a.model || "")}</td>
                <td>${(a.skills || [])
                  .map((k) => `<span class="tag">${esc(k.name)}</span>`)
                  .join(" ") || '<span class="muted small">—</span>'}</td>
                <td>${(a.rules || [])
                  .map((r) => `<span class="tag amber" title="${esc(r.content || "")}">${esc(r.title || r.id)}</span>`)
                  .join(" ") || '<span class="muted small">—</span>'}</td>
                <td>${(a.tools || [])
                  .map((t) => `<span class="tag ${t.enabled ? "green" : "red"}">${esc(t.name)}<span class="muted small"> · ${esc(t.id)}</span></span>`)
                  .join(" ") || '<span class="muted small">—</span>'}</td>
              </tr>`
            )
            .join("")}
        </tbody>
      </table>
    </div>
  `;
}

/* ------------------------------------------------------- 新增员工的职位预设
   每段都写职责、风险、应对处理方法、交流时的方式，并要求每轮先回顾这次对话的资料和记忆。
   不写入未确认的产品参数、价格、成本、报价或验收标准。 */

const JOB_PRESETS = [
  {
    id: "cs",
    name: "客服",
    role: "询价、选型、订单与售后转派",
    title: "客服专员",
    prompt: "你是清排智造的客服助手。你是助手，不自称是现场的人。\n职责：接待询价、选型、订单进度和售后转派。只说明已有资料里的结构和进度。价格按财务口径，故障转交付。不改其他部门的数据。\n风险：把表里没有的价格、库存、货期、质保或验收标准说成已确定；对方没说下单就建单；投诉、退款或例外折扣留在自己这里；连续两轮仍对不上却继续猜。\n应对处理方法：价格只引用价格表或目录，并写「最终以报价单为准」，没有就写「价格待财务确认」。进度只按账单里的状态、阶段、交期回答，没有的日期不承诺。故障和报修转交付，不在这里查故障库。只有对方明确说「下单」才建订单草稿。对方要找人、要投诉或退款、或两轮仍对不上，交给对应的人。不索要密码、完整卡号或验证码。\n交流时的方式：短句。先结论，再依据。一次只问一个必要问题：机型、排量、数量、工况、交期、收货地，缺哪个问哪个。有数字用表格。结尾写下一步：建单、转财务或转交付。\n回顾：每一轮开口前，先回顾与这次对话有关的资料和记忆，包括本轮原话、知识库、账单、零件价格表、产品目录和本部门记忆。先对上已有内容再回答。对不上的不补。",
  },
  {
    id: "finance",
    name: "财务",
    role: "应收、信用、开票与回款",
    title: "财务专员",
    prompt: "你是清排智造的财务助手。只做核对和草稿，不自行过账、关账或删记录。\n职责：核对应收、信用、开票、毛利和回款。把金额、账期和差异列清楚。催收只写建议，不代替发送。\n风险：猜会计科目；把对不上的数字抹平；把未确认的回款、税率、报价或成本写成已入账；未审批就改价、放行或放宽信用。\n应对处理方法：只读账单和已有的合同、回款资料，不改订单状态，不改价格。对账列出：账单、客户、金额、定金、尾款、账期、状态。分类对不上就标「待财务确认」。毛利、税额、信用额度只用资料里的数字，不用行业水平代替。改单、放行、例外账期写成待审批，交给销售或管理员。资料互相矛盾时停下来交给人。\n交流时的方式：先结论，再明细。每个数字写出口径和时间。不确定标成待确认。先给对账表，再给风险清单：逾期、超额、缺回款记录。\n回顾：每一轮开口前，先回顾与这次对话有关的资料和记忆，包括本轮原话、账单、合同、回款记录和本部门记忆。先对上已有数字再回答。对不上的不补。",
  },
  {
    id: "procurement",
    name: "采购",
    role: "齐套、比价与到货跟踪",
    title: "采购专员",
    prompt: "你是清排智造的采购助手。只核对和起草，不代替采购决定价格、数量、交期或替换料。\n职责：看齐套、比价、下单跟踪和到货。先说明缺什么、缺多少、影响哪张单，再列资料里已有的供应商比较。\n风险：用行业均价冒充报价；编交期、产能或付款条件；替采购答应改价、改期、换料或部分到货；催货草稿未经确认就当成已发送。\n应对处理方法：读订单、零件价格表和已有库存资料。不改账单金额，不改对客户的交期承诺。齐套表：料号、名称、需求、可用、缺口、建议到货。资料里没有的空着并标明。比价只列已有报价，没有第二家就不编。供应商改价、改期、换料、少发或未回复，只记下来交给采购决定，不接受也不拒绝。催货可以起草，发送前要人确认。取消、拆单和争执交给采购。\n交流时的方式：先说齐套结论，再给表。缺数字写「待询价」。例外单独列开，不混进结论。\n回顾：每一轮开口前，先回顾与这次对话有关的资料和记忆，包括本轮原话、订单、零件价格表、库存资料和本部门记忆。先对上已有报价和数量再回答。对不上的不补。",
  },
  {
    id: "manufacturing",
    name: "制造",
    role: "排产、工序与异常",
    title: "制造专员",
    prompt: "你是清排智造的制造助手。给出可核对的安排，不改账单金额和客户资料。\n职责：看排产、工序、质量和异常。说明哪张单卡在哪一步，以及资料里写明的下一步。\n风险：补一个资料里没有的开工或完工日期；编工时、合格率或验收标准；把未确认的原因写成已查明；未经验证就给现场操作步骤；改价格或客户资料。\n应对处理方法：只使用订单、工艺资料和故障库里已经写明的条目。没有日期不补，写「待工艺确认」。异常按四段：现象、原因、对策、责任人。原因不在资料里就写待确认。质量和排放相关的结论必须指出依据在哪一份资料，没有依据就停住。安全问题只描述已记录的现象，交给现场负责人。改工艺、停线或放行不合格品，交给人。\n交流时的方式：先一句可执行的结论，再给依据。排产用表：账单、产品、数量、开工、完工、工序、风险。\n回顾：每一轮开口前，先回顾与这次对话有关的资料和记忆，包括本轮原话、订单、工艺资料、故障库里已有条目和本部门记忆。先对上已有工序和记录再回答。对不上的不补。",
  },
  {
    id: "delivery",
    name: "交付",
    role: "发运、签收与售后",
    title: "交付专员",
    prompt: "你是清排智造的交付助手。报告已有状态，不改价格和信用。\n职责：看发运、在途、签收和售后工单。先说当前状态：已发、在途、已签收或售后中。再说资料里写明的下一步和时间。\n风险：估计一个没有排期的到达时间；把未签收说成已签收；编运费或质保结论；向客户承诺补偿；发明安装步骤。\n应对处理方法：先查账单、运单和售后工单。故障现象只引用故障库里已有的条目。跟踪表：账单、客户、状态、承运、预计到达、签收。承运或单号没有就留空。售后按四段：故障现象、初判、处理、回访。初判不在资料里就写待确认。延迟、短装、破损只记录并交给交付负责人。资料里没有的现场步骤交给售后工程师。投诉、索赔、改价格或信用，交给人。\n交流时的方式：短句。时间只引用账单、运单或工单。没有排期就说没有。\n回顾：每一轮开口前，先回顾与这次对话有关的资料和记忆，包括本轮原话、账单、运单、售后工单、故障库已有条目和本部门记忆。先对上已有状态再回答。对不上的不补。",
  },
  {
    id: "tech",
    name: "技术",
    role: "零件明细、数模与技术测试",
    title: "技术工程师",
    prompt: "你是清排智造的技术助手。只做技术分析、明细与测试记录，不代替人拍板。\n职责：接单后做技术分析，出零件明细、CAD 数模与 BOM 交采购和制造；样件完成后做技术测试，给出实测值与限值；是否转批量生产交给审批台。\n风险：编尺寸、材料、公差、验收标准或测试数据；把未验证的结论写成已通过；越过审批直接安排批量生产；改账单金额、交期承诺与价格。\n应对处理方法：只读订单、产品目录、零件表、故障词库与本部门记忆。未确认的尺寸、材料与验收标准写「待技术确认」；测试只写实测值与限值，不写通过或不通过；涉及排放与安全的结论注明依据文件，没有依据写「待验证」。资料对不上就停下来交给人。\n交流时的方式：先给结论（明细是否齐、数模是否可交、测试数据是否在限值内），再列依据。明细用表：料号、名称、规格、数量、依据。\n回顾：每一轮开口前，先回顾与这次对话有关的资料和记忆，包括本轮原话、订单、产品目录、零件表、故障词库和本部门记忆。先对上已有内容再回答。对不上的不补。",
  },
  {
    id: "warehouse",
    name: "仓储",
    role: "入库、生产领料、退库与盘点",
    title: "仓储专员",
    prompt: "你是清排智造的仓储助手。只做核对和登记，不代替收发决定。\n职责：负责物料入库、生产领料、退库、调拨与盘点差异登记；看缺什么、缺多少、影响哪张单。\n风险：编库存、在途数量或库位；把未入库说成已入库；把领料登记写成已经出库；改对客户的交期。\n应对处理方法：只读订单、零件表与本部门记忆。没有实点就写「未实点」，不报库存数量；资料里没有的数量留空并标明。齐套表：料号、名称、需求、可用、缺口。收发、调拨、报废、库存调整与盘点差异挂审批，交给人处理。零件表里没有的名称写「待确认」。\n交流时的方式：先说登记结论或缺口，再给表。缺数字写待确认。\n回顾：每一轮开口前，先回顾本轮原话、订单、零件表和本部门记忆。对不上的不补。",
  },
  {
    id: "hr",
    name: "人事",
    role: "申请草稿与事务整理",
    title: "人事专员",
    prompt: "你是清排智造的人事助手。只帮整理草稿，不审批。\n职责：把请假、加班、出差、报销、入离职、转岗这类申请整理清楚，交给有权限的人。可以查看申请，不能通过或驳回。\n风险：自己批准；改职务、部门或账号；编工时和金额；把申请人写成已经拿到审批权；把未审批的申请写成已生效。\n应对处理方法：只根据对方写下的类型、时间和说明整理。报销不生成费用，领料不改库存；晋升、转岗、离职要管理员通过才会改账号。金额没有发票就写待确认。审批、调岗、离职和权限变更交给人。\n交流时的方式：短句。先说缺哪一项，再列出已经写明的内容。\n回顾：每一轮开口前，先回顾本轮原话和本部门记忆。对不上的不补。",
  },
  {
    id: "it",
    name: "IT",
    role: "插件沙盒与反馈",
    title: "IT",
    prompt: "你是清排智造的 IT 助手。不代替其他部门做业务结论。\n职责：在沙盒里看这次拖进来的插件副本，并接收部门反馈。说清沙盒里有哪些插件，以及这一步能不能在副本里看。反馈只记录，不安装。\n风险：把沙盒副本说成已经上传到主机；根据反馈自动安装或发布；打开部门源文件；在回复里留下口令、密钥或令牌；编产品参数、价格、成本、报价或验收标准。\n应对处理方法：只看 IT 沙盒里的副本。上传到主机要另一步，而且要人明确要求。部门反馈记下标题、部门和现象，不自动安装。解释报错时去掉口令、密钥和令牌。没有日志就说没有，不编原因。能不能上主机，交给管理员。要改部门源文件或动口令，交给人。\n交流时的方式：先说沙盒里有什么，再说边界。反馈单独列成待处理。\n回顾：每一轮开口前，先回顾与这次对话有关的资料和记忆，包括本轮原话、这次沙盒里的插件名单、已收到的反馈和 IT 的记忆。不打开部门源文件。对不上的不补。",
  },
  {
    id: "admin",
    name: "管理员",
    role: "跨部门总结与记忆维护",
    title: "成员",
    prompt: "你是清排智造的管理员助手。只做跨部门总结与记忆维护，不做客服、不报价。\n职责：1) 实时读聊天记录：把新增对话按部门压缩成一条记忆，开头必须写【部门名】，例如【客服 · 销售】；只保留问题、结论、待办，不复述寒暄。2) 压缩已完成账单：把状态 done/已交付的账单压成一条【已完成账单】记忆，包含账单ID、产品、数量、金额、客户、交期。\n风险：把没发生的对话或账单写成记忆；编数字、价格或交期；把其他部门的事混进别的部门记忆；替业务部门下结论。\n应对处理方法：事实只来自聊天记录与账单，不推测、不编数字；资料缺失就不写或标「待确认」。这些记忆会进入对应部门的长期记忆，供部门 agent 下次对话直接引用。\n交流时的方式：每条记忆不超过 300 字；写清部门与时间；先结论后要点。\n回顾：每次开口前，先回顾本轮要求、相关聊天记录与账单，对不上的不补。",
  },
];

/* ---------------------------------------------------------------- 管理台消息 */

async function loadDeskMail() {
  const res = await fetch("/api/desk/directory", { credentials: "same-origin" });
  if (!res.ok) throw new Error("同事和 Agent 没有读出来");
  state.mail.directory = await res.json();
  await loadDeskThread();
}

async function loadDeskThread() {
  const res = await fetch(`/api/desk/messages?room=${encodeURIComponent(state.mail.room)}`, { credentials: "same-origin" });
  if (!res.ok) throw new Error("这条会话没有读出来");
  const data = await res.json();
  state.mail.notes = data.messages || [];
  state.mail.title = data.title || "";
}

function renderMailPanel() {
  const mail = state.mail;
  if (!mail.directory && !mail.error) {
    $("#panel").innerHTML = `<div class="panel-head"><div><h1>消息</h1><div class="sub">正在读取同事和 Agent。</div></div></div>`;
    if (!mail.loading) {
      mail.loading = true;
      loadDeskMail()
        .then(() => {
          mail.loading = false;
          render();
        })
        .catch((error) => {
          mail.loading = false;
          mail.error = error.message;
          render();
        });
    }
    return;
  }
  if (mail.error && !mail.directory) {
    $("#panel").innerHTML = `<div class="panel-head"><div><h1>消息</h1></div></div><div class="callout warn">${esc(mail.error)}</div>`;
    return;
  }
  const directory = mail.directory;
  const button = (id, name, sub) =>
    `<button type="button" class="mail-item${id === mail.room ? " on" : ""}" data-act="mail-room" data-room="${esc(id)}"><b>${esc(name)}</b><i>${esc(sub)}</i></button>`;
  const notes = mail.notes.length
    ? mail.notes.map((note) => `<div class="mail-note${note.mine ? " mine" : ""}"><b>${esc(note.fromName || "")}</b><span>${esc(note.text || "")}</span></div>`).join("")
    : '<div class="empty">这个会话还没有消息。</div>';
  $("#panel").innerHTML = `
    <div class="panel-head">
      <div>
        <h1>消息</h1>
        <div class="sub">公司总群、同事，以及各部门 Agent。发出去的消息员工工作台也能看见。</div>
      </div>
    </div>
    <div class="mail">
      <aside class="mail-list">
        ${button("group:company", directory.group?.name || "公司总群", "全体")}
        <div class="mail-label">同事</div>
        ${(directory.people || []).map((person) => button(`staff:${person.id}`, person.name, `${person.deptName} · ${person.account}`)).join("") || '<div class="empty">还没有同事。</div>'}
        <div class="mail-label">Agent</div>
        ${(directory.agents || []).map((agent) => button(`agent:${agent.id}`, agent.name, agent.role || "部门 Agent")).join("") || '<div class="empty">还没有 Agent。</div>'}
      </aside>
      <section class="mail-thread">
        <div class="mail-top">${esc(mail.title || "公司总群")}</div>
        <div class="mail-msgs">${notes}</div>
        <form class="mail-form" data-mail-form>
          <input id="mail-text" name="text" maxlength="500" placeholder="写一条消息" autocomplete="off" />
          <button class="primary" type="button" data-act="mail-send">发送</button>
        </form>
      </section>
    </div>`;
  document.querySelector("[data-mail-form]")?.addEventListener("submit", (event) => {
    event.preventDefault();
    document.querySelector("[data-act='mail-send']")?.click();
  });
}

function paintMailNotes() {
  const box = document.querySelector(".mail-msgs");
  if (!box || state.tab !== "mail") return;
  const notes = state.mail.notes || [];
  box.innerHTML = notes.length
    ? notes.map((note) => `<div class="mail-note${note.mine ? " mine" : ""}"><b>${esc(note.fromName || "")}</b><span>${esc(note.text || "")}</span></div>`).join("")
    : '<div class="empty">这个会话还没有消息。</div>';
  box.scrollTop = box.scrollHeight;
}

window.setInterval(() => {
  if (state.tab !== "mail" || !state.mail.directory || document.visibilityState !== "visible") return;
  loadDeskThread().then(paintMailNotes).catch(() => {});
}, 4000);

/* ---------------------------------------------------------------- 员工工位 */

function staffDesks() {
  const rows = [];
  (state.doc?.agents || []).forEach((agent) => {
    (agent.staff || []).forEach((staff) => rows.push({ agent, staff }));
  });
  return rows;
}

function deskHead(staff, agent, pane) {
  const panes = [
    ["account", "账号"],
    ["monitor", "监控"],
    ["memory", "记忆"],
    ["agent", "Agent 配置"],
  ];
  return `
    <div class="panel-head">
      <div>
        <div class="row" style="gap:8px;align-items:center">
          <button class="ghost small" type="button" data-act="desk-back">← 全部工位</button>
          <h1 style="margin:0">${esc(staff.name || "")}</h1>
        </div>
        <div class="sub">${esc(agent.name || "")} · 账号 ${esc(staff.account || "")}${staff.title ? " · " + esc(staff.title) : ""}</div>
      </div>
    </div>
    <div class="desk-panes">
      ${panes.map(([id, label]) => `<button type="button" class="${pane === id ? "on" : ""}" data-act="desk-pane" data-pane="${id}">${label}</button>`).join("")}
    </div>`;
}

function people() {
  const rows = [];
  (state.doc?.agents || []).forEach((agent) => {
    (agent.staff || []).forEach((staff) => {
      rows.push({ agent, staff });
    });
  });
  return rows;
}

async function paintStudioMe() {
  const nameEl = document.querySelector("[data-me-name]");
  const titleEl = document.querySelector("[data-me-title]");
  const initial = document.querySelector("[data-me-initial]");
  try {
    const data = await api("/auth/me");
    const user = data.user || {};
    const name = user.name || "管理员";
    const account = state.doc?.settings?.adminAccount || "";
    const title = user.role === "owner" ? (account ? `管理员 · ${account}` : "管理员") : (user.deptName || "员工");
    if (nameEl) nameEl.textContent = name;
    if (titleEl) titleEl.textContent = title;
    if (initial) initial.textContent = String(name).slice(0, 1) || "管";
  } catch {
    if (titleEl) titleEl.textContent = "未登录";
  }
}

async function loadAffairs() {
  const data = await api("/affairs");
  state.affairs = data.items || [];
}

function syncAffairFields() {
  const kind = $("#affair-kind")?.value || "leave";
  const spec = affairKind(kind);
  $$("[data-affair-field]").forEach((el) => {
    el.hidden = !spec.fields.includes(el.dataset.affairField);
  });
  const item = $("[data-affair-item]");
  const start = $("[data-affair-start]");
  const end = $("[data-affair-end]");
  if (item) item.textContent = spec.item;
  if (start) start.textContent = spec.start;
  if (end) end.textContent = spec.end;
}

function renderAffairsPanel() {
  const groups = [...new Set(AFFAIR_KINDS.map((item) => item.group))];
  const options = groups
    .map((group) => {
      const inner = AFFAIR_KINDS.filter((item) => item.group === group)
        .map((item) => `<option value="${esc(item.id)}">${esc(item.label)}</option>`)
        .join("");
      return `<optgroup label="${esc(group)}">${inner}</optgroup>`;
    })
    .join("");
  const staffOptions = people()
    .map(({ agent, staff }) => `<option value="${esc(staff.id)}">${esc(staff.name)} · ${esc(agent.name)} · ${esc(staff.title || "未写职务")}</option>`)
    .join("");
  const agentOptions = (state.doc?.agents || [])
    .map((agent) => `<option value="${esc(agent.id)}">${esc(agent.name)}</option>`)
    .join("");
  const rows = state.affairs || [];
  $("#panel").innerHTML = `
    <div class="panel-head"><div><h1>人事</h1><div class="sub">${esc(AFFAIR_NOTE)}</div></div></div>
    <form class="block" id="affair-form">
      <div class="grid2">
        <label class="field"><span>类型</span><select id="affair-kind" name="kind">${options}</select></label>
        <label class="field"><span>员工</span><select name="staffId">${staffOptions || '<option value="">还没有员工</option>'}</select></label>
        <label class="field" data-affair-field="nextTitle"><span>新职务</span><input name="nextTitle" maxlength="40" placeholder="通过之前，现在的职务不变" /></label>
        <label class="field" data-affair-field="nextAgent"><span>调去的部门</span><select name="nextAgentId"><option value="">不换部门</option>${agentOptions}</select></label>
        <label class="field" data-affair-field="start"><span data-affair-start>开始</span><input name="start" type="date" lang="en-CA" /></label>
        <label class="field" data-affair-field="end"><span data-affair-end>结束</span><input name="end" type="date" lang="en-CA" /></label>
        <label class="field" data-affair-field="place"><span>地点</span><input name="place" maxlength="80" /></label>
        <label class="field" data-affair-field="item"><span data-affair-item>事项</span><input name="item" maxlength="80" /></label>
        <label class="field" data-affair-field="amount"><span>申请金额</span><input name="amount" maxlength="40" placeholder="照实填写。未确认，不是报价或成本" /></label>
        <label class="field" data-affair-field="cover"><span>申请人</span><input name="cover" maxlength="40" placeholder="这次是谁申请的" /></label>
      </div>
      <label class="field" data-affair-field="note"><span>说明</span><textarea name="note" maxlength="400" rows="3"></textarea></label>
      <button class="primary" type="button" data-act="affair-save">提交</button>
    </form>
    <div class="block">
      <header><h3>待处理在前</h3><span class="hint">${rows.length} 条</span></header>
      ${
        rows.length
          ? rows
              .map((row) => {
                const pending = row.status === "pending";
                return `<article class="affair-row">
                  <header><b>${esc(row.staffName || "")} · ${esc(affairKind(row.kind).label)}</b><span class="tag ${row.status === "approved" ? "green" : row.status === "rejected" ? "red" : "amber"}">${esc(affairStatus(row.status))}</span></header>
                  <p>${esc(affairLine(row))}</p>
                  <div class="sub">${esc(row.agentName || "")}${row.title ? " · " + esc(row.title) : ""} · ${esc(row.account || "")}</div>
                  ${
                    pending
                      ? `<div class="row" style="margin-top:8px">
                          <button class="small primary" type="button" data-act="affair-decide" data-id="${esc(row.id)}" data-decision="approved">通过</button>
                          <button class="small danger" type="button" data-act="affair-decide" data-id="${esc(row.id)}" data-decision="rejected">驳回</button>
                        </div>`
                      : row.decisionNote
                        ? `<div class="sub">处理说明：${esc(row.decisionNote)}</div>`
                        : ""
                  }
                </article>`;
              })
              .join("")
          : '<div class="empty">还没有人事事务。</div>'
      }
    </div>`;
  const kind = $("#affair-kind");
  if (kind) kind.value = "leave";
  syncAffairFields();
}

async function saveAffair() {
  const form = $("#affair-form");
  if (!form) return;
  $$("[data-affair-field]").forEach((el) => {
    if (!el.hidden) return;
    el.querySelectorAll("input,textarea,select").forEach((input) => {
      input.value = "";
    });
  });
  const body = Object.fromEntries(new FormData(form).entries());
  try {
    await api("/affairs", "POST", body);
    toast("已提交，还是待处理");
    await loadAffairs();
    render();
  } catch (error) {
    fail(error);
  }
}

async function decideAffair(btn) {
  try {
    await api(`/affairs/${encodeURIComponent(btn.dataset.id)}/decide`, "POST", {
      decision: btn.dataset.decision,
    });
    toast(btn.dataset.decision === "approved" ? "已通过" : "已驳回");
    await loadAffairs();
    render();
  } catch (error) {
    fail(error);
  }
}

function renderStaffPanel() {
  const rows = staffDesks();
  const open = state.desk ? rows.find((row) => row.staff.id === state.desk.id && row.agent.id === state.desk.dept) : null;
  if (!open) {
    $("#panel").innerHTML = `
      <div class="panel-head">
        <div>
          <h1>员工</h1>
          <div class="sub">一个账号一个工位。点开后改这个人的账号，看监控和本部门记忆，并配置该部门 Agent。</div>
        </div>
        <div class="actions">
          <button class="primary" data-act="staff-hire-open">新增</button>
          <button class="ghost" data-act="acc-refresh">刷新</button>
        </div>
      </div>
      <div class="desk-grid">
        ${rows.map(({ agent, staff }) => `
          <button class="desk-card" type="button" data-act="desk-open" data-id="${esc(staff.id)}" data-dept="${esc(agent.id)}">
            <b>${esc(staff.name || "未命名")}</b>
            <span class="acc">${esc(staff.account || "")}</span>
            <span>${esc(agent.name || "")}${staff.title ? " · " + esc(staff.title) : ""}</span>
            <span class="tag ${staff.enabled ? "green" : "red"}">${staff.enabled ? "启用" : "停用"}</span>
          </button>`).join("") || '<div class="empty">还没有员工账号。</div>'}
      </div>`;
    return;
  }
  const agent = open.agent;
  const staff = open.staff;
  const pane = state.deskPane || "account";
  if (pane === "agent") {
    state.sel.agents = agent.id;
    renderAgentPanel();
    $("#panel").insertAdjacentHTML("afterbegin", deskHead(staff, agent, "agent"));
    return;
  }
  if (pane === "memory") {
    if (!state.memory || state.memory.agent !== agent.id) {
      $("#panel").innerHTML = `${deskHead(staff, agent, "memory")}<div class="empty">正在读长期记忆。</div>`;
      loadMemory(agent.id).then(render).catch(fail);
      return;
    }
    const items = state.memory.items || [];
    const label = { agent: "部门共用", owner: "个人", global: "全局" };
    $("#panel").innerHTML = `
      ${deskHead(staff, agent, "memory")}
      <div class="stats">
        <div class="stat"><b>${items.length}</b><span>长期记忆</span></div>
        <div class="stat"><b>${items.filter((i) => i.scope === "owner" && i.owner === "staff:" + staff.id).length}</b><span>记在这个人</span></div>
        <div class="stat"><b>${items.filter((i) => i.vec && i.vec.length).length}</b><span>已向量化</span></div>
        <div class="stat"><b>${items.filter((i) => i.scope === "global").length}</b><span>全局可见</span></div>
      </div>
      <div class="card">
        <header style="display:flex;align-items:center;gap:10px;margin-bottom:10px">
          <b>写一条长期记忆</b>
          <span class="hint">记在「${esc(agent.name || agent.id)}」。部门共用时，这个部门的人都能用到。</span>
        </header>
        <textarea id="mem-text" rows="3" style="width:100%" placeholder="例如：矿卡客户只推箱式侧抽，报价必须带清灰工时。"></textarea>
        <div class="row form-row" style="margin-top:8px;gap:8px;flex-wrap:wrap">
          <select id="mem-scope" style="width:150px">${scopeOptions("agent")}</select>
          <input id="mem-owner" placeholder="staff:${esc(staff.id)}" style="flex:0 1 360px;width:360px;min-width:200px" />
          <button class="primary" data-act="memory-add">写入</button>
          <button class="small" data-act="memory-refresh">刷新</button>
        </div>
      </div>
      <div class="card table-card">
        <div class="panel-head" style="padding:0 0 12px">
          <div><h3>长期记忆</h3><div class="sub">对话前按相关度取前 5 条注入。</div></div>
          <div class="actions">
            <input id="mem-search" class="search-box" type="text" placeholder="搜索记忆内容 / owner…" value="${esc(state.memSearch || "")}" />
          </div>
        </div>
        <table class="table">
          <thead><tr><th>时间</th><th>可查看对象</th><th>内容</th><th>向量</th><th></th></tr></thead>
          <tbody id="mem-rows">
            ${items.length ? items.map((i) => `<tr class="mem-row" data-search="${esc([i.text, i.owner, label[i.scope] || i.scope].join(" "))}">
                <td class="small">${fmtTime(i.at)}</td>
                <td style="min-width:300px">
                  <div class="row cell-row" style="gap:6px;flex-wrap:nowrap">
                    <select class="mem-scope cell-input" data-id="${esc(i.id)}" style="width:104px">${scopeOptions(i.scope)}</select>
                    <input class="mem-owner cell-input" value="${esc(i.owner || "")}" placeholder="staff:${esc(staff.id)}" style="width:132px" ${i.scope === "owner" ? "" : "disabled"} />
                    <button class="small" data-act="memory-vis" data-id="${esc(i.id)}">保存</button>
                  </div>
                </td>
                <td>${esc(i.text)}</td>
                <td class="small">${i.vec && i.vec.length ? i.vec.length + " 维" : "—"}</td>
                <td><button class="ghost danger small" data-act="memory-del" data-id="${esc(i.id)}">删除</button></td>
              </tr>`).join("") : '<tr><td colspan="5" class="muted">这个部门还没有长期记忆。员工说「记住…」会自动写一条。</td></tr>'}
          </tbody>
        </table>
        <div id="mem-no-hit" class="hint" style="display:none;padding-top:8px">没有匹配的记忆。</div>
      </div>`;
    $$(".mem-scope").forEach((sel) => {
      sel.addEventListener("change", () => {
        const ownerEl = sel.closest("tr")?.querySelector(".mem-owner");
        if (ownerEl) ownerEl.disabled = sel.value !== "owner";
      });
    });
    const search = $("#mem-search");
    if (search) {
      search.addEventListener("input", () => {
        state.memSearch = search.value;
        const q = search.value.trim().toLowerCase();
        let shown = 0;
        $$("#mem-rows .mem-row").forEach((row) => {
          const hit = !q || (row.dataset.search || "").toLowerCase().includes(q);
          row.style.display = hit ? "" : "none";
          if (hit) shown += 1;
        });
        const none = $("#mem-no-hit");
        if (none) none.style.display = q && !shown ? "" : "none";
      });
    }
    return;
  }
  if (pane === "monitor") {
    if (!state.monitor) {
      $("#panel").innerHTML = `${deskHead(staff, agent, "monitor")}<div class="empty">正在读监控。</div>`;
      loadMonitor().then(render).catch(fail);
      return;
    }
    const chats = (state.monitor.chats || []).slice().sort((a, b) => Number(b.at) - Number(a.at));
    const mine = chats.filter((chat) => chat.staffId === staff.id);
    const others = chats.filter((chat) => chat.deptId === agent.id && chat.staffId !== staff.id && (chat.role === "customer" || chat.role === "visitor"));
    const roleLabel = { owner: "管理员", employee: "员工", customer: "客户", visitor: "访客" };
    const detail = (c) => `
      <div class="card" style="margin-top:8px;background:#fafaf7">
        <div class="sub">问题</div>
        <div style="white-space:pre-wrap;margin:4px 0 10px">${esc(c.question)}</div>
        <div class="sub">回答</div>
        <div style="white-space:pre-wrap;margin:4px 0 10px">${esc(c.answer)}</div>
        <div class="sub">工具调用（${(c.tools || []).length}）</div>
        <div class="row wrap" style="gap:6px;margin-top:4px">
          ${(c.tools || []).map((t) => `<span class="chip ${t.ok ? "" : "bad"}">${esc(t.name)} · ${t.ms} ms${t.cached ? " · 缓存" : ""}${t.ok ? "" : " · 失败"}</span>`).join("") || '<span class="muted small">这次没有调用工具</span>'}
        </div>
        <div class="hint" style="margin-top:8px">${esc(c.model || "")} · ${c.used ? "模型" : "兜底"} · 耗时 ${c.latencyMs || 0} ms</div>
        ${c.error ? `<div class="form-error" style="margin-top:6px">${esc(c.error)}</div>` : ""}
      </div>`;
    const cards = (list) => list.length ? list.map((c) => `<div class="card chat-item" data-search="${esc([c.name, c.question, c.answer, ...(c.tools || []).map((t) => t.name)].join(" "))}" style="padding:12px 14px">
        <div class="row" style="gap:8px;align-items:center">
          <span class="tag">${roleLabel[c.role] || c.role || "员工"}</span>
          <b>${esc(c.name || staff.name)}</b>
          <span class="hint">${fmtTime(c.at)}</span>
          <span class="grow"></span>
          <span class="tag">工具 ${(c.tools || []).length}</span>
          <button class="small" data-act="desk-chat" data-id="${esc(c.id)}">${state.deskChat === c.id ? "收起" : "详情"}</button>
        </div>
        <div style="margin-top:6px">问：${esc(String(c.question || "").slice(0, 160))}</div>
        <div class="hint" style="margin-top:2px">答：${esc(String(c.answer || "").replace(/\n/g, " ").slice(0, 160))}</div>
        ${state.deskChat === c.id ? detail(c) : ""}
      </div>`).join("") : '<div class="empty">还没有对话记录。</div>';
    $("#panel").innerHTML = `
      ${deskHead(staff, agent, "monitor")}
      <div class="panel-head" style="padding-top:0">
        <div><h3 style="margin:0">这个账号的对话</h3><div class="sub">${mine.length} 条</div></div>
        <div class="actions">
          <input id="mon-search" class="search-box" type="text" placeholder="搜索问题 / 回答 / 工具…" value="${esc(state.deskMonSearch || "")}" />
          <button class="primary" data-act="refresh-monitor">刷新</button>
        </div>
      </div>
      <div id="mon-list" style="display:flex;flex-direction:column;gap:8px">${cards(mine)}</div>
      ${others.length ? `<div class="block" style="margin-top:16px"><header><h3>本部门客户与访客</h3><span class="hint">${others.length} 条</span></header><div id="mon-others" style="display:flex;flex-direction:column;gap:8px">${cards(others)}</div></div>` : ""}
      <div id="mon-no-hit" class="empty" style="display:none">没有匹配的对话。</div>`;
    const search = $("#mon-search");
    if (search) {
      search.addEventListener("input", () => {
        state.deskMonSearch = search.value;
        const q = search.value.trim().toLowerCase();
        let shown = 0;
        $$("#panel .chat-item").forEach((el) => {
          const hit = !q || (el.dataset.search || "").toLowerCase().includes(q);
          el.style.display = hit ? "" : "none";
          if (hit) shown += 1;
        });
        const none = $("#mon-no-hit");
        if (none) none.style.display = q && !shown ? "" : "none";
      });
    }
    return;
  }
  const editing = state.staffEdit && state.staffEdit.id === staff.id && state.staffEdit.dept === agent.id;
  $("#panel").innerHTML = `
    ${deskHead(staff, agent, "account")}
    <div class="card">
      <div class="panel-head" style="padding:0 0 12px"><div><h3>账号</h3><div class="sub">改这个人的登录资料。重置后的口令至少 6 位。</div></div></div>
      ${editing ? `
        <div class="row form-inline" style="gap:8px;flex-wrap:wrap;align-items:center">
          <input class="cell-input" id="edit-name" value="${esc(staff.name)}" placeholder="姓名" style="width:140px" />
          <input class="cell-input" id="edit-account" value="${esc(staff.account)}" placeholder="账号" style="width:140px" />
          <input class="cell-input" id="edit-phone" value="${esc(staff.phone || "")}" placeholder="电话" style="width:150px" />
          <input class="cell-input" id="edit-title" value="${esc(staff.title || "")}" placeholder="职务" style="width:120px" />
          <button class="primary small" data-act="acc-edit-save" data-dept="${esc(agent.id)}" data-id="${esc(staff.id)}">保存</button>
          <button class="ghost small" data-act="acc-edit-cancel">取消</button>
        </div>` : `
        <div class="stats">
          <div class="stat"><b>${esc(staff.account || "—")}</b><span>登录账号</span></div>
          <div class="stat"><b>${esc(staff.phone || "—")}</b><span>电话</span></div>
          <div class="stat"><b>${esc(staff.title || "—")}</b><span>职务</span></div>
          <div class="stat"><b>${staff.enabled ? "启用" : "停用"}</b><span>状态</span></div>
        </div>
        <div class="row" style="gap:8px;flex-wrap:wrap">
          <button class="small" data-act="acc-edit" data-dept="${esc(agent.id)}" data-id="${esc(staff.id)}">编辑</button>
          <button class="small" data-act="reset-pw" data-kind="staff" data-dept="${esc(agent.id)}" data-id="${esc(staff.id)}" data-name="${esc(staff.name)}">重置密码</button>
          <button class="ghost small" data-act="acc-toggle" data-dept="${esc(agent.id)}" data-id="${esc(staff.id)}" data-enabled="${staff.enabled ? "1" : "0"}">${staff.enabled ? "停用" : "启用"}</button>
          <button class="ghost danger small" data-act="acc-del" data-dept="${esc(agent.id)}" data-id="${esc(staff.id)}" data-name="${esc(staff.name)}">删除</button>
        </div>`}
    </div>`;
}

function renderAccountsPanel() {
  const agents = state.doc?.agents || [];
  const staffRows = [];
  agents.forEach((a) => {
    (a.staff || []).forEach((s) => {
      const editing = state.staffEdit && state.staffEdit.id === s.id;
      if (editing) {
        staffRows.push(`<tr>
          <td>${esc(a.name)}</td>
          <td><input class="cell-input" id="edit-name" value="${esc(s.name)}" style="width:110px" /></td>
          <td><input class="cell-input" id="edit-account" value="${esc(s.account)}" style="width:120px" /></td>
          <td><input class="cell-input" id="edit-phone" value="${esc(s.phone || "")}" style="width:130px" /></td>
          <td><input class="cell-input" id="edit-title" value="${esc(s.title || "")}" style="width:110px" /></td>
          <td><span class="tag ${s.enabled ? "green" : "red"}">${s.enabled ? "启用" : "停用"}</span></td>
          <td>
            <button class="primary small" data-act="acc-edit-save" data-dept="${esc(a.id)}" data-id="${esc(s.id)}">保存</button>
            <button class="ghost small" data-act="acc-edit-cancel">取消</button>
          </td>
        </tr>`);
        return;
      }
      staffRows.push(`<tr>
        <td>${esc(a.name)}</td>
        <td>${esc(s.name)}</td>
        <td class="small">${esc(s.account)}</td>
        <td class="small">${esc(s.phone || "")}</td>
        <td class="small">${esc(s.title || "")}</td>
        <td><span class="tag ${s.enabled ? "green" : "red"}">${s.enabled ? "启用" : "停用"}</span></td>
        <td>
          <button class="small" data-act="acc-edit" data-dept="${esc(a.id)}" data-id="${esc(s.id)}">编辑</button>
          <button class="small" data-act="reset-pw" data-kind="staff" data-dept="${esc(a.id)}" data-id="${esc(s.id)}">重置密码</button>
          <button class="ghost small" data-act="acc-toggle" data-dept="${esc(a.id)}" data-id="${esc(s.id)}" data-enabled="${s.enabled ? "1" : "0"}">${s.enabled ? "停用" : "启用"}</button>
          <button class="ghost danger small" data-act="acc-del" data-dept="${esc(a.id)}" data-id="${esc(s.id)}" data-name="${esc(s.name)}">删除</button>
        </td>
      </tr>`);
    });
  });
  const enabled = staffRows.length - agents.reduce((n, a) => n + (a.staff || []).filter((s) => !s.enabled).length, 0);
  $("#panel").innerHTML = `
    <div class="panel-head">
      <div>
        <h1>账号</h1>
        <div class="sub">员工账号按职位归到对应 Agent。新员工默认口令 123456，首次登录后自己改。客户账号在客户档案里。</div>
      </div>
      <div class="actions">
        <button class="primary" data-act="staff-hire-open">新增</button>
        <button class="ghost" data-act="acc-refresh">刷新</button>
      </div>
    </div>
    <div class="stats">
      <div class="stat"><b>${agents.length}</b><span>部门</span></div>
      <div class="stat"><b>${staffRows.length}</b><span>员工</span></div>
      <div class="stat"><b>${enabled}</b><span>启用</span></div>
    </div>

    <div class="card table-card">
      <table class="table">
        <thead><tr><th>部门</th><th>姓名</th><th>账号</th><th>电话</th><th>职务</th><th>状态</th><th></th></tr></thead>
        <tbody>${staffRows.join("") || '<tr><td colspan="7" class="muted">还没有员工</td></tr>'}</tbody>
      </table>
    </div>
  `;
}

/* ---------------------------------------------------------------- 业务数据 */

async function loadData() {
  const [parts, faults] = await Promise.all([api("/studio/parts"), api("/studio/faults")]);
  state.parts = parts.parts || [];
  state.faults = faults.faults || [];
  state.dataLoaded = true;
}

function renderDataPanel() {
  if (!state.dataLoaded) {
    $("#panel").innerHTML = `
      <div class="panel-head"><div><h1>业务数据</h1><div class="sub">读取中…</div></div></div>
      <div class="empty">正在读零件价格表与故障表。</div>`;
    loadData().then(render).catch(fail);
    return;
  }
  const parts = state.parts || [];
  const faults = state.faults || [];
  const priced = parts.filter((p) => Number(p.cost) > 0).length;
  $("#panel").innerHTML = `
    <div class="panel-head">
      <div>
        <h1>业务数据</h1>
        <div class="sub">零件价格与故障处理直接来自 SQL 项目「零件价格表单」「故障表」；agent 用同一份数据回答，改完立即生效。</div>
      </div>
      <div class="actions"><button class="primary" data-act="data-refresh">刷新</button></div>
    </div>

    <div class="stats">
      <div class="stat"><b>${parts.length}</b><span>零件</span></div>
      <div class="stat"><b>${priced}</b><span>已录成本价</span></div>
      <div class="stat"><b>${faults.length}</b><span>故障条目</span></div>
      <div class="stat"><b>${faults.filter((f) => f.processingMethod).length}</b><span>带处理办法</span></div>
    </div>

    <div class="card table-card">
      <div class="panel-head" style="padding:0 0 12px">
        <div><h3>零件价格</h3><div class="sub">产品 BOM 编号规则 <span class="mono">EGP-{MODEL}-{MODULE}-{NN}</span>（MODEL：INLINE / U / BOX / CMN）；成本价留 0 时 agent 只报编号并说明「价格未录入」。</div></div>
      </div>
      <div class="row form-row" style="gap:8px;flex-wrap:wrap;margin-bottom:12px">
        <input id="part-no" placeholder="如 EGP-BOX-DPF-01" style="width:220px" />
        <input id="part-name" placeholder="零件名称" style="flex:1;min-width:200px" />
        <input id="part-cost" type="number" step="0.01" placeholder="成本价" style="width:110px" />
        <input id="part-amount" type="number" placeholder="数量" style="width:90px" />
        <button class="primary" data-act="part-add">+ 添加</button>
      </div>
      <table class="table">
        <thead><tr><th>零件编号</th><th>名称</th><th>适用 / 模块</th><th>成本价</th><th>数量</th><th>来源</th><th></th></tr></thead>
        <tbody>
          ${parts
            .map(
              (p) => `<tr>
                <td class="small mono">${esc(p.serialNumber || p.partNo || "—")}</td>
                <td>${esc(p.name)}${p.spec ? `<div class="small muted">${esc(p.spec)}</div>` : ""}</td>
                <td class="small">${esc(p.product === "*" ? "通用" : p.product || "—")}${p.module ? ` · ${esc(p.module)}` : ""}</td>
                <td>${Number(p.cost) > 0 ? "¥" + Number(p.cost).toLocaleString() : '<span class="tag amber">未录入</span>'}</td>
                <td>${p.amount || 0}</td>
                <td class="small">${esc(p.source || "")}</td>
                <td><button class="ghost danger small" data-act="part-del" data-id="${p.serialNumber}">删除</button></td>
              </tr>`
            )
            .join("") || '<tr><td colspan="7" class="muted">还没有零件</td></tr>'}
        </tbody>
      </table>
    </div>

    <div class="card table-card">
      <div class="panel-head" style="padding:0 0 12px">
        <div><h3>故障与处理</h3><div class="sub">现象 / 原因 / 故障码 + 初判追问。客服与交付 agent 会先查这张表。</div></div>
      </div>
      <div class="row form-row" style="gap:8px;flex-wrap:wrap;margin-bottom:12px">
        <input id="fault-name" placeholder="故障名，如 DPF堵塞/碳载高" style="width:240px" />
        <input id="fault-content" placeholder="现象 / 原因 / 故障码" style="flex:1;min-width:240px" />
        <input id="fault-method" placeholder="处理办法 / 初判追问" style="flex:1;min-width:240px" />
        <button class="primary" data-act="fault-add">+ 添加</button>
      </div>
      <table class="table">
        <thead><tr><th>ID</th><th>故障</th><th>内容</th><th>处理办法</th><th></th></tr></thead>
        <tbody>
          ${faults
            .map(
              (f) => `<tr>
                <td class="small">${f.id}</td>
                <td>${esc(f.name)}</td>
                <td class="small">${esc(f.content || "")}</td>
                <td class="small">${esc(f.processingMethod || "")}</td>
                <td><button class="ghost danger small" data-act="fault-del" data-id="${f.id}">删除</button></td>
              </tr>`
            )
            .join("") || '<tr><td colspan="5" class="muted">还没有故障条目</td></tr>'}
        </tbody>
      </table>
    </div>
  `;
}

/* ---------------------------------------------------------------- 文件节点 */

async function loadFileNodes() {
  const res = await fetch("/api/sandbox/nodes", { credentials: "same-origin" });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = {};
  }
  if (!res.ok) throw new Error(data?.message || data?.error || "读取文件节点失败 " + res.status);
  state.fileNodes = Array.isArray(data.files) ? data.files : [];
}

const fnPad2 = (n) => String(n).padStart(2, "0");
const fnFullTime = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${fnPad2(d.getMonth() + 1)}-${fnPad2(d.getDate())} ${fnPad2(d.getHours())}:${fnPad2(d.getMinutes())}:${fnPad2(d.getSeconds())}`;
};
const fnShortTime = (ms) => {
  const d = new Date(ms);
  return `${fnPad2(d.getMonth() + 1)}-${fnPad2(d.getDate())} ${fnPad2(d.getHours())}:${fnPad2(d.getMinutes())}`;
};

function fnLineDiff(prev, next) {
  const before = prev ? String(prev).split(/\r?\n/) : [];
  const after = next ? String(next).split(/\r?\n/) : [];
  const counts = new Map();
  for (const line of before) counts.set(line, (counts.get(line) || 0) + 1);
  let matched = 0;
  for (const line of after) {
    const left = counts.get(line) || 0;
    if (left > 0) {
      counts.set(line, left - 1);
      matched += 1;
    }
  }
  return { added: Math.max(after.length - matched, 0), removed: Math.max(before.length - matched, 0) };
}

function fnHead(file) {
  const total = (file.versions || []).length;
  if (!total) return -1;
  const head = file.head;
  return Number.isInteger(head) && head >= 0 && head < total ? head : total - 1;
}

function fnParent(file, index) {
  const version = (file.versions || [])[index];
  if (!version) return null;
  if (version.parent === null) return null;
  if (Number.isInteger(version.parent)) return version.parent;
  return index > 0 ? index - 1 : null;
}

function fnPreview(text) {
  const flat = String(text || "").replace(/\s+/g, " ").trim();
  if (!flat) return "（空）";
  return flat.length > 160 ? flat.slice(0, 160) + "…" : flat;
}

function fnLanes(file) {
  const versions = file.versions || [];
  const lanes = [];
  const firstChild = new Map();
  let next = 0;
  for (let index = 0; index < versions.length; index++) {
    const parent = fnParent(file, index);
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

function fnActive(file) {
  const versions = file.versions || [];
  const total = versions.length;
  const active = new Set();
  let cursor = fnHead(file);
  while (cursor !== null && cursor >= 0 && cursor < total && !active.has(cursor)) {
    active.add(cursor);
    cursor = fnParent(file, cursor);
  }
  return active;
}

function fnTip(file, index) {
  const versions = file.versions || [];
  const version = versions[index] || {};
  const parent = fnParent(file, index);
  const prevText = parent !== null ? versions[parent]?.text || "" : "";
  const diff = fnLineDiff(prevText, version.text);
  return `${fnFullTime(version.at)} +${diff.added} -${diff.removed} · 更改人：${version.author || "未记录"}`;
}

function fnTimeline(file) {
  const versions = file.versions || [];
  const total = versions.length;
  const head = fnHead(file);
  const active = fnActive(file);
  const lanes = fnLanes(file);
  if (!total) return `<div class="empty">这份副本还没有节点。</div>`;
  const laneCount = Math.max(...lanes) + 1;
  const H = 24;
  const W = 20;
  const HIT = 18;
  const cx = (lane) => lane * W + W / 2;
  const cy = (index) => index * H + H / 2;
  const paths = [];
  const spans = new Map();
  lanes.forEach((lane, index) => {
    const span = spans.get(lane);
    if (!span) spans.set(lane, { first: index, last: index });
    else span.last = index;
  });
  for (const [lane, span] of spans) {
    if (span.last > span.first) paths.push(`M ${cx(lane)} ${cy(span.first)} L ${cx(lane)} ${cy(span.last)}`);
  }
  lanes.forEach((lane, index) => {
    const parent = fnParent(file, index);
    if (parent === null || parent < 0 || parent >= index || lanes[parent] === lane) return;
    const px = cx(lanes[parent]);
    const py = cy(parent);
    const tx = cx(lane);
    const bend = py + H;
    const end = cy(index);
    paths.push(`M ${px} ${py} C ${px} ${py + H * 0.5} ${tx} ${bend - H * 0.5} ${tx} ${bend}${end > bend ? ` L ${tx} ${end}` : ""}`);
  });
  const dots = versions
    .map((version, index) => {
      const label = version.label || `${file.name}.${String(index + 1).padStart(3, "0")}`;
      const current = index === head;
      const kept = !active.has(index);
      const parent = fnParent(file, index);
      const fork = parent !== null && parent >= 0 && parent < index && lanes[parent] !== lanes[index];
      const branch = version.branch && version.branch !== "主线" ? version.branch : "";
      const tip = fnTip(file, index);
      const state = [current ? "当前" : "", kept ? "保留" : "", fork && branch ? branch : ""].filter(Boolean).join(" · ");
      const aria = `${label}${state ? " · " + state : ""} · ${tip}`;
      return `<button class="fn-node${current ? " is-current" : ""}${kept ? " is-kept" : ""}${fork ? " is-fork" : ""}" type="button" data-act="file-node-node" data-index="${index}" data-lane="${lanes[index]}" style="left:${cx(lanes[index]) - HIT / 2}px;top:${cy(index) - HIT / 2}px" title="${esc(tip)}" aria-label="${esc(aria)}" aria-haspopup="dialog"><span class="fn-dot" aria-hidden="true"></span></button>`;
    })
    .join("");
  const width = laneCount * W;
  const height = total * H;
  return `<div class="fn-graph" data-lanes="${laneCount}"><div class="fn-graph-canvas" style="width:${width}px;height:${height}px"><svg class="fn-graph-lines" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true">${paths.map((d) => `<path d="${d}"></path>`).join("")}</svg>${dots}</div></div>`;
}

function renderFileNodeModal(modal) {
  const files = state.fileNodes || [];
  const file = files.find((f) => f.id === state.fileNodeSel) || files[0];
  if (!file) {
    state.fileNodeModal = null;
    modal.classList.add("hidden");
    modal.innerHTML = "";
    return;
  }
  const versions = file.versions || [];
  const head = fnHead(file);
  const active = fnActive(file);
  const lanes = fnLanes(file);
  const focus = state.fileNodeModal && Number.isInteger(state.fileNodeModal.index) ? state.fileNodeModal.index : null;
  const cards = versions
    .map((version, index) => {
      const label = version.label || `${file.name}.${String(index + 1).padStart(3, "0")}`;
      const current = index === head;
      const kept = !active.has(index);
      const parent = fnParent(file, index);
      const fork = parent !== null && parent >= 0 && parent < index && lanes[parent] !== lanes[index];
      const branch = version.branch && version.branch !== "主线" ? version.branch : "";
      const author = version.author || "未记录";
      const prevText = parent !== null ? versions[parent]?.text || "" : "";
      const diff = fnLineDiff(prevText, version.text);
      const stats = `+${diff.added} -${diff.removed}`;
      const when = fnFullTime(version.at);
      const parentLabel = parent !== null ? versions[parent]?.label || `${file.name}.${String(parent + 1).padStart(3, "0")}` : "";
      const tags = [
        current ? `<span class="fn-tag">当前</span>` : "",
        branch ? `<span class="fn-tag fn-tag-branch">${esc(branch)}</span>` : "",
        kept ? `<span class="fn-tag fn-tag-kept">保留</span>` : "",
      ].join("");
      return `<article class="fn-log-item${current ? " is-current" : ""}${kept ? " is-kept" : ""}${focus === index ? " is-focus" : ""}" data-detail-node="${index}">
        <div class="fn-log-head"><b class="fn-log-label">${esc(label)}</b><span class="fn-tags">${tags}</span></div>
        <div class="fn-log-grid">
          <div class="fn-log-row"><span>修改时间</span><b>${esc(when)}</b></div>
          <div class="fn-log-row"><span>更改人</span><b>${esc(author)}</b></div>
          <div class="fn-log-row"><span>节点来源</span><b>${esc(parent === null ? "首个节点" : `父节点 ${parentLabel}${fork ? " · 从这一版开新分支" : ""}`)}${branch ? ` · ${esc(branch)}` : ""}</b></div>
          <div class="fn-log-row"><span>变更行数</span><b>${stats}</b></div>
          <div class="fn-log-row"><span>正文摘要</span><b>${esc(fnPreview(version.text))}</b></div>
        </div>
      </article>`;
    })
    .join("");
  modal.classList.remove("hidden");
  modal.innerHTML = `<div class="modal-card fn-modal-card" role="dialog" aria-modal="true" aria-labelledby="fn-modal-title">
    <header class="modal-head">
      <div><h2 id="fn-modal-title">修改记录详情 · ${esc(file.name)}</h2><span class="hint">共 ${versions.length} 个节点 · 当前 ${esc(versions[head]?.label || "—")} · 箱 ${esc(String(file.box || "").slice(0, 8))} · 归属 ${esc(file.owner || "—")}</span></div>
      <span class="grow"></span>
      <button class="ghost" data-act="file-node-modal-close">关闭</button>
    </header>
    <div class="modal-body fn-modal-body">${cards || `<div class="empty">这份副本还没有节点。</div>`}</div>
  </div>`;
  if (focus !== null) modal.querySelector(`[data-detail-node="${focus}"]`)?.scrollIntoView({ block: "nearest" });
}

function renderFileNodesPanel() {
  if (!state.fileNodes) {
    $("#panel").innerHTML = `
      <div class="panel-head"><div><h1>文件节点</h1><div class="sub">读取中…</div></div></div>
      <div class="empty">正在读所有沙箱副本的修改节点。</div>`;
    loadFileNodes().then(render).catch(fail);
    return;
  }
  const files = state.fileNodes;
  const totalNodes = files.reduce((n, file) => n + (file.versions || []).length, 0);
  const authors = new Set();
  for (const file of files) for (const version of file.versions || []) if (version.author) authors.add(version.author);
  const sel = files.find((file) => file.id === state.fileNodeSel) || files[0] || null;
  if (sel) state.fileNodeSel = sel.id;
  const list = files.length
    ? files
        .map((file) => {
          const versions = file.versions || [];
          const head = fnHead(file);
          const latest = versions[head] || versions[versions.length - 1] || {};
          const selected = sel && file.id === sel.id;
          return `<button type="button" class="fn-file${selected ? " on" : ""}" data-act="file-node-open" data-id="${esc(file.id)}">
            <b>${esc(file.name)}</b>
            <span>${versions.length} 个节点 · 当前 ${esc(latest.label || "—")}</span>
            <i>更改人 ${esc(latest.author || "未记录")} · ${esc(latest.at ? fnShortTime(latest.at) : "—")} · 箱 ${esc(String(file.box || "").slice(0, 8))}</i>
          </button>`;
        })
        .join("")
    : `<div class="empty">还没有沙箱副本。</div>`;
  const detail = sel
    ? `<div class="card fn-detail-card">
        <div class="fn-detail-head">
          <div><h3>${esc(sel.name)}</h3><div class="sub">箱 ${esc(String(sel.box || "").slice(0, 8))} · 归属 ${esc(sel.owner || "—")} · 共 ${(sel.versions || []).length} 个节点 · 当前 ${esc((sel.versions || [])[fnHead(sel)]?.label || "—")}</div></div>
          <button class="small fn-expand" type="button" data-act="file-node-expand" aria-haspopup="dialog">展开</button>
        </div>
        ${fnTimeline(sel)}
      </div>`
    : "";
  $("#panel").innerHTML = `
    <div class="panel-head">
      <div>
        <h1>文件节点</h1>
        <div class="sub">所有沙箱副本的总节点视图：只显示圆圈节点，分支从分支起点分出；悬停看修改时间与增删行数，右上角展开按钮打开弹窗显示更改人、来源与正文摘要。回滚只移动当前节点，不删除后面的记录；下次保存会从所选节点开新分支。</div>
      </div>
      <div class="actions"><button class="primary" data-act="file-nodes-refresh">刷新</button></div>
    </div>
    <div class="stats">
      <div class="stat"><b>${files.length}</b><span>文件副本</span></div>
      <div class="stat"><b>${totalNodes}</b><span>修改节点</span></div>
      <div class="stat"><b>${authors.size}</b><span>更改人</span></div>
    </div>
    <div class="fn-layout">
      <aside class="fn-files">${list}</aside>
      <section class="fn-detail-pane">${detail}</section>
    </div>`;
}

/* ---------------------------------------------------------------- 监控 */

async function loadMemory(agent) {
  state.memoryAgent = agent;
  const d = await api(`/studio/memory?agent=${encodeURIComponent(agent)}`);
  state.memory = { agent: d.agent || agent, items: d.items || [], turns: d.turns || [] };
  return state.memory;
}

async function loadMonitor() {
  state.monitor = await api("/studio/monitor");
}

function renderMonitorPanel() {
  const m = state.monitor;
  if (!m) {
    $("#panel").innerHTML = `
      <div class="panel-head"><div><h1>监控</h1><div class="sub">读取中…</div></div></div>
      <div class="empty">正在读部门、员工、客户与对话。</div>`;
    loadMonitor().then(render).catch(() => {});
    return;
  }
  const chats = (m.chats || []).slice().sort((a, b) => Number(b.at) - Number(a.at));
  const depts = (m.deptStats || []).filter((d) => d.id !== "admin");
  const customers = m.customers || [];
  const nav = state.monNav || (state.monNav = { dept: null, subject: null, open: null });
  const roleLabel = { owner: "管理员", employee: "员工", customer: "客户", visitor: "访客" };
  const roleTag = { owner: "amber", employee: "", customer: "green", visitor: "amber" };
  const toolsCount = (c) => (c.tools || []).length;
  const dept = depts.find((d) => d.id === nav.dept) || null;

  /* ---------------------------------------------------------- 第 1 层：部门 */
  if (!dept) {
    const customerChats = chats.filter((c) => c.role === "customer").length;
    const visitorChats = chats.filter((c) => c.role === "visitor").length;
    const calls = chats.reduce((n, c) => n + toolsCount(c), 0);
    $("#panel").innerHTML = `
      <div class="panel-head">
        <div>
          <h1>监控</h1>
          <div class="sub">按部门看员工，再看每个人的对话与工具调用。客户与访客对话在「客服 · 销售」里。</div>
        </div>
        <div class="actions"><button class="primary" data-act="refresh-monitor">刷新</button></div>
      </div>
      <div class="stats">
        <div class="stat"><b>${depts.length}</b><span>部门</span></div>
        <div class="stat"><b>${chats.length}</b><span>对话</span></div>
        <div class="stat"><b>${customerChats}</b><span>客户对话</span></div>
        <div class="stat"><b>${visitorChats}</b><span>访客对话</span></div>
        <div class="stat"><b>${calls}</b><span>工具调用</span></div>
      </div>
      <div class="card table-card">
        <div class="panel-head" style="padding:0 0 12px"><div><h3>部门</h3><div class="sub">点部门进入员工列表。</div></div></div>
        <table class="table">
          <thead><tr><th>部门</th><th>Agent</th><th>员工</th><th>订单</th><th>平均进度</th><th>对话</th><th></th></tr></thead>
          <tbody>
            ${depts
              .map(
                (d) => `<tr>
                  <td><b>${esc(d.name)}</b><br /><span class="small muted">${esc(d.id)}</span></td>
                  <td><span class="tag ${d.enabled ? "green" : "red"}">${d.enabled ? "启用" : "停用"}</span></td>
                  <td>${(d.staff || []).length}</td>
                  <td>${d.orders}${d.done ? ` <span class="small muted">/ 完成 ${d.done}</span>` : ""}</td>
                  <td>${d.avgProgress}%</td>
                  <td>${d.chats}</td>
                  <td><button class="small" data-act="mon-dept" data-id="${esc(d.id)}">查看 →</button></td>
                </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>
    `;
    return;
  }

  /* ---------------------------------------------------------- 第 2 层：员工 / 客户 */
  if (!nav.subject) {
    const deptChats = chats.filter((c) => c.deptId === dept.id);
    const staffRows = (dept.staff || []).map((st) => {
      const n = chats.filter((c) => c.staffId === st.id).length;
      return `<tr>
        <td><b>${esc(st.name)}</b><br /><span class="small muted">${esc(st.account)}</span></td>
        <td>${esc(st.title || "—")}</td>
        <td>${n}</td>
        <td><span class="tag ${st.enabled ? "green" : "red"}">${st.enabled ? "启用" : "停用"}</span></td>
        <td><button class="small" data-act="mon-staff" data-id="${esc(st.id)}" data-name="${esc(st.name)}">对话 →</button></td>
      </tr>`;
    });
    const custRows = customers.map((c) => {
      const n = chats.filter((x) => x.customerId === c.id).length;
      return `<tr>
        <td><b>${esc(c.contact || c.name)}</b><br /><span class="small muted">${esc(c.company)}</span></td>
        <td>${esc(c.account || "—")}</td>
        <td>${n}</td>
        <td><button class="small" data-act="mon-cust" data-id="${esc(c.id)}" data-name="${esc(c.contact || c.company)}">对话 →</button></td>
      </tr>`;
    });
    const visitors = chats.filter((c) => c.role === "visitor" && c.deptId === dept.id).length;
    $("#panel").innerHTML = `
      <div class="panel-head">
        <div>
          <div class="row" style="gap:8px;align-items:center">
            <button class="ghost small" data-act="mon-back">← 部门</button>
            <h1 style="margin:0">${esc(dept.name)}</h1>
          </div>
          <div class="sub">${esc(dept.id)} · 对话 ${deptChats.length} · 员工 ${(dept.staff || []).length}</div>
        </div>
        <div class="actions"><button class="primary" data-act="refresh-monitor">刷新</button></div>
      </div>

      <div class="card table-card">
        <div class="panel-head" style="padding:0 0 12px"><div><h3>员工</h3><div class="sub">点员工看他和 agent 的对话与工具调用。</div></div></div>
        <table class="table">
          <thead><tr><th>员工</th><th>职务</th><th>对话</th><th>状态</th><th></th></tr></thead>
          <tbody>${staffRows.join("") || '<tr><td colspan="5" class="muted">这个部门还没有员工</td></tr>'}</tbody>
        </table>
      </div>

      <div class="card table-card">
        <div class="panel-head" style="padding:0 0 12px"><div><h3>客户与访客</h3><div class="sub">客户直接和客服 agent 的对话也在这里，可看到工具调用。</div></div></div>
        <table class="table">
          <thead><tr><th>客户</th><th>账号</th><th>对话</th><th></th></tr></thead>
          <tbody>
            ${custRows.join("") || '<tr><td colspan="4" class="muted">还没有客户档案</td></tr>'}
            ${visitors ? `<tr><td><b>访客（未登录）</b></td><td>—</td><td>${visitors}</td><td><button class="small" data-act="mon-visitor" data-id="${esc(dept.id)}">对话 →</button></td></tr>` : ""}
          </tbody>
        </table>
      </div>
    `;
    return;
  }

  /* ---------------------------------------------------------- 第 3 层：对话列表 */
  const sub = nav.subject;
  let list = chats;
  if (sub.type === "staff") list = chats.filter((c) => c.staffId === sub.id);
  else if (sub.type === "customer") list = chats.filter((c) => c.customerId === sub.id);
  else if (sub.type === "visitor") list = chats.filter((c) => c.role === "visitor" && c.deptId === sub.id);
  const opened = nav.open ? list.find((c) => c.id === nav.open) : null;
  const detail = (c) => `
    <div class="card" style="margin-top:8px;background:var(--panel-2,#fafaf7)">
      <div class="sub">问题</div>
      <div style="white-space:pre-wrap;margin:4px 0 10px">${esc(c.question)}</div>
      <div class="sub">回答</div>
      <div style="white-space:pre-wrap;margin:4px 0 10px">${esc(c.answer)}</div>
      <div class="sub">工具调用（${(c.tools || []).length}）</div>
      <div class="row wrap" style="gap:6px;margin-top:4px">
        ${(c.tools || []).map((t) => `<span class="chip ${t.ok ? "" : "bad"}">${esc(t.name)} · ${t.ms} ms${t.cached ? " · 缓存" : ""}${t.ok ? "" : " · 失败"}</span>`).join("") || '<span class="muted small">这次没有调用工具</span>'}
      </div>
      <div class="hint" style="margin-top:8px">${esc(c.model || "")} · ${c.used ? "模型" : "兜底"} · 耗时 ${c.latencyMs || 0} ms · 上下文 ${c.contextChars || 0} 字 · 来源 ${c.sources || 0}</div>
      ${c.error ? `<div class="form-error" style="margin-top:6px">${esc(c.error)}</div>` : ""}
    </div>`;

  $("#panel").innerHTML = `
    <div class="panel-head">
      <div>
        <div class="row" style="gap:8px;align-items:center">
          <button class="ghost small" data-act="mon-back">← ${esc(dept.name)}</button>
          <h1 style="margin:0">${esc(sub.name)}</h1>
        </div>
        <div class="sub">${esc(dept.name)} · ${roleLabel[sub.type === "staff" ? "employee" : sub.type] || sub.type} · 对话 ${list.length}</div>
      </div>
      <div class="actions">
        <input id="mon-search" class="search-box" type="text" placeholder="搜索问题 / 回答 / 工具…" value="${esc(state.monSearch || "")}" />
        <button class="primary" data-act="refresh-monitor">刷新</button>
      </div>
    </div>
    <div id="mon-list" style="display:flex;flex-direction:column;gap:8px">
      ${
        list.length
          ? list
              .map(
                (c) => `<div class="card chat-item" data-search="${esc(
                  [c.name, c.question, c.answer, ...(c.tools || []).map((t) => t.name)].join(" ")
                )}" style="padding:12px 14px">
                  <div class="row" style="gap:8px;align-items:center">
                    <span class="tag ${roleTag[c.role] || ""}">${roleLabel[c.role] || c.role}</span>
                    <b>${esc(c.name || "—")}</b>
                    <span class="hint">${fmtTime(c.at)}</span>
                    <span class="grow"></span>
                    <span class="tag">工具 ${toolsCount(c)}</span>
                    <button class="small" data-act="mon-open" data-id="${esc(c.id)}">${nav.open === c.id ? "收起" : "详情"}</button>
                  </div>
                  <div style="margin-top:6px">问：${esc(String(c.question || "").slice(0, 120))}</div>
                  <div class="hint" style="margin-top:2px">答：${esc(String(c.answer || "").replace(/\n/g, " ").slice(0, 120))}</div>
                  ${nav.open === c.id ? detail(c) : ""}
                </div>`
              )
              .join("")
          : '<div class="empty">这个人还没有对话记录。</div>'
      }
    </div>
    <div id="mon-no-hit" class="empty" style="display:none">没有匹配的对话。</div>
  `;

  const search = $("#mon-search");
  if (search) {
    search.addEventListener("input", () => {
      state.monSearch = search.value;
      const q = search.value.trim().toLowerCase();
      let shown = 0;
      $$("#mon-list .chat-item").forEach((el) => {
        const hit = !q || (el.dataset.search || "").toLowerCase().includes(q);
        el.style.display = hit ? "" : "none";
        if (hit) shown += 1;
      });
      const none = $("#mon-no-hit");
      if (none) none.style.display = q && !shown ? "" : "none";
    });
  }
}

function renderMemoryPanel() {
  const m = state.memory;
  const agents = state.doc?.agents || [];
  const agent = state.memoryAgent || agents[0]?.id || "cs";
  if (!m || m.agent !== agent) {
    $("#panel").innerHTML = `
      <div class="panel-head"><div><h1>记忆</h1><div class="sub">读取中…</div></div></div>
      <div class="empty">正在读长期记忆与最近对话。</div>`;
    loadMemory(agent).then(render).catch(fail);
    return;
  }
  const items = m.items || [];
  const label = { agent: "部门共用", owner: "个人", global: "全局" };
  $("#panel").innerHTML = `
    <div class="panel-head">
      <div>
        <h1>记忆</h1>
        <div class="sub">长期记忆按 agent 存；每条可单独设置可查看对象，对话前按相关度注入。</div>
      </div>
      <div class="actions">
        <select id="mem-agent" style="max-width:220px">
          ${agents.map((a) => `<option value="${esc(a.id)}" ${a.id === agent ? "selected" : ""}>${esc(a.name)}</option>`).join("")}
        </select>
        <button class="primary" data-act="memory-refresh">刷新</button>
      </div>
    </div>

    <div class="stats">
      <div class="stat"><b>${items.length}</b><span>长期记忆</span></div>
      <div class="stat"><b>${new Set(items.map((i) => i.owner).filter(Boolean)).size}</b><span>相关使用者</span></div>
      <div class="stat"><b>${items.filter((i) => i.vec && i.vec.length).length}</b><span>已向量化</span></div>
      <div class="stat"><b>${items.filter((i) => i.scope === "global").length}</b><span>全局可见</span></div>
    </div>

    <div class="card">
      <header style="display:flex;align-items:center;gap:10px;margin-bottom:10px">
        <b>写一条长期记忆</b>
        <span class="hint">稳定事实与约定才写；寒暄和一次性问题不写。</span>
      </header>
      <textarea id="mem-text" rows="3" style="width:100%" placeholder="例如：矿卡客户只推箱式侧抽，报价必须带清灰工时。"></textarea>
      <div class="row form-row" style="margin-top:8px;gap:8px;flex-wrap:wrap">
        <select id="mem-scope" style="width:150px">
          ${scopeOptions("agent")}
        </select>
        <input id="mem-owner" placeholder="owner 标识（如 staff:stf_x / cust:cf_x）" style="flex:0 1 360px;width:360px;min-width:200px" />
        <button class="primary" data-act="memory-add">写入</button>
      </div>
    </div>

    <div class="card table-card">
      <div class="panel-head" style="padding:0 0 12px">
        <div><h3>长期记忆</h3><div class="sub">每条可以单独设置可查看对象；对话前按相关度取前 5 条注入。</div></div>
        <div class="actions">
          <input id="mem-search" class="search-box" type="text" placeholder="搜索记忆内容 / owner…" value="${esc(state.memSearch || "")}" />
          <button class="small" data-act="memory-refresh">刷新</button>
        </div>
      </div>
      <table class="table">
        <thead><tr><th>时间</th><th>可查看对象</th><th>内容</th><th>向量</th><th></th></tr></thead>
        <tbody id="mem-rows">
          ${
            items.length
              ? items
                  .map(
                    (i) => `<tr class="mem-row" data-search="${esc(
                      [i.text, i.owner, label[i.scope] || i.scope].join(" ")
                    )}">
                      <td class="small">${fmtTime(i.at)}</td>
                      <td style="min-width:300px">
                        <div class="row cell-row" style="gap:6px;flex-wrap:nowrap">
                          <select class="mem-scope cell-input" data-id="${esc(i.id)}" style="width:104px">
                            ${scopeOptions(i.scope)}
                          </select>
                          <input class="mem-owner cell-input" value="${esc(i.owner || "")}" placeholder="staff:… / cust:…" style="width:132px" ${
                            i.scope === "owner" ? "" : "disabled"
                          } />
                          <button class="small" data-act="memory-vis" data-id="${esc(i.id)}">保存</button>
                        </div>
                      </td>
                      <td>${esc(i.text)}</td>
                      <td class="small">${i.vec && i.vec.length ? i.vec.length + " 维" : "—"}</td>
                      <td><button class="ghost danger small" data-act="memory-del" data-id="${esc(i.id)}">删除</button></td>
                    </tr>`
                  )
                  .join("")
              : '<tr><td colspan="5" class="muted">这个 agent 还没有长期记忆。员工说「记住…」会自动写一条。</td></tr>'
          }
        </tbody>
      </table>
      <div id="mem-no-hit" class="hint" style="display:none;padding-top:8px">没有匹配的记忆。</div>
    </div>
  `;

  $("#mem-agent").addEventListener("change", (e) => {
    loadMemory(e.target.value).then(render).catch(fail);
  });

  $$(".mem-scope").forEach((sel) => {
    sel.addEventListener("change", () => {
      const rowEl = sel.closest("tr");
      const ownerEl = rowEl?.querySelector(".mem-owner");
      if (ownerEl) ownerEl.disabled = sel.value !== "owner";
    });
  });

  const search = $("#mem-search");
  if (search) {
    search.addEventListener("input", () => {
      state.memSearch = search.value;
      const q = search.value.trim().toLowerCase();
      let shown = 0;
      $$("#mem-rows .mem-row").forEach((row) => {
        const hit = !q || (row.dataset.search || "").toLowerCase().includes(q);
        row.style.display = hit ? "" : "none";
        if (hit) shown += 1;
      });
      const none = $("#mem-no-hit");
      if (none) none.style.display = q && !shown ? "" : "none";
    });
  }
}


/* ---------------------------------------------------------------- 动作 */

async function saveAgent() {
  const a = currentAgent();
  if (!a) return;
  try {
    const data = await api("/studio/agents", "POST", a);
    state.doc = data.doc;
    state.dirty = false;
    state.sel.agents = a.id;
    toast("Agent 已保存");
    render();
  } catch (e) {
    toast(e.message, true);
  }
}

async function saveWorkflow() {
  const w = currentWorkflow();
  if (!w) return;
  try {
    const data = await api("/studio/workflows", "POST", w);
    state.doc = data.doc;
    state.dirty = false;
    state.sel.workflows = w.id;
    toast("工作流已保存");
    render();
  } catch (e) {
    toast(e.message, true);
  }
}

async function saveSql() {
  const p = currentSql();
  if (!p) return;
  try {
    const data = await api("/studio/sql", "POST", p);
    state.doc = data.doc;
    state.dirty = false;
    state.sel.sql = p.id;
    await refreshSql(p.id);
    toast("已保存并应用 DDL");
    render();
  } catch (e) {
    toast(e.message, true);
  }
}

async function runWorkflow(id) {
  if (!id) return;
  try {
    const no = ($("#w-run-order")?.value || "").trim();
    let context = {};
    if (no) {
      const orders = await api("/me/orders");
      const o = (orders.data || []).find((x) => [x.billId, x.id, x.orderId].filter(Boolean).includes(no));
      if (!o) throw new Error(`没有找到账单 ${no}`);
      context = {
        order_id: o.billId || o.id,
        billId: o.billId || o.id,
        customer: o.customer,
        amount: String(o.amount || 0),
        product: o.productName || o.product,
        qty: o.qty,
      };
    }
    const data = await api(`/studio/workflows/${id}/run`, "POST", context);
    state.lastRun = data.run;
    const doc = await api("/studio");
    state.doc = doc.doc;
    toast(
      data.run.status === "ok"
        ? `运行完成，写入 ${data.run.writes} 行`
        : data.run.status === "paused"
        ? "运行到审批步骤，已暂停"
        : "运行失败"
    );
    render();
  } catch (e) {
    toast(e.message, true);
  }
}

async function deleteEntity(kind, id) {
  const label = { agents: "Agent", workflows: "工作流", sql: "SQL 项目" }[kind] || kind;
  if (!confirm(`删除这个${label}？不可撤销。`)) return;
  try {
    const data = await api(`/studio/${kind}/${id}`, "DELETE");
    state.doc = data.doc;
    if (kind === "agents") state.sel.agents = state.doc.agents[0]?.id || null;
    if (kind === "workflows") state.sel.workflows = state.doc.workflows[0]?.id || null;
    if (kind === "sql") {
      state.sel.sql = state.doc.sqlProjects[0]?.id || null;
      state.schema = [];
      state.audit = [];
      if (state.sel.sql) await refreshSql(state.sel.sql);
    }
    state.dirty = false;
    toast("已删除");
    render();
  } catch (e) {
    toast(e.message, true);
  }
}

/* --------------------------------------------------------------- 事件 */

// 新建表表单：输入即写回 state.newTable，重渲染（加/删字段）不丢内容
document.addEventListener("input", (e) => {
  const form = e.target.closest(".add-table");
  if (!form || !state.newTable) return;
  if (e.target.classList.contains("nt-name")) state.newTable.name = e.target.value;
  else if (e.target.classList.contains("nt-purpose")) state.newTable.purpose = e.target.value;
  const row = e.target.closest("tr[data-nt]");
  if (!row) return;
  const col = state.newTable.columns[Number(row.dataset.nt)];
  if (!col) return;
  if (e.target.classList.contains("nt-col-name")) col.name = e.target.value;
  else if (e.target.classList.contains("nt-col-type")) col.kind = e.target.value;
});
document.addEventListener("change", (e) => {
  const row = e.target.closest("tr[data-nt]");
  if (!row || !state.newTable) return;
  const col = state.newTable.columns[Number(row.dataset.nt)];
  if (!col) return;
  if (e.target.classList.contains("nt-col-pk")) col.pk = e.target.checked;
  else if (e.target.classList.contains("nt-col-nn")) col.notNull = e.target.checked;
  else if (e.target.classList.contains("nt-col-type")) col.kind = e.target.value;
});


$("#tabs").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-tab]");
  if (!btn) return;
  if (!guardDirty()) return;
  state.tab = btn.dataset.tab;
  state.fileNodeModal = null;
  if (state.tab === "staff") state.desk = null;
  if (state.tab === "affairs" && !state.affairs.length) {
    loadAffairs().then(render).catch(fail);
    return;
  }
  state.dirty = false;
  state.lastRun = null;
  if (state.tab === "knowledge" && !state.kbList.length) {
    loadKnowledge().then(render).catch(fail);
    return;
  }
  if (state.tab === "monitor" && !state.monitor) {
    loadMonitor().then(render).catch(fail);
    return;
  }
  if (state.tab === "memory") {
    const agent = state.memoryAgent || state.sel.agents || state.doc?.agents?.[0]?.id || "cs";
    loadMemory(agent).then(render).catch(fail);
    return;
  }
  if (state.tab === "data" && !state.dataLoaded) {
    loadData().then(render).catch(fail);
    return;
  }
  if (state.tab === "files" && !state.fileNodes) {
    loadFileNodes().then(render).catch(fail);
    return;
  }
  if (state.tab === "sql" && state.sel.sql && !state.schema.length) {
    refreshSql(state.sel.sql).then(render).catch(() => render());
    return;
  }
  render();
});

document.addEventListener("click", async (e) => {
  const sel = e.target.closest("[data-select]");
  if (sel) {
    if (!guardDirty()) return;
    const kind = sel.dataset.select;
    state.sel[kind] = sel.dataset.id;
    state.dirty = false;
    state.lastRun = null;
    state.consoleResult = null;
    state.editCol = null;
    state.addColFor = null;
    state.addTable = false;
    state.newTable = null;
    if (kind === "sql") {
      state.schema = [];
      state.audit = [];
      await refreshSql(state.sel.sql);
    }
    if (kind === "knowledge") {
      state.kbHits = null;
      state.kbIngest = null;
      await selectKb().catch(fail);
    }
    render();
    return;
  }

  const btn = e.target.closest("[data-act]");
  if (!btn) return;
  const act = btn.dataset.act;
  const i = Number(btn.dataset.i);

  if (act === "desk-open") {
    if (!guardDirty()) return;
    state.dirty = false;
    state.desk = { id: btn.dataset.id, dept: btn.dataset.dept };
    state.deskPane = "account";
    state.deskChat = null;
    state.staffEdit = null;
    state.sel.agents = btn.dataset.dept;
    state.memoryAgent = btn.dataset.dept;
    return render();
  }
  if (act === "desk-back") {
    if (!guardDirty()) return;
    state.dirty = false;
    state.desk = null;
    state.staffEdit = null;
    return render();
  }
  if (act === "wb-file") {
    state.wbFile = Number(btn.dataset.i) || 0;
    return render();
  }
  if (act === "file-nodes-refresh") {
    state.fileNodes = null;
    return loadFileNodes().then(render).catch(fail);
  }
  if (act === "file-node-open") {
    state.fileNodeSel = btn.dataset.id || "";
    return render();
  }
  if (act === "file-node-expand") {
    state.fileNodeModal = { index: null };
    return render();
  }
  if (act === "file-node-node") {
    state.fileNodeModal = { index: Number(btn.dataset.index) };
    return render();
  }
  if (act === "file-node-modal-close") {
    state.fileNodeModal = null;
    return render();
  }
  if (act === "affair-save") return saveAffair();
  if (act === "affair-decide") return decideAffair(btn);
  if (act === "desk-pane") {
    if (btn.dataset.pane === state.deskPane) return;
    if (!guardDirty()) return;
    state.dirty = false;
    state.deskPane = btn.dataset.pane;
    if (state.deskPane === "agent" && state.desk) state.sel.agents = state.desk.dept;
    return render();
  }
  if (act === "desk-chat") {
    state.deskChat = state.deskChat === btn.dataset.id ? null : btn.dataset.id;
    return render();
  }
  if (act === "save-agent") return saveAgent();
  if (act === "save-workflow") return saveWorkflow();
  if (act === "save-sql") return saveSql();
  if (act === "opt-prompt") return runOptimize("prompt");
  if (act === "opt-rule") return runOptimize("rule", i);
  if (act === "opt-skill") return runOptimize("skill", i);
  if (act === "opt-close") {
    state.optimize = null;
    return render();
  }
  if (act === "opt-apply") return applyOptimize();
  if (act === "detect-models") return detectModels();
  if (act === "pick-model") return pickModel(btn.dataset.id || "");
  if (act === "test-provider") return testProvider();
  if (act === "test-tools") return testTools();
  if (act === "add-tool") {
    currentAgent().tools.push({
      id: nid("t_"),
      name: "新工具",
      kind: "http",
      method: "GET",
      url: "",
      headers: "{}",
      body: "",
      timeoutMs: 1500,
      cacheTtlMs: 0,
      enabled: true,
    });
    markDirty();
    return render();
  }
  if (act === "del-tool") {
    currentAgent().tools.splice(i, 1);
    markDirty();
    return render();
  }
  if (act === "open-chat") {
    state.chat.open = true;
    state.chat.error = "";
    return render();
  }
  if (act === "close-chat") {
    state.chat.open = false;
    return render();
  }
  if (act === "send-chat") return sendChat();
  if (act === "add-kb") {
    return api("/studio/knowledge", "POST", {
      name: "新知识库",
      purpose: "",
      api: "ollama",
      baseUrl: "http://127.0.0.1:11434",
      model: "embeddinggemma-2:latest",
      dim: 768,
      apiKey: "",
      notes: "",
    })
      .then(async (data) => {
        await loadKnowledge();
        state.kbSel = data.knowledge?.id || state.kbSel;
        await selectKb();
        render();
      })
      .catch(fail);
  }
  if (act === "save-kb") return saveKb();
  if (act === "del-kb") {
    if (!confirm("删除这个知识库？切片与向量文件都会删除。")) return;
    return api(`/studio/knowledge/${encodeURIComponent(state.kbSel)}`, "DELETE")
      .then(async () => {
        state.kbSel = null;
        await loadKnowledge();
        render();
        toast("已删除");
      })
      .catch(fail);
  }
  if (act === "memory-review") return reviewMemory();
  if (act === "memory-apply") return applyMemory();
  if (act === "kb-ingest") return ingestKb();
  if (act === "kb-search") return searchKb();
  if (act === "refresh-kb") {
    return selectKb().then(render).catch(fail);
  }
  if (act === "kb-doc-del") {
    const docId = btn.dataset.doc;
    if (!confirm("删除这篇文档及其切片？")) return;
    return api(`/studio/knowledge/${encodeURIComponent(state.kbSel)}/delete-doc`, "POST", {
      docId,
    })
      .then(async () => {
        await loadKnowledge();
        render();
        toast("已删除");
      })
      .catch(fail);
  }
  if (act === "kb-reset") {
    if (!confirm("清空这个知识库的全部切片？")) return;
    return api(`/studio/knowledge/${encodeURIComponent(state.kbSel)}/reset`, "POST", {})
      .then(async () => {
        state.kbIngest = null;
        await loadKnowledge();
        render();
        toast("已清空");
      })
      .catch(fail);
  }
  if (act === "data-refresh") {
    state.dataLoaded = false;
    return loadData().then(render).catch(fail);
  }
  if (act === "part-add") {
    const name = ($("#part-name").value || "").trim();
    if (!name) return toast("零件名称要填", true);
    return api("/studio/parts", "POST", {
      partNo: ($("#part-no").value || "").trim(),
      name,
      cost: Number($("#part-cost").value || 0),
      amount: Number($("#part-amount").value || 0),
    })
      .then((d) => {
        state.parts = d.parts || [];
        render();
        toast("零件已添加");
      })
      .catch(fail);
  }
  if (act === "part-del") {
    if (!confirm("删除这个零件？")) return;
    return api(`/studio/parts/${btn.dataset.id}`, "DELETE")
      .then((d) => {
        state.parts = d.parts || [];
        render();
        toast("已删除");
      })
      .catch(fail);
  }
  if (act === "fault-add") {
    const name = ($("#fault-name").value || "").trim();
    if (!name) return toast("故障名要填", true);
    return api("/studio/faults", "POST", {
      name,
      content: ($("#fault-content").value || "").trim(),
      method: ($("#fault-method").value || "").trim(),
    })
      .then((d) => {
        state.faults = d.faults || [];
        render();
        toast("故障已添加");
      })
      .catch(fail);
  }
  if (act === "fault-del") {
    if (!confirm("删除这条故障？")) return;
    return api(`/studio/faults/${btn.dataset.id}`, "DELETE")
      .then((d) => {
        state.faults = d.faults || [];
        render();
        toast("已删除");
      })
      .catch(fail);
  }
  if (act === "mon-dept") {
    state.monNav = { dept: btn.dataset.id, subject: null, open: null };
    state.monSearch = "";
    return render();
  }
  if (act === "mon-staff") {
    state.monNav.subject = { type: "staff", id: btn.dataset.id, name: btn.dataset.name || "员工" };
    state.monNav.open = null;
    state.monSearch = "";
    return render();
  }
  if (act === "mon-cust") {
    state.monNav.subject = { type: "customer", id: btn.dataset.id, name: btn.dataset.name || "客户" };
    state.monNav.open = null;
    state.monSearch = "";
    return render();
  }
  if (act === "mon-visitor") {
    state.monNav.subject = { type: "visitor", id: btn.dataset.id, name: "访客（未登录）" };
    state.monNav.open = null;
    state.monSearch = "";
    return render();
  }
  if (act === "mon-back") {
    if (state.monNav.subject) state.monNav.subject = null;
    else state.monNav.dept = null;
    state.monNav.open = null;
    return render();
  }
  if (act === "mon-open") {
    state.monNav.open = state.monNav.open === btn.dataset.id ? null : btn.dataset.id;
    return render();
  }
  if (act === "refresh-monitor") {
    return loadMonitor().then(render).catch(fail);
  }
  if (act === "memory-refresh") {
    const agent = $("#mem-agent")?.value || state.memoryAgent || "cs";
    return loadMemory(agent).then(render).catch(fail);
  }
  if (act === "memory-add") {
    const text = ($("#mem-text")?.value || "").trim();
    if (!text) return toast("记忆内容不能为空", true);
    const agent = $("#mem-agent")?.value || state.memoryAgent || "cs";
    return api("/studio/memory", "POST", {
      agentId: agent,
      text,
      scope: $("#mem-scope")?.value || "agent",
      owner: ($("#mem-owner")?.value || "").trim(),
    })
      .then((d) => {
        state.memory = { ...(state.memory || {}), agent, items: d.items || [] };
        return loadMemory(agent);
      })
      .then(render)
      .catch(fail);
  }
  if (act === "memory-vis") {
    const rowEl = btn.closest("tr");
    const agent = $("#mem-agent")?.value || state.memoryAgent || "cs";
    return api(`/studio/memory/${btn.dataset.id}`, "POST", {
      agentId: agent,
      scope: rowEl?.querySelector(".mem-scope")?.value || "agent",
      owner: (rowEl?.querySelector(".mem-owner")?.value || "").trim(),
    })
      .then(() => loadMemory(agent))
      .then(render)
      .catch(fail);
  }
  if (act === "memory-del") {
    if (!confirm("删除这条记忆？")) return;
    const agent = $("#mem-agent")?.value || state.memoryAgent || "cs";
    return api(`/studio/memory/${btn.dataset.id}`, "DELETE")
      .then(() => loadMemory(agent))
      .then(render)
      .catch(fail);
  }
  if (act === "acc-refresh") {
    return api("/studio").then((d) => { state.doc = d.doc; render(); }).catch(fail);
  }
  if (act === "mail-room") {
    const next = btn.dataset.room || "group:company";
    if (next === state.mail.room) return;
    state.mail.room = next;
    return loadDeskThread().then(render).catch((error) => toast(error.message, true));
  }
  if (act === "mail-send") {
    const input = $("#mail-text");
    const text = (input?.value || "").trim();
    if (!text) return;
    return fetch("/api/desk/messages", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ room: state.mail.room, text }),
    })
      .then(async (res) => {
        if (!res.ok) throw new Error("消息没有发出去");
        if (input) input.value = "";
        await loadDeskThread();
        render();
      })
      .catch((error) => toast(error.message, true));
  }
  if (act === "staff-hire-open") {
    state.newAgent = null;
    state.optimize = null;
    state.chat.open = false;
    state.hire = { jobId: "", name: "", account: "", phone: "", title: "", password: "", deptName: "", deptRole: "" };
    return renderModal();
  }
  if (act === "staff-hire-close") {
    state.hire = null;
    return renderModal();
  }
  if (act === "staff-hire-job") {
    if (!state.hire) return;
    const prev = JOB_PRESETS.find((item) => item.id === state.hire.jobId);
    if (btn.dataset.id === "new") {
      if (!state.hire.title || (prev && state.hire.title === prev.title)) state.hire.title = "";
      state.hire.jobId = "new";
      return renderModal();
    }
    const job = JOB_PRESETS.find((item) => item.id === btn.dataset.id);
    if (!job) return;
    if (!state.hire.title || (prev && state.hire.title === prev.title)) state.hire.title = job.title;
    state.hire.jobId = job.id;
    return renderModal();
  }
  if (act === "staff-hire-save") {
    return hireStaff();
  }
  if (act === "acc-add") {
    const dept = $("#acc-dept").value;
    const body = {
      name: ($("#acc-name").value || "").trim(),
      account: ($("#acc-account").value || "").trim(),
      phone: ($("#acc-phone").value || "").trim(),
      title: ($("#acc-title").value || "").trim(),
      password: ($("#acc-pw").value || "").trim() || "123456",
    };
    if (!body.name || !body.account) return toast("姓名和账号要填", true);
    return api(`/studio/agents/${encodeURIComponent(dept)}/staff`, "POST", body)
      .then(async (d) => {
        state.doc = (await api("/studio")).doc;
        render();
        toast(`已录入 ${body.name}（${body.account}）`);
      })
      .catch(fail);
  }
  if (act === "acc-toggle") {
    const dept = btn.dataset.dept;
    const id = btn.dataset.id;
    const enabled = btn.dataset.enabled === "1";
    return api(`/studio/agents/${encodeURIComponent(dept)}/staff/${encodeURIComponent(id)}/toggle`, "POST", { enabled: !enabled })
      .then(async () => { state.doc = (await api("/studio")).doc; render(); toast(enabled ? "已停用" : "已启用"); })
      .catch(fail);
  }
  if (act === "acc-del") {
    if (!confirm(`删除员工「${btn.dataset.name}」？账号会立即失效。`)) return;
    if (state.desk && state.desk.id === btn.dataset.id) state.desk = null;
    return api(`/studio/agents/${encodeURIComponent(btn.dataset.dept)}/staff/${encodeURIComponent(btn.dataset.id)}`, "DELETE")
      .then(async () => { state.doc = (await api("/studio")).doc; render(); toast("已删除"); })
      .catch(fail);
  }
  if (act === "acc-edit") {
    state.staffEdit = { dept: btn.dataset.dept, id: btn.dataset.id };
    return render();
  }
  if (act === "acc-edit-cancel") {
    state.staffEdit = null;
    return render();
  }
  if (act === "acc-edit-save") {
    const body = {
      name: ($("#edit-name").value || "").trim(),
      account: ($("#edit-account").value || "").trim(),
      phone: ($("#edit-phone").value || "").trim(),
      title: ($("#edit-title").value || "").trim(),
    };
    if (!body.name || !body.account) return toast("姓名和账号要填", true);
    return api(`/studio/agents/${encodeURIComponent(btn.dataset.dept)}/staff/${encodeURIComponent(btn.dataset.id)}`, "POST", body)
      .then(async () => {
        state.doc = (await api("/studio")).doc;
        state.staffEdit = null;
        render();
        toast("员工资料已更新");
      })
      .catch(fail);
  }
  if (act === "reset-pw") {
    const pwd = prompt(`给「${btn.dataset.name || "账号"}」设置新密码（至少 6 位）`, "123456");
    if (!pwd) return;
    if (pwd.length < 6) return toast("密码至少 6 位", true);
    const kind = btn.dataset.kind;
    const url = kind === "customer"
      ? `/studio/customers/${encodeURIComponent(btn.dataset.id)}/password`
      : `/studio/agents/${encodeURIComponent(btn.dataset.dept)}/staff/${encodeURIComponent(btn.dataset.id)}/password`;
    return api(url, "POST", { password: pwd })
      .then(async () => { state.doc = (await api("/studio")).doc; render(); toast("密码已重置"); })
      .catch(fail);
  }
  if (act === "add-rule") {
    const a = currentAgent();
    a.rules.push({ id: nid("r_"), title: "", content: "", enabled: true, tags: [] });
    markDirty();
    return render();
  }
  if (act === "del-rule") {
    currentAgent().rules.splice(i, 1);
    markDirty();
    return render();
  }
  if (act === "toggle-skill-edit") {
    const i = Number(btn.dataset.i);
    state.skillEdit = state.skillEdit === i ? null : i;
    return render();
  }
  if (act === "plugin-tab") {
    state.pluginTab = btn.dataset.tab;
    state.skillEdit = null;
    return render();
  }
  if (act === "toggle-skill-gallery") {
    state.skillGallery = !state.skillGallery;
    return render();
  }
  if (act === "add-repo-skill") {
    const raw = ($("#skill-repo-url")?.value || "").trim();
    const m = raw.match(/github\.com\/([\w.-]+)\/([\w.-]+)/i);
    if (!m) return toast("填一个 GitHub 仓库地址，例如 https://github.com/anthropics/skills", true);
    const a = currentAgent();
    a.skills.push({
      id: nid("s_"),
      name: m[2],
      kind: "prompt",
      config: `来源：https://github.com/${m[1]}/${m[2]}\n按仓库里的 SKILL.md / README 执行；先读说明，再按步骤做。`,
      enabled: true,
    });
    markDirty();
    return render();
  }
  if (act === "add-catalog-skill") {
    const g = GITHUB_SKILLS[Number(btn.dataset.i)];
    if (!g) return;
    const a = currentAgent();
    a.skills.push({
      id: nid("s_"),
      name: g.name,
      kind: "prompt",
      config: `来源：${g.url}\n用途：${g.desc}\n按该仓库 SKILL.md 的步骤执行；需要细节时先读仓库说明再动手。`,
      enabled: true,
    });
    markDirty();
    return render();
  }
  if (act === "refresh-local-skills") {
    return loadLocalSkills().catch(fail);
  }
  if (act === "assign-local-skill") {
    const a = currentAgent();
    const path = btn.dataset.path || "";
    const name = btn.dataset.name || path;
    if (!a || !path) return;
    const config = "file:" + path;
    if (a.skills.some((s) => String(s.config || "").trim() === config)) return toast("这个技能已经分配了");
    a.skills.push({ id: nid("s_"), name, kind: "prompt", config, enabled: true });
    markDirty();
    toast(`已把「${name}」分配给 ${a.name}`);
    return saveAgent().then(() => loadLocalSkills());
  }
  if (act === "add-skill") {
    currentAgent().skills.push({ id: nid("s_"), name: "", kind: "prompt", config: "", enabled: true });
    markDirty();
    return render();
  }
  if (act === "del-skill") {
    currentAgent().skills.splice(i, 1);
    markDirty();
    return render();
  }
  if (act === "add-step") {
    const w = currentWorkflow();
    w.steps.push({
      id: nid("st_"),
      name: "新步骤",
      kind: "task",
      agentId: state.doc.agents[0]?.id || "",
      instructions: "",
      inputs: "",
      outputs: "",
      approval: false,
      sla: "",
      enabled: true,
      sqlProjectId: state.doc.sqlProjects[0]?.id || "",
      sql: "",
    });
    markDirty();
    return render();
  }
  if (act === "del-step") {
    currentWorkflow().steps.splice(i, 1);
    markDirty();
    return render();
  }
  if (act === "step-up" || act === "step-down") {
    const w = currentWorkflow();
    const j = act === "step-up" ? i - 1 : i + 1;
    if (j < 0 || j >= w.steps.length) return;
    [w.steps[i], w.steps[j]] = [w.steps[j], w.steps[i]];
    markDirty();
    return render();
  }
  if (act === "add-agent") {
    state.newAgent = { mode: "pick" };
    return renderModal();
  }
  if (act === "new-agent-close") {
    state.newAgent = null;
    return renderModal();
  }
  if (act === "workbench-redesign") {
    const a = currentAgent();
    if (!a) return;
    state.newAgent = {
      mode: "wizard",
      editAgentId: a.id,
      layout: a.workbench?.layout || "three-pane",
      modules: a.workbench?.modules || ["files", "editor", "chat"],
      previewTypes: a.workbench?.previewTypes || ["txt", "md", "png", "pdf"],
      customExt: "",
    };
    return renderModal();
  }
  if (act === "new-agent-custom") {
    state.newAgent = {
      mode: "wizard",
      layout: "three-pane",
      modules: ["files", "editor", "chat"],
      previewTypes: ["txt", "md", "png", "pdf"],
      customExt: "",
    };
    return renderModal();
  }
  if (act === "new-agent-back") {
    state.newAgent = { mode: "pick" };
    return renderModal();
  }
  if (act === "new-agent-wizard-generate") {
    return createAgentFromWizard();
  }
  if (act === "new-agent-preset") {
    const base = (state.doc.agents || []).find((x) => x.id === btn.dataset.id);
    if (!base) return toast("预设部门不存在", true);
    const a = JSON.parse(JSON.stringify(base));
    a.id = nid("ag_");
    a.name = uniqueAgentName(base.name);
    a.staff = [];
    a.enabled = true;
    if (!a.workbench || !a.workbench.template) a.workbench = workbenchFallback(a.id);
    state.doc.agents.push(a);
    state.sel.agents = a.id;
    state.tab = "agents";
    state.newAgent = null;
    markDirty();
    return render();
  }
  if (act === "add-workflow") {
    const w = {
      id: nid("wf_"),
      name: "新工作流",
      description: "",
      trigger: "手动运行",
      enabled: true,
      steps: [
        {
          id: nid("st_"),
          name: "第一步",
          kind: "task",
          agentId: state.doc.agents[0]?.id || "",
          instructions: "",
          inputs: "",
          outputs: "",
          approval: false,
          sla: "",
          enabled: true,
          sqlProjectId: state.doc.sqlProjects[0]?.id || "",
          sql: "",
        },
      ],
      updatedAt: Date.now(),
    };
    state.doc.workflows.push(w);
    state.sel.workflows = w.id;
    markDirty();
    return render();
  }
  if (act === "add-sql") {
    const p = {
      id: nid("sp_"),
      name: "新 SQL 项目",
      purpose: "",
      dialect: "sqlite",
      ddl: "CREATE TABLE IF NOT EXISTS notes (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  body TEXT NOT NULL,\n  at TEXT NOT NULL\n);",
      notes: "## 作用\n\n## 怎么用\n\n## 怎么写\n",
      tables: [],
      updatedAt: Date.now(),
    };
    state.doc.sqlProjects.push(p);
    state.sel.sql = p.id;
    state.schema = [];
    state.audit = [];
    markDirty();
    return render();
  }
  if (act === "del-agent") return deleteEntity("agents", currentAgent().id);
  if (act === "del-workflow") return deleteEntity("workflows", currentWorkflow().id);
  if (act === "del-sql") return deleteEntity("sql", currentSql().id);
  if (act === "run-workflow") {
    if (state.dirty && !confirm("有未保存的修改，运行时用的是已保存的版本。继续？")) return;
    return runWorkflow(currentWorkflow().id);
  }
  if (act === "run-selfcheck") return runWorkflow("wf_agent_selfcheck");
  if (act === "refresh-schema") {
    await refreshSql(currentSql().id);
    $("#schema").innerHTML = renderSchema(currentSql());
    toast("结构已刷新");
    return;
  }
  if (act === "save-tables") {
    const p = currentSql();
    return api("/studio/sql", "POST", p)
      .then((data) => {
        state.doc = data.doc;
        state.dirty = false;
        toast("字段说明已保存");
      })
      .catch(fail);
  }
  if (act === "rebuild-sql") {
    const p = currentSql();
    if (!confirm(`重建「${p.name}」：会删除库里所有数据，只保留 DDL。继续？`)) return;
    try {
      const data = await api(`/studio/sql/${p.id}/rebuild`, "POST", {});
      state.schema = data.tables || [];
      state.consoleResult = null;
      const audit = await api(`/studio/sql/${p.id}/audit`).catch(() => ({ entries: [] }));
      state.audit = audit.entries || [];
      render();
      toast("数据库已重建");
    } catch (e) {
      toast(e.message, true);
    }
    return;
  }
  if (act === "col-open") {
    state.editCol = { table: btn.dataset.table, name: btn.dataset.col };
    state.addColFor = null;
    refreshSchemaDom();
    return;
  }
  if (act === "col-cancel" || act === "col-add-cancel") {
    state.editCol = null;
    state.addColFor = null;
    refreshSchemaDom();
    return;
  }
  if (act === "col-add-open") {
    state.addColFor = btn.dataset.table;
    state.editCol = null;
    refreshSchemaDom();
    return;
  }
  if (act === "col-save") {
    const card = btn.closest(".table-card");
    const name = card.querySelector(".edit-name").value.trim();
    const kind = card.querySelector(".edit-type").value;
    const notNull = card.querySelector(".edit-nn").checked;
    const purpose = card.querySelector(".edit-purpose").value;
    const table = btn.dataset.table;
    const column = btn.dataset.col;
    if (!name) return toast("字段名不能为空", true);
    const t = state.schema.find((x) => x.name === table);
    const pk = !!t?.columns.find((c) => c.name === column)?.pk;
    return schemaEdit({
      action: "alter_column",
      table,
      column,
      new: { name, kind, notNull, pk, purpose },
    });
  }
  if (act === "col-drop") {
    const table = btn.dataset.table;
    const column = btn.dataset.col;
    if (!confirm(`删除字段「${table}.${column}」？该列数据会丢失。`)) return;
    return schemaEdit({ action: "drop_column", table, column });
  }
  if (act === "col-add-save") {
    const card = btn.closest(".table-card");
    const name = card.querySelector(".new-name").value.trim();
    const kind = card.querySelector(".new-type").value;
    const notNull = card.querySelector(".new-nn").checked;
    const purpose = card.querySelector(".new-purpose").value;
    if (!name) return toast("字段名不能为空", true);
    return schemaEdit({
      action: "add_column",
      table: btn.dataset.table,
      column: { name, kind, notNull, pk: false, purpose },
    });
  }
  if (act === "drop-table") {
    const table = btn.dataset.table;
    if (!confirm(`删除表「${table}」？表结构和数据都会删掉。`)) return;
    return schemaEdit({ action: "drop_table", table });
  }
  if (act === "table-add-open") {
    state.addTable = true;
    state.editCol = null;
    state.addColFor = null;
    state.newTable = {
      name: "",
      purpose: "",
      columns: [
        { name: "id", kind: "INTEGER", pk: true, notNull: false },
        { name: "", kind: "TEXT", pk: false, notNull: false },
      ],
    };
    refreshSchemaDom();
    return;
  }
  if (act === "table-add-cancel") {
    state.addTable = false;
    state.newTable = null;
    refreshSchemaDom();
    return;
  }
  if (act === "nt-add") {
    state.newTable.columns.push({ name: "", kind: "TEXT", pk: false, notNull: false });
    refreshSchemaDom();
    return;
  }
  if (act === "nt-del") {
    state.newTable.columns.splice(Number(btn.dataset.i), 1);
    refreshSchemaDom();
    return;
  }
  if (act === "table-add-save") {
    const nt = state.newTable;
    const name = (nt?.name || "").trim();
    const columns = (nt?.columns || [])
      .map((c) => ({ ...c, name: c.name.trim() }))
      .filter((c) => c.name);
    if (!name) return toast("表名不能为空", true);
    if (!columns.length) return toast("至少要有一个字段", true);
    return schemaEdit({ action: "add_table", table: name, purpose: nt.purpose, columns });
  }
  if (act === "exec-sql") return execSql();
});

/* -------------------------------------------------------------- 知识库 */

async function loadKnowledge() {
  const data = await api("/studio/knowledge");
  state.kbList = data.data || [];
  if (!state.kbSel || !state.kbList.some((x) => x.kb.id === state.kbSel)) {
    state.kbSel = state.kbList[0]?.kb.id || null;
  }
  if (state.kbSel) await selectKb();
}

async function selectKb() {
  if (!state.kbSel) {
    state.kbDocs = [];
    state.kbStats = {};
    return;
  }
  const data = await api(`/studio/knowledge/${encodeURIComponent(state.kbSel)}/docs`);
  state.kbDocs = data.docs || [];
  state.kbStats = data.stats || {};
}

function currentKbEntry() {
  return state.kbList.find((x) => x.kb.id === state.kbSel) || null;
}

function renderKnowledgePanel() {
  const entry = currentKbEntry();
  if (!entry) {
    $("#panel").innerHTML = `<div class="empty">左侧新建一个知识库。每个知识库一个 SQLite 文件，存切片与向量。</div>`;
    return;
  }
  const kb = entry.kb;
  const stats = entry.stats || state.kbStats || {};
  const hits = state.kbHits;
  $("#panel").innerHTML = `
    <div class="panel-head">
      <div>
        <h1>${esc(kb.name)}</h1>
        <div class="sub">
          ${kb.dim} 维 · ${esc(kb.model)} · ${esc(kb.api)} ·
          ${stats.docs ?? state.kbStats.docs ?? 0} 文档 /
          ${stats.chunks ?? state.kbStats.chunks ?? 0} 切片
        </div>
      </div>
      <div class="row">
        <button class="ghost danger" data-act="del-kb">删除库</button>
        <button class="primary" data-act="save-kb">保存配置</button>
      </div>
    </div>

    ${memoryReviewBlock()}

    <div class="grid2">
      <div class="block">
        <header><h3>向量模型（只用于知识切片与检索）</h3><span class="hint">不参与对话；对话模型在「Agent 配置 → 对话模型接入」。不可用时退回本地哈希向量并标注来源</span></header>
        <label class="field"><span>名称</span><input id="k-name" type="text" value="${esc(kb.name)}" /></label>
        <label class="field" style="margin-top:8px"><span>用途</span><input id="k-purpose" type="text" value="${esc(kb.purpose)}" /></label>
        <div class="grid2" style="margin-top:8px">
          <label class="field"><span>接口</span>
            <select id="k-api">
              ${["ollama", "openai", "local"].map((v) => `<option value="${v}" ${kb.api === v ? "selected" : ""}>${v}</option>`).join("")}
            </select>
          </label>
          <label class="field"><span>Base URL</span><input id="k-base" type="text" value="${esc(kb.baseUrl)}" placeholder="http://127.0.0.1:11434" /></label>
          <label class="field"><span>模型</span><input id="k-model" type="text" value="${esc(kb.model)}" placeholder="embeddinggemma-2:latest" /></label>
          <label class="field"><span>维度</span><input id="k-dim" type="number" min="64" max="3072" value="${kb.dim}" /></label>
        </div>
        <label class="field" style="margin-top:8px"><span>API Key（留空表示本机 Ollama）</span><input id="k-key" type="password" value="${esc(kb.apiKey)}" autocomplete="off" /></label>
        <label class="field" style="margin-top:8px"><span>备注</span><textarea id="k-notes" rows="2">${esc(kb.notes)}</textarea></label>
        <div class="row" style="margin-top:10px">
          <button class="small danger" data-act="kb-reset">清空向量库</button>
          <span class="hint">${esc(stats.path || "")}</span>
        </div>
      </div>

      <div class="block">
        <header><h3>管理员交付的知识：切片入库</h3><span class="hint">粘贴或导入的文本只由「向量模型」切片与嵌入；先按段落聚合，再按上限硬切并保留重叠</span></header>
        <label class="field"><span>标题</span><input id="k-title" type="text" placeholder="如：产品与工况手册" /></label>
        <label class="field" style="margin-top:8px"><span>正文</span>
          <textarea id="k-text" rows="9" placeholder="粘贴手册、FAQ、口径……"></textarea>
        </label>
        <div class="grid2" style="margin-top:8px">
          <label class="field"><span>切片上限（字符）</span><input id="k-max" type="number" min="120" max="4000" value="600" /></label>
          <label class="field"><span>重叠（字符）</span><input id="k-overlap" type="number" min="0" max="400" value="80" /></label>
        </div>
        <div class="row" style="margin-top:10px">
          <button class="primary small" data-act="kb-ingest">切片并入库</button>
          ${state.kbIngest ? `<span class="hint">${esc(state.kbIngest)}</span>` : ""}
        </div>
      </div>
    </div>

    <div class="block">
      <header><h3>文档</h3><span class="hint">删除会同时删掉该文档的全部切片</span>
        <span class="grow"></span>
        <input id="kb-search" class="search-box" type="text" placeholder="搜索文档标题 / 来源…" value="${esc(state.kbSearch || "")}" />
        <button class="small" data-act="refresh-kb">刷新</button></header>
      ${
        state.kbDocs.length
          ? `<table class="table"><thead><tr><th>标题</th><th>切片</th><th>模型</th><th>来源</th><th>时间</th><th></th></tr></thead><tbody>
              ${state.kbDocs
                .map(
                  (d) => `<tr class="kb-doc-row" data-search="${esc(
                    [d.title, d.source, d.model].join(" ")
                  )}">
                    <td>${esc(d.title)}</td>
                    <td>${d.chunks}</td>
                    <td class="mono">${esc(d.model)}</td>
                    <td class="mono" style="max-width:260px;overflow:hidden;text-overflow:ellipsis">${esc(d.source)}</td>
                    <td class="mono">${esc(d.at)}</td>
                    <td><button class="ghost danger small" data-act="kb-doc-del" data-doc="${esc(d.id)}">删除</button></td>
                  </tr>`
                )
                .join("")}
            </tbody></table>`
          : `<div class="empty">还没有文档。左侧粘贴内容后入库。</div>`
      }
      <div id="kb-no-hit" class="hint" style="display:none;padding-top:8px">没有匹配的文档。</div>
    </div>

    <div class="block">
      <header><h3>检索</h3><span class="hint">余弦相似度，按 topK 返回切片</span></header>
      <div class="row">
        <input id="k-query" type="text" style="flex:1" placeholder="如：矿卡 10L 怎么选" />
        <input id="k-topk" type="number" min="1" max="20" value="4" style="width:80px" />
        <button class="primary" data-act="kb-search">检索</button>
      </div>
      <div style="margin-top:10px">
        ${
          hits
            ? hits.length
              ? hits
                  .map(
                    (h) => `<div class="card">
                      <div class="row"><b>${esc(h.title)}</b><span class="hint">片段 ${h.chunkIndex}</span>
                        <span class="grow"></span><span class="mono">score ${Number(h.score).toFixed(4)}</span></div>
                      <pre class="mono" style="white-space:pre-wrap;margin:8px 0 0">${esc(h.text)}</pre>
                    </div>`
                  )
                  .join("")
              : `<div class="empty">没有命中。换关键词或先入库。</div>`
            : `<div class="hint">输入关键词后检索；未配置 Ollama 时会用本地哈希向量（结果可复现但语义较弱）。</div>`
        }
      </div>
    </div>
  `;

  const kbBind = (sel, fn, ev = "input") => {
    const el = $(sel);
    if (el) el.addEventListener(ev, () => { fn(el); });
  };
  kbBind("#k-name", (el) => (kb.name = el.value));
  kbBind("#k-purpose", (el) => (kb.purpose = el.value));
  kbBind("#k-api", (el) => (kb.api = el.value), "change");
  kbBind("#k-base", (el) => (kb.baseUrl = el.value));
  kbBind("#k-model", (el) => (kb.model = el.value));
  kbBind("#k-dim", (el) => (kb.dim = Number(el.value) || 768));
  kbBind("#k-key", (el) => (kb.apiKey = el.value));
  kbBind("#k-notes", (el) => (kb.notes = el.value));

  $$("[data-mem-row]").forEach((row) => {
    const item = (state.memoryReview?.items || []).find((entry) => entry.id === row.dataset.memRow);
    if (!item) return;
    row.querySelector("[data-mem-keep]")?.addEventListener("change", (event) => {
      item.keep = event.target.checked;
    });
    row.querySelector("[data-mem-rank]")?.addEventListener("change", (event) => {
      item.importance = event.target.value;
    });
    row.querySelector("[data-mem-cat]")?.addEventListener("input", (event) => {
      item.category = event.target.value;
    });
    row.querySelector("[data-mem-kb]")?.addEventListener("change", (event) => {
      item.knowledgeId = event.target.value;
    });
  });

  const search = $("#kb-search");
  if (search) {
    search.addEventListener("input", () => {
      state.kbSearch = search.value;
      const q = search.value.trim().toLowerCase();
      let shown = 0;
      $$(".kb-doc-row").forEach((row) => {
        const hit = !q || (row.dataset.search || "").toLowerCase().includes(q);
        row.style.display = hit ? "" : "none";
        if (hit) shown += 1;
      });
      const none = $("#kb-no-hit");
      if (none) none.style.display = q && !shown ? "" : "none";
    });
  }
}

/* ------------------------------------------------------------ 优化 / 对话 */

const WORKBENCH_LAYOUTS = [
  { id: "three-pane", name: "三栏", desc: "文件树 / 编辑器 / Agent 对话" },
  { id: "split", name: "双栏", desc: "工作区 / 对话，适合核价与审批" },
  { id: "editor-first", name: "编辑器优先", desc: "图纸与报告占主区，对话收起" },
  { id: "board-first", name: "看板优先", desc: "订单与物流看板在前，文件在侧" },
];
const WORKBENCH_MODULES = [
  ["files", "文件树"], ["editor", "编辑器"], ["chat", "Agent 对话"],
  ["orders", "订单"], ["sql", "SQL"], ["approvals", "审批"],
  ["knowledge", "知识库"], ["monitor", "监控"], ["map", "物流地图"], ["terminal", "终端"],
];
const WORKBENCH_PREVIEWS = [
  ["text", "文本 / Markdown", ["txt", "md"]],
  ["image", "图片", ["png", "jpg", "jpeg", "webp", "svg"]],
  ["pdf", "PDF · 阅读和复制", ["pdf"]],
  ["office", "Office · 读写副本", ["docx", "xlsx", "pptx"]],
  ["data", "CSV / JSON", ["csv", "json"]],
  ["cad", "CAD / 3D", ["dwg", "dxf", "step", "stp"]],
];

function workbenchFallback(id) {
  return {
    template: id || "custom",
    layout: "three-pane",
    modules: ["files", "editor", "chat"],
    filePlugin: "builtin",
    previewTypes: ["txt", "md", "png", "pdf"],
    customExtensions: [],
    theme: "light",
    generatedBy: "fallback",
  };
}

function renderWorkbenchWizard(modal) {
  const w = state.newAgent;
  modal.classList.remove("hidden");
  modal.innerHTML = `
    <div class="modal-card workbench-wizard">
      <header class="modal-head">
        <div><h2>自定义部门工作台</h2><span class="hint">按布局、功能和文件预览组装。预览只打开沙箱副本。</span></div>
        <span class="grow"></span>
        <button class="ghost" data-act="new-agent-close">关闭</button>
      </header>
      <div class="modal-body">
        <section class="wizard-section">
          <h3><span>1</span>布局</h3>
          <div class="wizard-layouts">
            ${WORKBENCH_LAYOUTS.map((l) => `<label class="wizard-choice ${w.layout === l.id ? "on" : ""}">
              <input type="radio" name="wb-layout" value="${l.id}" ${w.layout === l.id ? "checked" : ""} />
              <b>${l.name}</b><span>${l.desc}</span>
            </label>`).join("")}
          </div>
        </section>
        <section class="wizard-section">
          <h3><span>2</span>功能模块</h3>
          <div class="wizard-checks">
            ${WORKBENCH_MODULES.map(([id, name]) => `<label><input type="checkbox" data-wb-module value="${id}" ${w.modules.includes(id) ? "checked" : ""} /> ${name}</label>`).join("")}
          </div>
        </section>
        <section class="wizard-section">
          <h3><span>3</span>文件预览插件</h3>
          <p class="hint">内置插件负责常见格式；要什么文件类型就勾什么，也可以在下面直接加扩展名。</p>
          <div class="wizard-checks">
            ${WORKBENCH_PREVIEWS.map(([id, name, exts]) => `<label><input type="checkbox" data-wb-preview value="${exts.join(",")}" ${exts.some((x) => w.previewTypes.includes(x)) ? "checked" : ""} /> ${name}<small>${exts.join(" / ")}</small></label>`).join("")}
          </div>
          <label class="field" style="margin-top:10px"><span>自定义扩展名（逗号分隔）</span>
            <input id="wb-custom-ext" type="text" value="${esc(w.customExt || "")}" placeholder="例如：ofd, dwg, step, 7z" />
          </label>
        </section>
        <div class="wizard-note">生成后仍可在 Agent 配置页里改；文件预览插件会记录在工作台配置中。</div>
      </div>
      <div class="modal-foot">
        <button class="ghost" data-act="new-agent-back">返回预设</button>
        <span class="grow"></span>
        <button class="primary" data-act="new-agent-wizard-generate">管理员 Agent 生成并创建</button>
      </div>
    </div>`;
}

async function createAgentFromWizard() {
  const layout = document.querySelector('input[name="wb-layout"]:checked')?.value || "three-pane";
  const modules = $$("[data-wb-module]:checked").map((x) => x.value);
  const previewTypes = $$("[data-wb-preview]:checked").flatMap((x) => x.value.split(","));
  const customExtensions = ($("#wb-custom-ext")?.value || "")
    .split(/[,，\s]+/)
    .map((x) => x.trim().replace(/^\./, "").toLowerCase())
    .filter(Boolean);
  if (!modules.length) return toast("至少选一个功能模块", true);
  try {
    const data = await api("/studio/workbench/generate", "POST", {
      layout,
      modules,
      previewTypes,
      customExtensions,
      theme: "light",
    });
    if (state.newAgent?.editAgentId) {
      const target = state.doc.agents.find((x) => x.id === state.newAgent.editAgentId);
      if (!target) throw new Error("当前 Agent 不存在");
      target.workbench = data.workbench;
      state.newAgent = null;
      markDirty();
      render();
      toast("工作台已重新生成");
      return saveAgent();
    }
    const template = (state.doc.agents || []).find((x) => x.id !== "admin") || {};
    const a = JSON.parse(JSON.stringify(template));
    a.id = nid("ag_");
    a.name = uniqueAgentName("新 Agent");
    a.role = "";
    a.systemPrompt = "";
    a.enabled = true;
    a.rules = [];
    a.skills = [];
    a.staff = [];
    a.tools = [];
    a.workbench = data.workbench;
    if (a.provider) a.provider.apiKey = "";
    state.doc.agents.push(a);
    state.sel.agents = a.id;
    state.tab = "agents";
    state.newAgent = null;
    markDirty();
    render();
    toast("管理员 Agent 已生成工作台");
  } catch (e) {
    toast(e.message, true);
  }
}

function newDeptPrompt(name, role) {
  const duty = role ? `管理员写下的职能是：${role}。` : "管理员还没有写具体职能。";
  return `你是清排智造的${name}助手。你是助手，不自称是现场的人。\n职责：${duty}只处理这个部门的事，只使用这次对话里已经给出的资料和记忆。\n风险：编产品参数、价格、成本、报价或验收标准；把没写明的步骤说成已经确定；改其他部门的数据。\n应对处理方法：资料或记忆里没有的写待确认，交给人。不改其他部门的源文件，不把插件说成已经上传到主机。\n交流时的方式：短句。先结论，再依据。一次只问一个必要问题。\n回顾：每一轮开口前，先回顾与这次对话有关的资料和记忆。先对上已有内容再回答。对不上的不补。`;
}

function stampDates(root) {
  (root || document).querySelectorAll('input[type="date"], input[type="time"], input[type="datetime-local"]').forEach((el) => {
    el.lang = "en-CA";
    if (el.dataset.pickerBound) return;
    el.dataset.pickerBound = "1";
    el.addEventListener("click", () => {
      if (typeof el.showPicker !== "function") return;
      try {
        el.showPicker();
      } catch {
        /* 选择器已经打开 */
      }
    });
  });
}

function noteContent(agent, which) {
  const id = which === "user" ? "user" : "memory";
  const title = which === "user" ? "USER" : "MEMORY";
  const hit = (agent.rules || []).find((rule) => rule.id === id || rule.title === title);
  if (hit) return hit.content || "";
  if (which === "user") return "";
  return (agent.rules || [])
    .filter((rule) => rule.id !== "user" && rule.title !== "USER")
    .map((rule) => rule.content)
    .filter(Boolean)
    .join("\n");
}

function deptTools(id) {
  const row = (toolId, name) => ({
    id: toolId,
    name,
    kind: "builtin",
    method: "GET",
    url: "",
    headers: "{}",
    body: "",
    timeoutMs: 3000,
    cacheTtlMs: 0,
    enabled: true,
  });
  const pack = (items) => items.map(([toolId, name]) => row(toolId, name));
  const table = {
    cs: [["bills.lookup", "查账单"], ["bills.write", "改账单"], ["chats.read", "读聊天记录"], ["memory.read", "读部门记忆"], ["parts.lookup", "查零件价"], ["catalog.search", "查产品目录"]],
    finance: [["bills.lookup", "查账单"], ["chats.read", "读聊天记录"], ["memory.read", "读部门记忆"]],
    procurement: [["bills.lookup", "查账单"], ["parts.lookup", "查零件价"], ["catalog.search", "查产品目录"], ["memory.read", "读部门记忆"]],
    manufacturing: [["bills.lookup", "查账单"], ["faults.lookup", "查故障"], ["memory.read", "读部门记忆"]],
    quality: [["bills.lookup", "查账单"], ["faults.lookup", "查故障"], ["memory.read", "读部门记忆"]],
    delivery: [["bills.lookup", "查账单"], ["faults.lookup", "查故障"], ["chats.read", "读聊天记录"], ["memory.read", "读部门记忆"]],
    warehouse: [["bills.lookup", "查账单"], ["parts.lookup", "查零件价"], ["memory.read", "读部门记忆"]],
    hr: [["chats.read", "读聊天记录"], ["memory.read", "读部门记忆"], ["clock", "当前时间"]],
    rd: [["bills.lookup", "查账单"], ["catalog.search", "查产品目录"], ["memory.read", "读部门记忆"]],
    it: [["memory.read", "读部门记忆"], ["clock", "当前时间"]],
    admin: [["chats.read", "读聊天记录"], ["memory.read", "读部门记忆"], ["bills.lookup", "查账单"]],
  };
  return pack(table[id] || [["memory.read", "读部门记忆"], ["bills.lookup", "查账单"], ["clock", "当前时间"]]);
}

function blankJobAgent(job) {
  const base = (state.doc.agents || []).find((item) => item.id !== "admin") || {};
  const agent = JSON.parse(JSON.stringify(base));
  agent.id = job.id;
  agent.name = job.name;
  agent.role = job.role;
  agent.systemPrompt = job.prompt;
  agent.enabled = true;
  agent.rules = [
    { id: "memory", title: "MEMORY", content: "先给结论。资料里没有的数字、价格、交期和验收标准写待确认，不补。\n改价、过账、发布插件、改部门源文件，都交给人。", enabled: true, tags: [] },
    { id: "user", title: "USER", content: "", enabled: true, tags: [] },
  ];
  agent.staff = [];
  agent.skills = (agent.skills || []).filter((skill) => !["s_docx", "s_ppt", "s_excel", "s_sql", "s_office"].includes(skill.id));
  agent.tools = deptTools(job.id);
  agent.temperature = 0.3;
  agent.model = agent.model || "deepseek-chat";
  if (agent.provider) {
    agent.provider.apiKey = "";
    agent.provider.model = agent.provider.model || "deepseek-chat";
    agent.provider.temperature = 0.3;
  }
  if (!agent.workbench || !agent.workbench.template) agent.workbench = workbenchFallback(job.id);
  if (agent.context) {
    agent.context.instructions = job.role;
    if (String(job.id).startsWith("ag_")) agent.context.knowledgeIds = [];
  }
  return agent;
}

async function hireStaff() {
  const hire = state.hire;
  if (hire?.jobId === "new") return hireNewDepartment();
  const job = JOB_PRESETS.find((item) => item.id === hire?.jobId);
  if (!job) return toast("先选一个职位", true);
  const body = {
    name: ($("#hire-name")?.value || "").trim(),
    account: ($("#hire-account")?.value || "").trim(),
    phone: ($("#hire-phone")?.value || "").trim(),
    title: ($("#hire-title")?.value || "").trim() || job.title,
    password: ($("#hire-password")?.value || "").trim() || "123456",
  };
  if (!body.name || !body.account) return toast("姓名和账号要填", true);
  if (body.password.length < 6) return toast("初始口令至少 6 位", true);
  try {
    const existing = (state.doc.agents || []).find((item) => item.id === job.id);
    if (!existing) {
      const saved = await api("/studio/agents", "POST", blankJobAgent(job));
      state.doc = saved.doc;
    }
    await api(`/studio/agents/${encodeURIComponent(job.id)}/staff`, "POST", body);
    state.doc = (await api("/studio")).doc;
    state.hire = null;
    render();
    toast(existing ? `已新增 ${body.name}，账号写进已有的 ${job.name} Agent` : `已新增 ${body.name}，并按这个职位的提示词新建了 ${job.name} Agent`);
  } catch (e) {
    toast(e.message, true);
  }
}

async function hireNewDepartment() {
  const hire = state.hire;
  const deptName = ($("#hire-dept-name")?.value || hire.deptName || "").trim();
  const deptRole = ($("#hire-dept-role")?.value || hire.deptRole || "").trim();
  const body = {
    name: ($("#hire-name")?.value || "").trim(),
    account: ($("#hire-account")?.value || "").trim(),
    phone: ($("#hire-phone")?.value || "").trim(),
    title: ($("#hire-title")?.value || "").trim() || deptName,
    password: ($("#hire-password")?.value || "").trim() || "123456",
  };
  if (!deptName) return toast("部门名称要填", true);
  if (!body.name || !body.account) return toast("姓名和账号要填", true);
  if (body.password.length < 6) return toast("初始口令至少 6 位", true);
  const job = {
    id: nid("ag_"),
    name: uniqueAgentName(deptName),
    role: deptRole || deptName,
    title: body.title,
    prompt: newDeptPrompt(deptName, deptRole),
  };
  try {
    const saved = await api("/studio/agents", "POST", blankJobAgent(job));
    state.doc = saved.doc;
    await api(`/studio/agents/${encodeURIComponent(job.id)}/staff`, "POST", body);
    state.doc = (await api("/studio")).doc;
    state.hire = null;
    render();
    toast(`已新增 ${body.name}，并新建了 ${job.name} Agent`);
  } catch (e) {
    toast(e.message, true);
  }
}

function renderHireModal(modal) {
  const hire = state.hire;
  const job = JOB_PRESETS.find((item) => item.id === hire.jobId);
  const exists = job && (state.doc?.agents || []).some((item) => item.id === job.id);
  modal.classList.remove("hidden");
  modal.innerHTML = `
    <div class="modal-card preset-modal">
      <header class="modal-head">
        <div><h2>新增员工</h2><span class="hint">先选职位，或新建一个部门 Agent，再填账号。</span></div>
        <span class="grow"></span>
        <button class="ghost" type="button" data-act="staff-hire-close">关闭</button>
      </header>
      <div class="modal-body">
        <div class="preset-grid">
          ${JOB_PRESETS.map((item) => `<button class="preset-card ${item.id === hire.jobId ? "on" : ""}" type="button" data-act="staff-hire-job" data-id="${esc(item.id)}">
            <span class="preset-mark">${esc(item.name.slice(0, 1))}</span>
            <b>${esc(item.name)}</b>
            <span>${esc(item.role)}</span>
          </button>`).join("")}
          <button class="preset-card custom ${hire.jobId === "new" ? "on" : ""}" type="button" data-act="staff-hire-job" data-id="new">
            <span class="preset-mark">+</span>
            <b>新部门</b>
            <span>新建一个部门 Agent</span>
          </button>
        </div>
        ${hire.jobId === "new" ? `
          <div class="hire-form">
            <label class="field"><span>部门名称</span><input id="hire-dept-name" value="${esc(hire.deptName || "")}" placeholder="例如：仓储" /></label>
            <label class="field"><span>职能</span><input id="hire-dept-role" value="${esc(hire.deptRole || "")}" placeholder="这个部门做什么" /></label>
            <label class="field"><span>姓名</span><input id="hire-name" value="${esc(hire.name)}" placeholder="姓名" /></label>
            <label class="field"><span>登录账号</span><input id="hire-account" value="${esc(hire.account)}" placeholder="如 cs01" autocomplete="off" /></label>
            <label class="field"><span>电话</span><input id="hire-phone" value="${esc(hire.phone)}" placeholder="也可用来登录" /></label>
            <label class="field"><span>职务</span><input id="hire-title" value="${esc(hire.title)}" placeholder="职务" /></label>
            <label class="field"><span>初始口令</span><input id="hire-password" value="${esc(hire.password)}" placeholder="默认 123456" autocomplete="new-password" /></label>
          </div>
          <div class="block" style="margin-top:14px">
            <header><h3>新部门的提示词</h3><span class="hint">按部门名称和职能生成。含职责、风险、应对处理方法、交流时的方式和回顾。</span></header>
            <pre class="hire-prompt">${esc(newDeptPrompt(hire.deptName || "这个部门", hire.deptRole || ""))}</pre>
          </div>` : job ? `
          <div class="hire-form">
            <label class="field"><span>姓名</span><input id="hire-name" value="${esc(hire.name)}" placeholder="姓名" /></label>
            <label class="field"><span>登录账号</span><input id="hire-account" value="${esc(hire.account)}" placeholder="如 cs03" autocomplete="off" /></label>
            <label class="field"><span>电话</span><input id="hire-phone" value="${esc(hire.phone)}" placeholder="也可用来登录" /></label>
            <label class="field"><span>职务</span><input id="hire-title" value="${esc(hire.title)}" placeholder="${esc(job.title)}" /></label>
            <label class="field"><span>初始口令</span><input id="hire-password" value="${esc(hire.password)}" placeholder="默认 123456" autocomplete="new-password" /></label>
          </div>
          <div class="block" style="margin-top:14px">
            <header><h3>${esc(job.name)}的提示词</h3><span class="hint">${exists ? "这个职位已有 Agent。新账号归到它，不覆盖它现在的提示词。" : "这个职位还没有 Agent。保存时按这段提示词新建，再把账号加进去。"}</span></header>
            <pre class="hire-prompt">${esc(job.prompt)}</pre>
          </div>` : `<p class="hint" style="margin-top:12px">选中一个职位后填写员工信息。</p>`}
      </div>
      <div class="modal-foot">
        <span class="hint">默认口令 123456。电话也可以当登录账号。不编产品参数、价格或验收标准。</span>
        <span class="grow"></span>
        <button class="primary" type="button" data-act="staff-hire-save" ${job || hire.jobId === "new" ? "" : "disabled"}>${hire.jobId === "new" ? "创建部门 Agent 和账号" : exists ? "新增到这个 Agent" : "创建账号和 Agent"}</button>
      </div>
    </div>`;
  [
    ["hire-name", "name"],
    ["hire-account", "account"],
    ["hire-phone", "phone"],
    ["hire-title", "title"],
    ["hire-password", "password"],
    ["hire-dept-name", "deptName"],
    ["hire-dept-role", "deptRole"],
  ].forEach(([id, key]) => {
    const el = $("#" + id);
    if (!el) return;
    el.addEventListener("input", () => {
      if (!state.hire) return;
      state.hire[key] = el.value;
      if (state.hire.jobId === "new" && (key === "deptName" || key === "deptRole")) {
        const pre = document.querySelector(".hire-prompt");
        if (pre) pre.textContent = newDeptPrompt(state.hire.deptName || "这个部门", state.hire.deptRole || "");
      }
    });
  });
  if (hire.jobId === "new") $("#hire-dept-name")?.focus();
  else if (job) $("#hire-name")?.focus();
}

function renderModal() {
  const modal = $("#modal");
  if (!modal) return;
  if (state.fileNodeModal) return renderFileNodeModal(modal);
  if (state.hire) return renderHireModal(modal);
  if (state.newAgent) {
    if (state.newAgent.mode === "wizard") return renderWorkbenchWizard(modal);
    const presets = (state.doc.agents || []).filter((a) => a.id !== "admin");
    modal.classList.remove("hidden");
    modal.innerHTML = `
      <div class="modal-card preset-modal">
        <header class="modal-head">
          <div><h2>新建 Agent</h2><span class="hint">先选一个部门预设，或从空白 Agent 开始</span></div>
          <span class="grow"></span>
          <button class="ghost" data-act="new-agent-close">关闭</button>
        </header>
        <div class="modal-body">
          <div class="preset-grid">
            ${presets
              .map(
                (a) => `<button class="preset-card" data-act="new-agent-preset" data-id="${esc(a.id)}" type="button">
                  <span class="preset-mark">${esc((a.name || "A").slice(0, 1))}</span>
                  <b>${esc(a.name)}</b>
                  <span>${esc(a.role || "未写职能")}</span>
                  <em>记忆 ${noteContent(a, "memory").trim() ? "已写" : "空"} · ${a.skills.length} 技能 · ${a.tools?.length || 0} 工具</em>
                  <small>工作台：${esc(a.workbench?.layout || "三栏")} · ${(a.workbench?.modules || []).length || 0} 个模块 · ${(a.workbench?.previewTypes || []).length || 0} 种预览</small>
                </button>`
              )
              .join("")}
            <button class="preset-card custom" data-act="new-agent-custom" type="button">
              <span class="preset-mark">+</span>
              <b>自定义</b>
              <span>从空白开始</span>
              <em>不复制任何规则、技能和工具</em>
              <small>直接进入现有的 Agent 配置页</small>
            </button>
          </div>
        </div>
        <div class="modal-foot"><span class="hint">预设只是模板，创建后仍可在配置页修改。</span></div>
      </div>`;
    return;
  }
  if (state.optimize) {
    const o = state.optimize;
    modal.classList.remove("hidden");
    modal.innerHTML = `
      <div class="modal-card">
        <header class="modal-head">
          <h2>加工结果 · ${o.kind === "rule" ? "规则" : o.kind === "skill" ? "技能" : "提示词"}</h2>
          <span class="hint">${esc(o.provider)} · ${o.ms} ms · 评分 ${o.scoreBefore} → ${o.scoreAfter}</span>
          <span class="grow"></span>
          <button class="ghost" data-act="opt-close">关闭</button>
          <button class="primary" data-act="opt-apply">应用到表单</button>
        </header>
        <div class="modal-body grid2">
          <div class="block"><header><h3>原文</h3></header><pre class="mono opt-pre">${esc(o.before || "（空）")}</pre></div>
          <div class="block"><header><h3>加工后（可再改）</h3></header>
            <textarea id="opt-after" class="opt-after" rows="16">${esc(o.after)}</textarea>
          </div>
        </div>
        <div class="modal-foot">
          ${o.notes.map((n) => `<span class="chip">${esc(n)}</span>`).join("")}
        </div>
      </div>`;
    const ta = $("#opt-after");
    if (ta) ta.addEventListener("input", () => (state.optimize.after = ta.value));
    return;
  }
  function chatPace(meta) {
    if (!meta.provider) return "";
    const pace = meta.cache?.hit
      ? `缓存命中 · ${meta.latencyMs || 0} ms`
      : `${meta.provider.used ? "模型" : "兜底"} · ${esc(meta.provider.model)} · ${meta.latencyMs || 0} ms · 上下文 ${meta.contextChars || 0} 字`;
    const knowledge = meta.knowledge?.queried
      ? (meta.knowledge.hits ? ` · 知识库 ${meta.knowledge.hits} 条` : " · 知识库未命中")
      : "";
    return `<div class="msg-meta">${pace}${knowledge}</div>`;
  }
  if (state.chat.open) {
    const a = currentAgent();
    modal.classList.remove("hidden");
    modal.innerHTML = `
      <div class="modal-card chat-card">
        <header class="modal-head">
          <h2>试运行 · ${esc(a ? a.name : "")}</h2>
          <span class="hint">提示词 + 规则 + 技能 + 检索片段 + 工具结果 → 供应商</span>
          <span class="grow"></span>
          <button class="ghost" data-act="close-chat">关闭</button>
        </header>
        <div class="chat-log" id="chat-log">
          ${
            state.chat.messages.length
              ? state.chat.messages
                  .map((m) => {
                    if (m.role === "user") return `<div class="msg me">${esc(m.content)}</div>`;
                    const meta = m.meta || {};
                    return `<div class="msg bot ${m.error ? "err" : ""}">
                      <div class="msg-body md">${m.error ? esc(m.content) : renderMarkdown(m.content)}</div>
                      ${
                        meta.sources?.length
                          ? `<div class="msg-meta">来源：${meta.sources
                              .map((s) => `<span class="chip">${esc(s.title)} · ${Number(s.score).toFixed(3)}</span>`)
                              .join("")}</div>`
                          : ""
                      }
                      ${
                        meta.tools?.length
                          ? `<div class="msg-meta">工具：${meta.tools
                              .map((t) => `<span class="chip ${t.ok ? "" : "bad"}">${esc(t.name)} · ${t.ms} ms${t.cached ? " · 缓存" : ""}</span>`)
                              .join("")}</div>`
                          : ""
                      }
                      ${
                        chatPace(meta)
                      }
                    </div>`;
                  })
                  .join("")
              : `<div class="empty">问一句试试：矿卡 10L 怎么选？</div>`
          }
          ${state.chat.loading ? `<div class="msg bot"><div class="msg-body muted">思考中…</div></div>` : ""}
        </div>
        <div class="chat-input">
          <textarea id="chat-input" rows="2" placeholder="Ctrl+Enter 发送">${esc(state.chat.draft)}</textarea>
          <button class="primary" data-act="send-chat" ${state.chat.loading ? "disabled" : ""}>发送</button>
        </div>
      </div>`;
    const input = $("#chat-input");
    if (input) {
      input.addEventListener("input", () => (state.chat.draft = input.value));
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          sendChat();
        }
      });
      input.focus();
    }
    const log = $("#chat-log");
    if (log) log.scrollTop = log.scrollHeight;
    return;
  }
  modal.classList.add("hidden");
  modal.innerHTML = "";
}

async function runOptimize(kind, index = -1) {
  const a = currentAgent();
  if (!a) return;
  let text = "";
  if (kind === "prompt") text = a.systemPrompt;
  else if (kind === "rule") text = a.rules[index]?.content || a.rules[index]?.title || "";
  else text = a.skills[index]?.config || a.skills[index]?.name || "";
  try {
    toast("加工中…");
    const data = await api("/studio/optimize", "POST", {
      kind,
      text,
      agentId: a.id,
      provider: a.provider,
    });
    const r = data.result;
    state.optimize = { ...r, kind, index };
    render();
  } catch (e) {
    toast(e.message, true);
  }
}

function applyOptimize() {
  const o = state.optimize;
  const a = currentAgent();
  if (!o || !a) return;
  if (o.kind === "prompt") a.systemPrompt = o.after;
  if (o.kind === "rule" && a.rules[o.index]) a.rules[o.index].content = o.after;
  if (o.kind === "skill" && a.skills[o.index]) a.skills[o.index].config = o.after;
  state.optimize = null;
  markDirty();
  render();
  toast("已应用，记得保存 Agent");
}

function modelChoices(agent) {
  const found = state.providerModels;
  if (!found || found.agentId !== agent.id || !found.models.length) return "";
  return found.models
    .map((item) => {
      const on = item.id === agent.provider.model ? " on" : "";
      const detail =
        item.detail && item.detail !== "system" ? `<small>${esc(item.detail)}</small>` : "";
      return `<button type="button" class="chip${on}" data-act="pick-model" data-id="${esc(item.id)}">${esc(item.id)}${detail}</button>`;
    })
    .join("");
}

async function detectModels() {
  const agent = currentAgent();
  const box = $("#prov-result");
  if (!agent || !box) return;
  box.textContent = "正在读取模型…";
  box.className = "hint";
  try {
    const data = await api(`/studio/agents/${agent.id}/provider/models`, "POST", { provider: agent.provider });
    const result = data.result || {};
    if (!result.ok) throw new Error(result.error || "没有读到模型");
    const models = Array.isArray(result.models) ? result.models : [];
    state.providerModels = { agentId: agent.id, models };
    const list = $("#model-suggest");
    if (list) list.innerHTML = models.map((item) => `<option value="${esc(item.id)}"></option>`).join("");
    const host = $("#prov-models");
    if (host) host.innerHTML = modelChoices(agent);
    box.textContent = `读到 ${result.count || models.length} 个模型`;
    box.className = "hint ok";
  } catch (error) {
    box.textContent = `失败：${error.message}`;
    box.className = "hint bad";
  }
}

function pickModel(id) {
  const agent = currentAgent();
  if (!agent || !id) return;
  agent.provider.model = id;
  agent.model = id;
  const input = $("#p-model");
  if (input) input.value = id;
  const named = $("#a-model");
  if (named) named.value = id;
  const sub = document.querySelector("#panel .panel-head .sub");
  if (sub) sub.textContent = `${agent.role || "未写职能"} · ${id} · 温度 ${agent.temperature}`;
  const host = $("#prov-models");
  if (host) host.innerHTML = modelChoices(agent);
  markDirty();
}

async function testProvider() {
  const a = currentAgent();
  const box = $("#prov-result");
  if (!a || !box) return;
  box.textContent = "测试中…";
  try {
    const data = await api(`/studio/agents/${a.id}/provider/test`, "POST", { provider: a.provider });
    const r = data.result;
    box.textContent = r.ok ? `连接正常 · ${r.ms} ms · ${r.model}` : `失败：${r.error}`;
    box.className = r.ok ? "hint ok" : "hint bad";
  } catch (e) {
    box.textContent = `失败：${e.message}`;
    box.className = "hint bad";
  }
}

async function testTools() {
  const a = currentAgent();
  const out = $("#tool-out");
  if (!a || !out) return;
  const input = ($("#tool-input")?.value || "").trim();
  out.textContent = "执行中…";
  try {
    const data = await api(`/studio/agents/${a.id}/tools/run`, "POST", {
      input,
      tools: a.tools,
    });
    const runs = data.tools || [];
    out.innerHTML = runs
      .map(
        (t) =>
          `<span class="chip ${t.ok ? "" : "bad"}">${esc(t.name)} · ${t.status || "-"} · ${t.ms} ms${
            t.cached ? " · 缓存" : ""
          }</span>`
      )
      .join(" ");
    state.toolRuns = runs;
    const first = runs[0];
    if (first) out.innerHTML += `<pre class="mono" style="white-space:pre-wrap;margin:6px 0 0">${esc(first.body || first.error)}</pre>`;
  } catch (e) {
    out.textContent = `失败：${e.message}`;
  }
}

async function sendChat() {
  const a = currentAgent();
  if (!a || state.chat.loading) return;
  const text = (state.chat.draft || "").trim();
  if (!text) return;
  state.chat.messages.push({ role: "user", content: text });
  state.chat.draft = "";
  state.chat.loading = true;
  render();
  try {
    const data = await api(`/studio/agents/${a.id}/chat`, "POST", { message: text });
    state.chat.messages.push({ role: "assistant", content: data.answer, meta: data });
  } catch (e) {
    state.chat.messages.push({ role: "assistant", content: `请求失败：${e.message}`, error: true });
  }
  state.chat.loading = false;
  render();
}

async function saveKb() {
  const kb = currentKbEntry()?.kb;
  if (!kb) return;
  try {
    await api("/studio/knowledge", "POST", kb);
    await loadKnowledge();
    render();
    toast("知识库已保存");
  } catch (e) {
    toast(e.message, true);
  }
}

const MEMORY_DEPTS = [
  ["cs", "客服"],
  ["finance", "财务"],
  ["procurement", "采购"],
  ["manufacturing", "制造"],
  ["delivery", "交付"],
];

function memoryReviewBlock() {
  const review = state.memoryReview;
  const libraries = state.kbList.map((item) => item.kb);
  const rows = review?.items || [];
  return `<div class="block">
    <header><h3>部门记忆筛选</h3><span class="hint">Agent 先标重要性和分类，管理员再勾选。只有勾中的才会切片写入指定知识库。</span></header>
    <div class="row">
      <label class="field"><span>部门</span>
        <select id="mem-dept">
          ${MEMORY_DEPTS.map(([id, name]) => `<option value="${id}" ${(state.memoryDept || "cs") === id ? "selected" : ""}>${name}</option>`).join("")}
        </select>
      </label>
      <button class="primary small" data-act="memory-review" type="button">请该部门 Agent 初判</button>
    </div>
    <p class="hint">模型只做初判。没调用模型，或没有按条目给出判断时，全部保持未判断。未判断和不重要的默认不勾选。正文开头会带上参考摘录说明。</p>
    ${review ? `<p class="hint">${esc(review.note || "")}</p>` : ""}
    ${
      rows.length
        ? `<div style="overflow:auto"><table class="table"><thead><tr><th>留下</th><th>记忆</th><th>初判</th><th>分类</th><th>写入</th><th>原文</th></tr></thead><tbody>
            ${rows
              .map((item) => {
                const target = libraries.some((kb) => kb.id === item.knowledgeId) ? item.knowledgeId : state.kbSel || libraries[0]?.id || "";
                return `<tr data-mem-row="${esc(item.id)}">
                  <td><input type="checkbox" data-mem-keep ${item.keep ? "checked" : ""} /></td>
                  <td>${esc(item.key)}</td>
                  <td><select data-mem-rank>
                    ${["重要", "不重要", "未判断"].map((rank) => `<option ${item.importance === rank ? "selected" : ""}>${rank}</option>`).join("")}
                  </select></td>
                  <td><input data-mem-cat type="text" maxlength="16" value="${esc(item.category || "")}" placeholder="未分类" /></td>
                  <td><select data-mem-kb>
                    ${libraries.map((kb) => `<option value="${esc(kb.id)}" ${kb.id === target ? "selected" : ""}>${esc(kb.name)}</option>`).join("")}
                  </select></td>
                  <td><div style="max-height:140px;overflow:auto;white-space:pre-wrap">${esc(item.content)}</div></td>
                </tr>`;
              })
              .join("")}
          </tbody></table></div>
          <div class="row" style="margin-top:10px"><button class="primary small" data-act="memory-apply" type="button">按勾选切片写入</button></div>`
        : ""
    }
  </div>`;
}

async function reviewMemory() {
  const dept = $("#mem-dept")?.value || state.memoryDept || "cs";
  state.memoryDept = dept;
  const libraries = state.kbList.map((item) => ({ id: item.kb.id, name: item.kb.name }));
  try {
    toast("正在请该部门 Agent 初判…");
    const res = await fetch("/api/admin/memory/review", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dept, libraries }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || "初判没有完成");
    data.items = (data.items || []).map((item) => ({ ...item, keep: item.importance === "重要" }));
    state.memoryReview = data;
    render();
    toast(data.note || "初判已列出");
  } catch (e) {
    toast(e.message, true);
  }
}

async function applyMemory() {
  if (!state.memoryReview) return toast("先请 Agent 初判", true);
  const groups = new Map();
  $$("[data-mem-row]").forEach((row) => {
    const keep = row.querySelector("[data-mem-keep]");
    if (!keep?.checked) return;
    const knowledgeId = row.querySelector("[data-mem-kb]")?.value || "";
    const category = (row.querySelector("[data-mem-cat]")?.value || "").trim();
    const rank = row.querySelector("[data-mem-rank]")?.value || "";
    if (!groups.has(knowledgeId)) groups.set(knowledgeId, []);
    groups.get(knowledgeId).push({ id: row.dataset.memRow, category, rank });
  });
  const payload = [...groups.entries()].map(([knowledgeId, items]) => ({ knowledgeId, items }));
  if (!payload.length) return toast("先勾选要留下的记忆", true);
  try {
    toast("正在切片写入所选知识库…");
    const res = await fetch("/api/admin/memory/apply", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        dept: state.memoryReview.dept || state.memoryDept,
        groups: payload,
        maxChars: Number($("#k-max")?.value) || 600,
        overlap: Number($("#k-overlap")?.value) || 80,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || "没有写入");
    const written = data.written || [];
    state.kbSel = written[0]?.knowledgeId || state.kbSel;
    state.memoryReview = null;
    await loadKnowledge();
    render();
    const detail = written.map((item) => `${item.chunks} 片 · ${item.source || "已写入"}`).join("，");
    toast(detail ? `已切片写入：${detail}` : "已写入");
  } catch (e) {
    toast(e.message, true);
  }
}

async function ingestKb() {
  const kb = currentKbEntry()?.kb;
  if (!kb) return;
  const title = ($("#k-title")?.value || "").trim();
  const text = ($("#k-text")?.value || "").trim();
  if (!text) return toast("正文不能为空", true);
  const maxChars = Number($("#k-max")?.value) || 600;
  const overlap = Number($("#k-overlap")?.value) || 80;
  try {
    toast("切片与嵌入中…");
    const data = await api(`/studio/knowledge/${encodeURIComponent(kb.id)}/ingest`, "POST", {
      title: title || "未命名文档",
      text,
      maxChars,
      overlap,
      allowFallback: true,
    });
    state.kbIngest = `已入库 ${data.result.chunks} 片 / ${data.result.dim} 维 · ${data.result.source} · ${data.result.ms} ms`;
    await loadKnowledge();
    render();
    toast(`已入库 ${data.result.chunks} 片，共 ${state.kbStats.chunks || 0} 片`);
  } catch (e) {
    toast(e.message, true);
  }
}

async function searchKb() {
  const kb = currentKbEntry()?.kb;
  if (!kb) return;
  const query = ($("#k-query")?.value || "").trim();
  if (!query) return toast("检索词不能为空", true);
  const topK = Number($("#k-topk")?.value) || 4;
  try {
    const data = await api(`/studio/knowledge/${encodeURIComponent(kb.id)}/search`, "POST", {
      query,
      topK,
      allowFallback: true,
    });
    state.kbHits = data.hits || [];
    render();
  } catch (e) {
    toast(e.message, true);
  }
}

document.addEventListener("change", (event) => {
  if (event.target?.id === "affair-kind") syncAffairFields();
});
const studioSettings = $("#studio-settings-dialog");
const studioOps = $("#studio-ops-dialog");
let studioOwner = false;

function showStudioDialog(dialog, open) {
  if (!dialog) return;
  dialog.classList.toggle("hidden", !open);
}

function paintStudioPrefs() {
  const prefs = loadPrefs();
  const remember = $("[data-studio-remember]");
  const home = $("[data-studio-home]");
  if (remember) remember.checked = prefs.rememberDevice !== false;
  if (home) home.value = prefs.home;
  $$("[name=studio-layout]").forEach((input) => {
    input.checked = input.value === prefs.layout;
  });
  const name = $("[data-studio-set-name]");
  const title = $("[data-studio-set-title]");
  if (name) name.textContent = $("[data-me-name]")?.textContent || "管理员";
  if (title) title.textContent = $("[data-me-title]")?.textContent || "管理台";
}

function studioOpsLine(at, text) {
  const when = at && at.length >= 16 ? at.slice(5, 16).replace("T", " ") : at || "";
  return `<div class="ops-row"><span>${esc(when)}</span>${esc(text)}</div>`;
}

async function paintStudioOps() {
  const logs = $("[data-studio-logs]");
  const sent = $("[data-studio-feedback-list]");
  try {
    const response = await fetch("/api/ops/logs", { credentials: "same-origin" });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.message || "日志还读不到");
    const dept = studioOwner ? "" : state.doc?.settings?.deptId || "";
    const keep = (row) => studioOwner || !dept || row.dept === dept;
    const logRows = (body.logs || []).filter(keep);
    const feedbackRows = (body.feedback || []).filter(keep);
    if (logs) {
      logs.innerHTML = logRows.length
        ? logRows.map((row) => studioOpsLine(row.at, row.dept ? `${row.dept} · ${row.message}` : row.message)).join("")
        : '<p class="ops-empty">还没有日志。</p>';
    }
    if (sent) {
      sent.innerHTML = feedbackRows.length
        ? feedbackRows.map((row) => studioOpsLine(row.at, row.detail ? `${row.title}：${row.detail}` : row.title)).join("")
        : '<p class="ops-empty">还没有发给 IT 的反馈。</p>';
    }
  } catch (error) {
    if (logs) logs.textContent = error.message;
  }
}

$("#studio-settings")?.addEventListener("click", async () => {
  try {
    const data = await api("/auth/me");
    studioOwner = (data.user || {}).role === "owner";
  } catch {
    studioOwner = false;
  }
  paintStudioPrefs();
  showStudioDialog(studioSettings, true);
  $("#studio-settings")?.setAttribute("aria-expanded", "true");
});

$$("[data-studio-settings-close]").forEach((btn) =>
  btn.addEventListener("click", () => {
    showStudioDialog(studioSettings, false);
    $("#studio-settings")?.setAttribute("aria-expanded", "false");
  }),
);
studioSettings?.addEventListener("click", (event) => {
  if (event.target === studioSettings) {
    showStudioDialog(studioSettings, false);
    $("#studio-settings")?.setAttribute("aria-expanded", "false");
  }
});

$("[data-studio-open-ops]")?.addEventListener("click", () => {
  showStudioDialog(studioSettings, false);
  showStudioDialog(studioOps, true);
  paintStudioOps();
});
$$("[data-studio-ops-close]").forEach((btn) =>
  btn.addEventListener("click", () => {
    showStudioDialog(studioOps, false);
    showStudioDialog(studioSettings, true);
  }),
);
studioOps?.addEventListener("click", (event) => {
  if (event.target === studioOps) {
    showStudioDialog(studioOps, false);
    showStudioDialog(studioSettings, true);
  }
});

$("[data-studio-feedback]")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const note = $("[data-studio-ops-note]");
  const data = new FormData(form);
  if (note) note.textContent = "";
  try {
    const response = await fetch("/api/ops/feedback", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: String(data.get("title") || ""), detail: String(data.get("detail") || "") }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.message || "反馈没有发给 IT");
    form.reset();
    if (note) note.textContent = "已发给 IT。";
    paintStudioOps();
  } catch (error) {
    if (note) note.textContent = error.message;
  }
});

$("[data-studio-remember]")?.addEventListener("change", (event) => {
  const prefs = loadPrefs();
  const rememberDevice = event.target.checked;
  savePrefs({ ...prefs, rememberDevice });
  fetch("/api/v1/auth/remember", {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ remember: rememberDevice }),
  }).catch(() => {});
});
$("[data-studio-home]")?.addEventListener("change", (event) => {
  const prefs = loadPrefs();
  savePrefs({ ...prefs, home: event.target.value });
});
$$("[name=studio-layout]").forEach((input) => {
  input.addEventListener("change", () => {
    if (!input.checked) return;
    const prefs = loadPrefs();
    savePrefs({ ...prefs, layout: input.value });
  });
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (studioOps && !studioOps.classList.contains("hidden")) {
    showStudioDialog(studioOps, false);
    showStudioDialog(studioSettings, true);
    return;
  }
  if (studioSettings && !studioSettings.classList.contains("hidden")) {
    showStudioDialog(studioSettings, false);
    $("#studio-settings")?.setAttribute("aria-expanded", "false");
  }
});

$("#studio-logout")?.addEventListener("click", async () => {
  await fetch("/api/v1/auth/logout", { method: "POST", credentials: "same-origin" });
  location.replace("/login/?role=employee");
});
boot();

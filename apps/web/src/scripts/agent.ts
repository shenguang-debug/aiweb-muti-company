import { state, auth, people } from '../lib/store';
import { agentById } from '../data/agents';
import { timeAgo, uid, statusMeta } from '../data/types';
import type { Approval, Message } from '../data/types';
import { renderMarkdown } from '../lib/markdown';
import { kernelApi } from '../lib/api';
import { qs, qsa, toast, esc } from '../lib/ui';
import { sandboxBox } from '../lib/sandbox';

let s = state.load();
const session = auth.get();
const id =
  new URLSearchParams(location.search).get('id') ||
  session?.deptId ||
  (session?.role === 'employee' && !session.deptId ? 'admin' : 'cs');
const base = id === 'admin' ? null : agentById(id);
const custom = s.custom.find((c) => c.id === id && c.enabled);
if (session?.role === 'employee' && session.deptId && session.deptId !== id) {
  location.replace('/workspace/');
}
if (id !== 'admin' && !base && !custom) {
  location.replace('/workspace/agents/');
}

const adminDesk = {
  id: 'admin',
  name: '管理员',
  role: '跨部门总结与记忆维护',
  color: '#1c6b52',
  soft: '#e7f1ec',
  initial: '管',
  purpose: '看各部门手上的订单和交接，整理该谁处理。不代替部门审批，也不编价格。',
  model: 'deepseek-chat',
  sla: '管理',
  rules: ['只根据系统里的订单、交接和记忆说话。', '不编价格、成本、报价或验收标准。', '不代替部门提交或通过审批。'],
  skills: [] as { name: string; desc: string; calls: number }[],
  datasets: [] as { name: string; desc: string; rows: string }[],
  topics: [] as string[],
  handoffTo: [] as string[],
  actions: [],
  sample: '现在有哪些单还停在部门之间？',
  apiBase: '/api/v1/agents/admin',
};

const meta = id === 'admin'
  ? adminDesk
  : base
  ? {
      id: base.id,
      name: base.name,
      role: base.role,
      color: base.color,
      soft: base.soft,
      initial: base.initial,
      purpose: base.purpose,
      model: base.model,
      sla: base.sla,
      rules: base.rules,
      skills: base.skills,
      datasets: base.datasets,
      topics: base.topics as string[],
      handoffTo: base.handoffTo as string[],
      actions: base.actions,
      sample: base.sample,
      apiBase: `/api/v1/agents/${base.id}`,
    }
  : {
      id: custom!.id,
      name: custom!.name,
      role: custom!.role,
      color: custom!.color,
      soft: custom!.soft,
      initial: custom!.initial,
      purpose: custom!.purpose,
      model: '本地规则 · 未接模型',
      sla: '自定义部门',
      rules: [custom!.purpose],
      skills: [] as { name: string; desc: string; calls: number }[],
      datasets: [] as { name: string; desc: string; rows: string }[],
      topics: ['task.request'],
      handoffTo: [] as string[],
      actions: [],
      sample: '这个部门能处理什么？',
      apiBase: `/api/v1/agents/${custom!.id}`,
    };

/* ---------- 页头 ---------- */
const head = qs<HTMLElement>('[data-agent-head]');
if (head) {
  head.innerHTML = `<span class="agent-av-lg" style="background:${meta.soft};color:${meta.color}">${esc(meta.initial)}</span>
    <div style="min-width:0">
      <h1>${esc(meta.name)}</h1>
      <div class="role">${esc(meta.role)} · ${esc(meta.sla)}</div>
      <p>${esc(meta.purpose)}</p>
      <div class="agent-meta">
        <span class="tag">${esc(meta.model)}</span>
      </div>
    </div>`;
}

const avatarStyle = `background:${meta.soft};color:${meta.color}`;
qsa('[data-chat-av]').forEach((el) => {
  el.setAttribute('style', avatarStyle);
  el.textContent = meta.initial;
});
const chatName = qs<HTMLElement>('[data-chat-name]');
if (chatName) chatName.textContent = `${meta.name} 工作台`;
/* ---------- 标签页 ---------- */
function switchTab(name: string) {
  qsa<HTMLButtonElement>('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === name));
  qsa<HTMLElement>('[data-panel]').forEach((p) => (p.hidden = p.dataset.panel !== name));
  if (name === 'caps') renderCaps();
  history.replaceState(null, '', name === 'chat' ? location.pathname + location.search : `#${name}`);
}
qsa<HTMLButtonElement>('[data-tab]').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab!)));

/* ---------- 对话 ---------- */
const msgsEl = qs<HTMLElement>('[data-msgs]');
const input = qs<HTMLTextAreaElement>('[data-input]');
const sugg = qs<HTMLElement>('[data-sugg]');

const suggestions = id === 'admin'
  ? [adminDesk.sample, '帮我看下这个订单', '有哪些规则？']
  : base
    ? [base.sample, '帮我看下这个订单', '有哪些规则？']
    : ['你能处理什么？', '介绍下你的职责'];

if (sugg) {
  sugg.innerHTML = suggestions.map((x) => `<button type="button" data-sugg-text="${esc(x)}">${esc(x)}</button>`).join('');
  sugg.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-sugg-text]');
    if (!b) return;
    input!.value = b.dataset.suggText!;
    input!.focus();
  });
}

function cardHtml(m: Message) {
  if (!m.card) return '';
  const c = m.card;
  if (c.kind === 'quote') {
    return `<div class="mcard">${c.rows.map((r) => `<div class="row"><span>${esc(r.label)}</span><b>${esc(r.value)}</b></div>`).join('')}</div>`;
  }
  if (c.kind === 'table') {
    return `<div class="mcard"><table><thead><tr>${c.head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${c.rows
      .map((r) => `<tr>${r.map((v) => `<td>${esc(v)}</td>`).join('')}</tr>`)
      .join('')}</tbody></table></div>`;
  }
  if (c.kind === 'order') {
    return `<div class="mcard"><div class="mc-head mono">${esc(c.orderId)}</div>${c.rows.map((r) => `<div class="row"><span>${esc(r.k)}</span><b>${esc(r.v)}</b></div>`).join('')}</div>`;
  }
  const ap: Approval | undefined = s.approvals.find((a) => a.id === c.approvalId);
  return `<div class="mcard"><div class="mc-head">${esc(c.title)}</div><div class="row"><span>${esc(c.need)}</span><b>${esc(c.amount)}</b></div><div class="row"><span>状态</span><b>${ap ? (ap.status === 'pending' ? '待审批' : ap.status === 'approved' ? '已通过' : '已驳回') : '—'}</b></div></div>`;
}

function msgHtml(m: Message) {
  const a = people.agent(s, m.agentId);
  if (m.role === 'system') {
    return `<div class="msg system"><div class="bubble">${esc(m.text)}</div></div>`;
  }
  const staff = m.role === 'staff';
  const author = staff ? session?.name ?? '我' : a.name;
  return `<div class="msg ${staff ? 'staff' : ''}">
    ${staff ? '' : `<span class="av" style="background:${a.soft};color:${a.color}">${esc(a.initial)}</span>`}
    <div class="msg-body">
      <div class="msg-meta"><b>${esc(author)}</b><span>${timeAgo(m.at)}</span></div>
      ${
        m.brief
          ? `<div class="bubble brief"><b>${esc(m.brief.title)}</b>${m.brief.lines.map((line) => `<span>${esc(line)}</span>`).join('')}</div>`
          : `<div class="bubble${m.role === 'agent' ? ' md' : ''}">${m.role === 'agent' ? renderMarkdown(m.text) : esc(m.text)}</div>`
      }
      ${m.card ? cardHtml(m) : ''}
      ${m.chips ? `<div class="chips">${m.chips.map((c) => `<span>${esc(c)}</span>`).join('')}</div>` : ''}
      ${m.handoff ? `<div class="handoff">交接给 <b>${esc(people.agent(s, m.handoff.to).name)}</b><span class="topic">${esc(m.handoff.topic)}</span></div>` : ''}
    </div>
  </div>`;
}

function renderMsgs(scroll = true) {
  if (!msgsEl) return;
  const list = s.messages[id] ?? [];
  if (!list.length) {
    msgsEl.innerHTML = `<div class="empty"><b>还没有对话</b><span>发一句试试，例如「${esc(meta.sample)}」。</span></div>`;
    return;
  }
  msgsEl.innerHTML = list.map(msgHtml).join('');
  if (scroll) msgsEl.scrollTop = msgsEl.scrollHeight;
}

type Attach = { kind: '文件' | '技能' | '对话' | '业务'; label: string; detail: string };
let attachments: Attach[] = [];

function paintAttach() {
  const row = qs<HTMLElement>('[data-attach]');
  if (!row) return;
  row.hidden = attachments.length === 0;
  row.innerHTML = attachments
    .map((item, index) => `<span>${esc(item.kind)} · ${esc(item.label)}<button type="button" data-attach-drop="${index}" aria-label="去掉">×</button></span>`)
    .join('');
}

const STAGE_NAME: Record<string, string> = {
  intake: '订单确认',
  tech: '技术分析',
  procurement: '采购确认',
  finance: '资金确定',
  warehouse: '货物登记',
  trial: '样件制造',
  test: '技术测试',
  mass: '批量生产',
  ship: '交付发运',
};

type LiveOrder = {
  id: string;
  customer: string;
  productName?: string;
  product?: string;
  status: string;
  stageId?: string;
};

let liveOrders: LiveOrder[] = [];

function orderLine(order: LiveOrder): string {
  const product = order.productName || order.product || '';
  const stage = STAGE_NAME[order.stageId || ''] || order.stageId || '';
  return [order.customer, product, statusMeta(order.status as 'unpaid').name, stage].filter(Boolean).join(' · ');
}

function orderPrompt(order: LiveOrder): string {
  return [
    '请看这张订单。只根据系统里已有的记录说明现在的环节、该谁处理、还缺什么。不要编价格、交期或验收标准。不要改订单状态。',
    `订单：${order.id}`,
    `客户：${order.customer}`,
    `产品：${order.productName || order.product || ''}`,
    `状态：${statusMeta(order.status as 'unpaid').name}`,
    `环节：${STAGE_NAME[order.stageId || ''] || order.stageId || ''}`,
  ].join('\n');
}

async function renderOrders() {
  const host = qs<HTMLElement>('[data-order-list]');
  if (!host) return;
  try {
    const body = await kernelApi<{ data?: LiveOrder[] }>('/orders');
    liveOrders = body.data || [];
  } catch {
    liveOrders = [];
  }
  host.innerHTML = liveOrders.length
    ? liveOrders
        .slice(0, 12)
        .map(
          (order) => `<article class="review-item">
            <b>${esc(order.id)}</b>
            <span>${esc(orderLine(order))}</span>
            <button class="btn sm" type="button" data-send-order="${esc(order.id)}">发给助手</button>
          </article>`,
        )
        .join('')
    : `<div class="faint">这个账号现在看不到订单。</div>`;
}

async function send(raw?: string, advisory = false, brief?: { title: string; lines: string[] }) {
  if (!input && !raw) return;
  const typed = raw ?? input?.value.trim() ?? '';
  const extra = raw ? '' : attachments.map((item) => `${item.kind}：${item.label}${item.detail ? `（${item.detail}）` : ''}`).join('\n');
  const text = [extra ? `【附带】\n${extra}` : '', typed].filter(Boolean).join('\n');
  if (!text) return;
  if (!s.messages[id]) s.messages[id] = [];
  const shown = brief ? [brief.title, ...brief.lines].filter(Boolean).join('\n') : text;
  s.messages[id].push({ id: uid('m'), agentId: id, role: 'staff', at: Date.now(), text: shown, brief });
  state.save(s);
  if (!raw && input) {
    input.value = '';
    input.style.height = 'auto';
    attachments = [];
    paintAttach();
  }
  renderMsgs();
  if (msgsEl) {
    const t = document.createElement('div');
    t.className = 'msg';
    t.innerHTML = `<span class="av" style="${avatarStyle}">${esc(meta.initial)}</span><div class="msg-body"><div class="bubble typing"><i></i><i></i><i></i></div></div>`;
    msgsEl.appendChild(t);
    msgsEl.scrollTop = msgsEl.scrollHeight;
  }
  try {
    const res = await fetch(`${meta.apiBase}/chat`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message: text }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
    const reply = data.reply || {};
    const chips = [...(reply.chips || [])];
    if (data.cache?.hit) chips.push(`缓存命中 · ${Math.round(data.latencyMs || 0)} ms`);
    else if (data.knowledge?.queried) chips.push(data.knowledge.hits ? `知识库 ${data.knowledge.hits} 条` : '知识库未命中');
    const msg: Message = {
      id: uid('m'),
      agentId: id,
      role: 'agent',
      at: Date.now(),
      text: reply.text || data.answer || '（没有返回内容）',
      chips: chips.length ? chips : undefined,
      card: reply.card as Message['card'],
      orderId: reply.order_id,
    };
    if (!advisory && reply.handoff) {
      msg.handoff = reply.handoff;
      const h = reply.handoff;
      s.events.unshift({
        id: uid('a'),
        at: Date.now(),
        from: id,
        to: h.to,
        topic: h.topic,
        orderId: h.orderId ?? h.order_id ?? '',
        summary: h.summary ?? msg.text.slice(0, 60),
        status: 'delivered',
      });
    }
    s.messages[id].push(msg);
    state.save(s);
  } catch (e) {
    s.messages[id].push({
      id: uid('m'),
      agentId: id,
      role: 'system',
      at: Date.now(),
      text: 'Agent 暂时不可用：' + (e as Error).message,
    });
    state.save(s);
    toast((e as Error).message, 'bad');
  }
  renderMsgs();
}

qs('[data-send]')?.addEventListener('click', () => void send());
input?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    void send();
  }
});
input?.addEventListener('input', () => {
  input.style.height = 'auto';
  input.style.height = Math.min(120, input.scrollHeight) + 'px';
});

/* ---------- 能力 ---------- */
let capsDone = false;
function renderCaps() {
  if (capsDone) return;
  capsDone = true;
  const rules = qs<HTMLElement>('[data-rules]');
  if (rules) rules.innerHTML = meta.rules.map((r) => `<li>${esc(r)}</li>`).join('');
  const skills = qs<HTMLElement>('[data-skills]');
  const skillCount = qs<HTMLElement>('[data-skill-count]');
  if (skillCount) skillCount.textContent = meta.skills.length ? `${meta.skills.length} 个` : '未配置';
  if (skills) {
    skills.innerHTML = meta.skills.length
      ? meta.skills
          .map((k) => `<div class="skill"><b>${esc(k.name)}</b><p>${esc(k.desc)}</p></div>`)
          .join('')
      : `<div class="empty" style="grid-column:1/-1"><b>还没有技能</b><span>自定义部门可以在流程页补充职责说明；技能与数据挂载由一个插件接入。</span></div>`;
  }
  const ds = qs<HTMLElement>('[data-datasets]');
  if (ds) {
    ds.innerHTML = meta.datasets.length
      ? meta.datasets
          .map((d) => `<div class="data-row"><b>${esc(d.name)}</b><i>${esc(d.desc)}</i></div>`)
          .join('')
      : `<div class="empty"><b>还没有数据</b><span>自定义部门默认不挂载数据源。</span></div>`;
  }
  const ho = qs<HTMLElement>('[data-handoff]');
  if (ho) {
    const targets = meta.handoffTo.length
      ? meta.handoffTo
          .map((t) => `<a class="ep" href="/workspace/agent/?id=${t}" style="margin-bottom:6px"><span class="av" style="background:${people.agent(s, t).soft};color:${people.agent(s, t).color};width:22px;height:22px;font-size:10px">${people.agent(s, t).initial}</span><code>${esc(people.agent(s, t).name)}</code><span class="desc">交接目标</span></a>`)
          .join('')
      : `<div class="small faint">没有配置交接对象。</div>`;
    ho.innerHTML = `<div style="display:grid;gap:6px">${targets}</div>`;
  }
}

/* ---------- 加号 ---------- */
const plusMenu = qs<HTMLElement>('[data-plus-menu]');
const plusBtn = qs<HTMLButtonElement>('[data-plus]');
const filePick = qs<HTMLInputElement>('[data-plus-file]');

function closePlus() {
  if (!plusMenu || !plusBtn) return;
  plusMenu.hidden = true;
  plusBtn.setAttribute('aria-expanded', 'false');
}

function openPlus(html: string) {
  if (!plusMenu || !plusBtn) return;
  plusMenu.innerHTML = html;
  plusMenu.hidden = false;
  plusBtn.setAttribute('aria-expanded', 'true');
}

function plusHome() {
  openPlus(`<button type="button" data-plus-act="file">上传文件</button>
    <button type="button" data-plus-act="user-file">上传用户文件</button>
    <button type="button" data-plus-act="skill">选 skill</button>
    <button type="button" data-plus-act="chat">选对话</button>
    <button type="button" data-plus-act="biz">选业务</button>`);
}

plusBtn?.addEventListener('click', () => {
  if (plusMenu && !plusMenu.hidden) closePlus();
  else plusHome();
});

plusMenu?.addEventListener('click', (event) => {
  const act = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-plus-act]');
  if (!act) return;
  const name = act.dataset.plusAct;
  if (name === 'file') {
    closePlus();
    filePick?.click();
    return;
  }
  if (name === 'user-file') {
    closePlus();
    openUpload();
    return;
  }
  if (name === 'skill') {
    const skills = meta.skills;
    openPlus(
      `<button type="button" data-plus-act="back">返回</button>` +
        (skills.length
          ? skills.map((skill, index) => `<button type="button" data-pick-skill="${index}">${esc(skill.name)}</button>`).join('')
          : `<p class="small faint">这个部门还没有技能。</p>`),
    );
    return;
  }
  if (name === 'chat') {
    const turns = (s.messages[id] ?? []).slice(-6);
    openPlus(
      `<button type="button" data-plus-act="back">返回</button>` +
        (turns.length
          ? turns.map((turn, index) => `<button type="button" data-pick-chat="${index}">${esc(turn.text.slice(0, 28))}</button>`).join('')
          : `<p class="small faint">还没有对话。</p>`),
    );
    return;
  }
  if (name === 'biz') {
    const rows = s.orders.filter((order) => order.owner === id).slice(0, 6);
    const list = rows.length ? rows : s.orders.slice(0, 6);
    openPlus(
      `<button type="button" data-plus-act="back">返回</button>` +
        list.map((order) => `<button type="button" data-pick-biz="${esc(order.id)}">${esc(order.id)} · ${esc(order.customer)}</button>`).join(''),
    );
    return;
  }
  if (name === 'back') plusHome();
});

plusMenu?.addEventListener('click', (event) => {
  const skill = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-pick-skill]');
  const chat = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-pick-chat]');
  const biz = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-pick-biz]');
  if (skill) {
    const item = meta.skills[Number(skill.dataset.pickSkill)];
    if (item) attachments.push({ kind: '技能', label: item.name, detail: item.desc });
  }
  if (chat) {
    const turn = (s.messages[id] ?? []).slice(-6)[Number(chat.dataset.pickChat)];
    if (turn) attachments.push({ kind: '对话', label: turn.text.slice(0, 40), detail: '' });
  }
  if (biz) {
    const order = s.orders.find((row) => row.id === biz.dataset.pickBiz);
    if (order) attachments.push({ kind: '业务', label: `${order.id} · ${order.customer}`, detail: order.productName });
  }
  if (skill || chat || biz) {
    paintAttach();
    closePlus();
  }
});

filePick?.addEventListener('change', async () => {
  const file = filePick.files?.[0];
  filePick.value = '';
  if (!file) return;
  let detail = '';
  if (file.size <= 80_000 && /\.(txt|md|csv|json)$/i.test(file.name)) {
    detail = (await file.text()).slice(0, 500);
  }
  attachments.push({ kind: '文件', label: file.name, detail });
  paintAttach();
});

/* ---------- 上传用户文件（多选挑选窗口） ---------- */
const uploadModal = qs<HTMLElement>('[data-upload-modal]');
const uploadInput = qs<HTMLInputElement>('[data-upload-input]');
const uploadList = qs<HTMLElement>('[data-upload-list]');
const uploadCount = qs<HTMLElement>('[data-upload-count]');
const uploadMsg = qs<HTMLElement>('[data-upload-msg]');
const uploadSubmit = qs<HTMLButtonElement>('[data-upload-submit]');
const uploadOrder = qs<HTMLSelectElement>('[data-upload-order]');
const UPLOAD_EXT = /\.(md|txt|json|csv|svg|dxf|step|stp|docx|xlsx|pptx|pdf)$/i;
const UPLOAD_MAX_BYTES = 1_000_000;
const UPLOAD_MAX_FILES = 20;

type PickedUpload = { file: File; key: string };
let pickedUploads: PickedUpload[] = [];
let uploadingFiles = false;

function sizeLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10240 ? 1 : 0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function setUploadNotice(text: string, bad = false) {
  if (!uploadMsg) return;
  uploadMsg.hidden = !text;
  uploadMsg.textContent = text;
  uploadMsg.classList.toggle('bad', bad);
}

function paintUpload() {
  if (uploadList) {
    uploadList.innerHTML = pickedUploads.length
      ? pickedUploads
          .map(
            (item, index) =>
              `<li><b title="${esc(item.file.name)}">${esc(item.file.name)}</b><span>${esc(sizeLabel(item.file.size))}</span><button type="button" data-upload-remove="${index}" aria-label="移除 ${esc(item.file.name)}">×</button></li>`,
          )
          .join('')
      : `<li class="upload-empty">还没有选择文件。点「选择文件」可以一次挑多个。</li>`;
  }
  if (uploadCount) {
    uploadCount.textContent = pickedUploads.length
      ? `已选 ${pickedUploads.length} 个文件，共 ${sizeLabel(pickedUploads.reduce((sum, item) => sum + item.file.size, 0))}`
      : '还没有选择文件';
  }
  if (uploadSubmit) {
    uploadSubmit.disabled = uploadingFiles || pickedUploads.length === 0;
    uploadSubmit.textContent = uploadingFiles ? '正在上传…' : pickedUploads.length > 1 ? `上传 ${pickedUploads.length} 个文件` : '上传到用户文件夹';
  }
}

function setUploadOpen(open: boolean) {
  if (!uploadModal) return;
  uploadModal.hidden = !open;
  uploadModal.classList.toggle('is-on', open);
  uploadModal.querySelector('.modal-card')?.classList.toggle('is-on', open);
  uploadModal.setAttribute('aria-hidden', open ? 'false' : 'true');
  if (open) qs<HTMLButtonElement>('[data-upload-pick]')?.focus();
}

function openUpload() {
  if (uploadingFiles) return;
  pickedUploads = [];
  if (uploadInput) uploadInput.value = '';
  setUploadNotice('');
  const rows: Array<{ id: string; customer?: string }> = liveOrders.length ? liveOrders : s.orders;
  if (uploadOrder) {
    const seen = new Set<string>();
    const options = rows.filter((row) => (seen.has(row.id) ? false : seen.add(row.id)));
    uploadOrder.innerHTML =
      `<option value="">不绑定订单（用户文件夹）</option>` +
      options.map((row) => `<option value="${esc(row.id)}">${esc(row.id)}${row.customer ? ` · ${esc(row.customer)}` : ''}</option>`).join('');
    uploadOrder.value = '';
  }
  paintUpload();
  setUploadOpen(true);
}

function addUploadFiles(files: FileList | File[]) {
  const list = Array.from(files);
  if (!list.length) return;
  const problems: string[] = [];
  for (const file of list) {
    if (pickedUploads.length >= UPLOAD_MAX_FILES) {
      problems.push(`一次最多 ${UPLOAD_MAX_FILES} 个文件`);
      break;
    }
    if (!UPLOAD_EXT.test(file.name)) {
      problems.push(`${file.name} 格式不支持`);
      continue;
    }
    if (!file.size) {
      problems.push(`${file.name} 是空文件`);
      continue;
    }
    if (file.size > UPLOAD_MAX_BYTES) {
      problems.push(`${file.name} 超过 1 MB`);
      continue;
    }
    const key = `${file.name}:${file.size}:${file.lastModified}`;
    if (pickedUploads.some((item) => item.key === key)) continue;
    pickedUploads.push({ file, key });
  }
  paintUpload();
  setUploadNotice(problems.length ? problems.join('；') : '', problems.length > 0);
}

function readUploadBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || '');
      const comma = raw.indexOf(',');
      resolve(comma >= 0 ? raw.slice(comma + 1) : '');
    };
    reader.onerror = () => reject(new Error(`读取 ${file.name} 失败`));
    reader.readAsDataURL(file);
  });
}

qs('[data-upload-pick]')?.addEventListener('click', () => {
  if (uploadingFiles) return;
  uploadInput?.click();
});

uploadInput?.addEventListener('change', () => {
  if (uploadInput.files?.length) addUploadFiles(uploadInput.files);
  uploadInput.value = '';
});

uploadList?.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-upload-remove]');
  if (!button || uploadingFiles) return;
  const index = Number(button.dataset.uploadRemove);
  if (!Number.isInteger(index) || index < 0 || index >= pickedUploads.length) return;
  pickedUploads.splice(index, 1);
  setUploadNotice('');
  paintUpload();
});

qsa<HTMLElement>('[data-upload-close]').forEach((button) => {
  button.addEventListener('click', () => {
    if (uploadingFiles) return;
    setUploadOpen(false);
  });
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && uploadModal && !uploadModal.hidden && !uploadingFiles) setUploadOpen(false);
});

uploadSubmit?.addEventListener('click', async () => {
  if (uploadingFiles || !pickedUploads.length) return;
  uploadingFiles = true;
  const chosen = [...pickedUploads];
  const orderId = uploadOrder?.value || '';
  paintUpload();
  setUploadNotice(`正在读取 ${chosen.length} 个文件…`);
  try {
    const payload = [];
    for (const [index, item] of chosen.entries()) {
      setUploadNotice(`正在读取 ${index + 1}/${chosen.length}：${item.file.name}`);
      payload.push({ name: item.file.name, data: await readUploadBase64(item.file) });
    }
    setUploadNotice(`正在上传 ${chosen.length} 个文件到用户文件夹…`);
    const response = await fetch('/api/sandbox/mirror', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ op: 'upload', box: sandboxBox(), orderId, files: payload }),
    });
    const json = (await response.json().catch(() => ({}))) as {
      message?: string;
      files?: Array<{ name: string }>;
      failed?: Array<{ name: string; message: string }>;
    };
    if (!response.ok) throw new Error(json.message || `上传失败（HTTP ${response.status}）`);
    const saved = json.files || [];
    const failed = json.failed || [];
    uploadingFiles = false;
    pickedUploads = [];
    setUploadOpen(false);
    document.dispatchEvent(new Event('desk:mirrors-refresh'));
    if (failed.length) {
      toast(`已上传 ${saved.length} 份到用户文件夹；${failed.length} 份没上传：${failed[0].name || '文件'}（${failed[0].message}）`, 'warn');
    } else {
      toast(`已上传 ${saved.length} 份用户文件到用户文件夹，可在「文件」里查看。`);
    }
  } catch (error) {
    uploadingFiles = false;
    paintUpload();
    setUploadNotice((error as Error).message, true);
    toast((error as Error).message, 'bad');
  }
});

qs('[data-attach]')?.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-attach-drop]');
  if (!button) return;
  attachments.splice(Number(button.dataset.attachDrop), 1);
  paintAttach();
});

document.addEventListener('click', (event) => {
  const target = event.target as HTMLElement;
  if (target.closest('[data-plus]') || target.closest('[data-plus-menu]')) return;
  closePlus();
  const sendOrder = target.closest<HTMLButtonElement>('[data-send-order]');
  if (sendOrder) {
    const order = liveOrders.find((row) => row.id === sendOrder.dataset.sendOrder);
    if (!order) return;
    void send(orderPrompt(order), true, {
      title: order.id,
      lines: [
        [order.customer, order.productName || order.product || ''].filter(Boolean).join(' · '),
        [statusMeta(order.status as 'unpaid').name, STAGE_NAME[order.stageId || ''] || order.stageId || ''].filter(Boolean).join(' · '),
      ].filter(Boolean),
    });
    return;
  }
});

/* ---------- 启动 ---------- */
renderMsgs();
void renderOrders();
if (location.hash === '#caps') switchTab('caps');

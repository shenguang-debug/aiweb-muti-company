import { state, auth, people } from '../lib/store';
import { agentById } from '../data/agents';
import { APPROVAL_LABEL } from '../data/flow';
import { timeAgo, uid, statusMeta } from '../data/types';
import type { Approval, Message } from '../data/types';
import { renderMarkdown } from '../lib/markdown';
import { kernelApi } from '../lib/api';
import { qs, qsa, toast, esc } from '../lib/ui';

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

const DEPT_APPROVAL: Record<string, Approval['type']> = {
  finance: 'credit',
  procurement: 'po',
  manufacturing: 'release',
  quality: 'release',
  delivery: 'ship',
};
const NO_REVIEW = new Set(['warehouse', 'hr', 'rd']);
let liveApprovals: Approval[] = [];

const STAGE_NAME: Record<string, string> = {
  intake: '接单与选型',
  finance: '核价与信用',
  procurement: '采购与齐套',
  trial: '实验批与台架',
  mass: '量产与质检',
  ship: '发运与签收',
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

async function renderReview() {
  const host = qs<HTMLElement>('[data-review-list]');
  if (!host) return;
  if (NO_REVIEW.has(id)) {
    host.innerHTML = `<div class="faint">本职登记在「本职」里。这里不代替审批。</div>`;
    return;
  }
  try {
    const body = await kernelApi<{ data?: Approval[] }>('/approvals');
    liveApprovals = body.data || [];
  } catch {
    liveApprovals = [];
  }
  const kind = DEPT_APPROVAL[id];
  const list = liveApprovals.filter((item) => item.status === 'pending' && (!kind || item.type === kind)).slice(0, 6);
  host.innerHTML = list.length
    ? list
        .map((item) => {
          const order = s.orders.find((row) => row.id === item.orderId);
          return `<article class="review-item">
            <b>${esc(item.id)} · ${esc(APPROVAL_LABEL[item.type] || item.type)}</b>
            <span>${esc(order ? `${order.id} · ${order.customer}` : item.orderId)}</span>
            <span>${esc(item.need)}</span>
            <button class="btn sm" type="button" data-review="${esc(item.id)}">请助手检查</button>
          </article>`;
        })
        .join('')
    : `<div class="faint">这个部门没有待检查的交接。</div>`;
}

function reviewPrompt(item: Approval): string {
  const order = s.orders.find((row) => row.id === item.orderId);
  const rules = meta.rules.map((rule) => `- ${rule}`).join('\n');
  return [
    '请只做检查，给出建议。不要写成已经提交，也不要写成已经通过。',
    `部门规则：\n${rules}`,
    `待检查：${APPROVAL_LABEL[item.type] || item.type} ${item.id}`,
    order ? `订单：${order.id} · ${order.customer} · ${order.productName} · ${statusMeta(order.status).name}` : `订单：${item.orderId}`,
    `事项：${item.title}。${item.need}`,
    '对照规则说明哪一条对得上、哪一条对不上。对不上的写待确认。最后用一句话写建议，并写明要由人决定。',
  ].join('\n');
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
  renderReview();
  if (advisory) {
    const note = qs<HTMLElement>('[data-review-note]');
    if (note) note.textContent = '回复在左边的对话里。助手不能改订单，也不能通过审批。';
  }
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
  const review = target.closest<HTMLButtonElement>('[data-review]');
  if (!review) return;
  const item = liveApprovals.find((row) => row.id === review.dataset.review);
  if (!item) return;
  const order = s.orders.find((row) => row.id === item.orderId);
  void send(reviewPrompt(item), true, {
    title: item.id,
    lines: [APPROVAL_LABEL[item.type] || item.type, order ? `${order.id} · ${order.customer}` : item.orderId].filter(Boolean),
  });
});

/* ---------- 启动 ---------- */
renderMsgs();
renderReview();
void renderOrders();
if (location.hash === '#caps') switchTab('caps');

import { state, auth, people } from '../lib/store';
import { agentById } from '../data/agents';
import { apiToken } from '../lib/brain';
import { timeAgo, uid } from '../data/types';
import type { Approval, Message } from '../data/types';
import { renderMarkdown } from '../lib/markdown';
import { qs, qsa, toast, esc, copyText } from '../lib/ui';

let s = state.load();
const session = auth.get();
const id = new URLSearchParams(location.search).get('id') || session?.deptId || 'cs';
const base = agentById(id);
const custom = s.custom.find((c) => c.id === id && c.enabled);
if (session?.role === 'employee' && session.deptId && session.deptId !== id) {
  location.replace('/workspace/');
}
if (!base && !custom) {
  location.replace('/workspace/agents/');
}

const meta = base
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
      token: base.token,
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
      actions: [
        { name: '对话', method: 'POST' as const, path: '/chat', desc: '发送一条消息，返回本部门答复' },
        { name: '在建订单', method: 'GET' as const, path: '/orders', desc: '返回本部门负责的订单' },
        { name: '交接', method: 'POST' as const, path: '/handoff', desc: '把任务交给其他部门' },
      ],
      sample: '这个部门能处理什么？',
      apiBase: `/api/v1/agents/${custom!.id}`,
      token: apiToken(custom!.id),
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
        ${meta.topics.slice(0, 3).map((t) => `<span class="tag mono" style="font-size:10px">${esc(t)}</span>`).join('')}
      </div>
    </div>
    <div class="agent-side">
      <span class="tag mono">${esc(meta.apiBase)}</span>
      <button class="btn sm" type="button" data-jump-api>接口与试用</button>
    </div>`;
}

const avatarStyle = `background:${meta.soft};color:${meta.color}`;
qsa('[data-chat-av]').forEach((el) => {
  el.setAttribute('style', avatarStyle);
  el.textContent = meta.initial;
});
const chatName = qs<HTMLElement>('[data-chat-name]');
if (chatName) chatName.textContent = `${meta.name} 工作台`;
qsa('[data-api-base]').forEach((el) => (el.textContent = `POST ${meta.apiBase}/chat`));
qsa<HTMLElement>('[data-api-token]').forEach((el) => (el.textContent = meta.token));

/* ---------- 标签页 ---------- */
function switchTab(name: string) {
  qsa<HTMLButtonElement>('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === name));
  qsa<HTMLElement>('[data-panel]').forEach((p) => (p.hidden = p.dataset.panel !== name));
  if (name === 'api') renderApi();
  if (name === 'caps') renderCaps();
  history.replaceState(null, '', name === 'chat' ? location.pathname + location.search : `#${name}`);
}
qsa<HTMLButtonElement>('[data-tab]').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab!)));
document.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  if (t.closest('[data-jump-api]')) {
    e.preventDefault();
    switchTab('api');
  }
  if (t.closest('[data-jump-caps]')) {
    e.preventDefault();
    switchTab('caps');
  }
});

/* ---------- 对话 ---------- */
const msgsEl = qs<HTMLElement>('[data-msgs]');
const input = qs<HTMLTextAreaElement>('[data-input]');
const sugg = qs<HTMLElement>('[data-sugg]');

const suggestions = base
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
      <div class="bubble${m.role === 'agent' ? ' md' : ''}">${m.role === 'agent' ? renderMarkdown(m.text) : esc(m.text)}</div>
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

function renderMini() {
  const mini = qs<HTMLElement>('[data-mini-a2a]');
  if (mini) {
    const list = s.events.filter((e) => e.from === id || e.to === id).slice(0, 3);
    mini.innerHTML = list.length
      ? list
          .map(
            (e) => `<div><b>${esc(people.agent(s, e.from).short)} → ${esc(people.agent(s, e.to).short)}</b><br />${esc(e.summary)}<br /><span class="faint">${timeAgo(e.at)}</span></div>`
          )
          .join('')
      : `<div class="faint">暂无交接记录</div>`;
  }
  const ruleMini = qs<HTMLElement>('[data-rule-mini]');
  if (ruleMini) ruleMini.innerHTML = meta.rules.slice(0, 3).map((r) => `<li>${esc(r)}</li>`).join('');
}

async function send() {
  if (!input) return;
  const text = input.value.trim();
  if (!text) return;
  if (!s.messages[id]) s.messages[id] = [];
  s.messages[id].push({ id: uid('m'), agentId: id, role: 'staff', at: Date.now(), text });
  state.save(s);
  input.value = '';
  input.style.height = 'auto';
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
    if (reply.handoff) {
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
  renderMini();
}

qs('[data-send]')?.addEventListener('click', send);
input?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    send();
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
          .map((k) => `<div class="skill"><b>${esc(k.name)}</b><p>${esc(k.desc)}</p><span>调用 ${k.calls.toLocaleString('zh-CN')} 次</span></div>`)
          .join('')
      : `<div class="empty" style="grid-column:1/-1"><b>还没有技能</b><span>自定义部门可以在流程页补充职责说明；技能与数据挂载由一个插件接入。</span></div>`;
  }
  const ds = qs<HTMLElement>('[data-datasets]');
  if (ds) {
    ds.innerHTML = meta.datasets.length
      ? meta.datasets
          .map((d) => `<div class="data-row"><b>${esc(d.name)}</b><i>${esc(d.desc)}</i><span>${esc(d.rows)}</span></div>`)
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
    ho.innerHTML = `<div style="display:grid;gap:6px">${targets}</div><div style="margin-top:10px;display:flex;flex-wrap:wrap;gap:5px">${meta.topics.map((t) => `<span class="tag mono" style="font-size:10px">${esc(t)}</span>`).join('')}</div>`;
  }
}

/* ---------- 接口 ---------- */
const actionState = { index: 0, action: 'chat' as 'chat' | 'orders' | 'handoff' };
let apiDone = false;

const reqSamples: Record<string, Record<string, unknown>> = {
  chat: { message: meta.sample },
  orders: {},
  handoff: {
    to: meta.handoffTo[0] ?? 'cs',
    topic: meta.topics[0] ?? 'task.request',
    order_id: s.orders[0]?.id ?? 'P20261124001',
    summary: '按流程交接，附会话摘要与订单信息',
  },
};

function actionOf(i: number): 'chat' | 'orders' | 'handoff' {
  const path = meta.actions[i]?.path ?? '/chat';
  return path === '/orders' ? 'orders' : path === '/handoff' ? 'handoff' : 'chat';
}

function renderApi() {
  if (!apiDone) {
    apiDone = true;
    const list = qs<HTMLElement>('[data-ep-list]');
    if (list) {
      list.innerHTML = meta.actions
        .map((a, i) => {
          const m = a.method.toLowerCase();
          return `<button class="ep ${i === 0 ? 'on' : ''}" type="button" data-ep="${i}">
            <span class="m ${m}">${a.method}</span><code>${esc(meta.apiBase + a.path)}</code><span class="desc">${esc(a.name)}</span>
          </button>`;
        })
        .join('');
    }
    list?.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-ep]');
      if (!b) return;
      actionState.index = Number(b.dataset.ep);
      actionState.action = actionOf(actionState.index);
      qsa('[data-ep]').forEach((x) => x.classList.toggle('on', x === b));
      renderApiDetail();
    });
    qs('[data-copy-token]')?.addEventListener('click', () => copyText(meta.token));
    qs('[data-api-send]')?.addEventListener('click', sendApi);
  }
  renderApiDetail();
}

function renderApiDetail() {
  const action = actionState.action;
  const a = meta.actions[actionState.index];
  const sample = reqSamples[action];
  const reqEl = qs<HTMLElement>('[data-req]');
  const descEl = qs<HTMLElement>('[data-ep-desc]');
  const bodyEl = qs<HTMLTextAreaElement>('[data-api-body]');
  const respDoc = qs<HTMLElement>('[data-resp-doc]');

  const bodyText = action === 'orders' ? '' : JSON.stringify(sample, null, 2);
  if (reqEl) {
    reqEl.textContent =
      action === 'orders'
        ? `GET ${meta.apiBase}/orders\nAuthorization: Bearer ${meta.token}`
        : `POST ${meta.apiBase}${a.path}\nAuthorization: Bearer ${meta.token}\nContent-Type: application/json\n\n${bodyText}`;
  }
  if (descEl) descEl.textContent = a.desc;
  if (bodyEl) {
    bodyEl.value = action === 'orders' ? '（GET 请求无请求体）' : bodyText;
    bodyEl.disabled = action === 'orders';
  }
  if (respDoc) {
    respDoc.textContent =
      action === 'chat'
        ? `{
  "object": "agent.reply",
  "agent": "${meta.id}",
  "request_id": "req_8f2c1a",
  "reply": {
    "text": "结论放在第一句，附下一步。",
    "chips": ["skill · 选型速查"],
    "handoff": null,
    "order_id": null
  },
  "usage": { "input_tokens": 18, "output_tokens": 96 }
}`
        : action === 'orders'
          ? `{
  "object": "list",
  "agent": "${meta.id}",
  "count": 2,
  "data": [
    {
      "order_id": "P20261124001",
      "customer": "华北矿运集团",
      "status": "making",
      "amount": 1284000,
      "stage": "量产与质检"
    }
  ]
}`
          : `{
  "object": "handoff",
  "task_id": "a_9d2c7b",
  "status": "accepted",
  "from": "${meta.id}",
  "to": "${meta.handoffTo[0] ?? 'cs'}",
  "topic": "${meta.topics[0] ?? 'task.request'}",
  "order_id": "P20261124001",
  "next": "GET /api/v1/agents/${meta.handoffTo[0] ?? 'cs'}/orders"
}`;
  }

  const sendBtn = qs<HTMLButtonElement>('[data-api-send]');
  if (sendBtn) sendBtn.disabled = false;
  const resp = qs<HTMLElement>('[data-api-resp]');
  if (resp) resp.textContent = '等待请求…';
  const http = qs<HTMLElement>('[data-http]');
  if (http) {
    http.textContent = '—';
    http.classList.remove('bad');
  }
  const ms = qs<HTMLElement>('[data-ms]');
  if (ms) ms.textContent = '';
}

async function sendApi() {
  const action = actionState.action;
  const bodyEl = qs<HTMLTextAreaElement>('[data-api-body]');
  const resp = qs<HTMLElement>('[data-api-resp]');
  const http = qs<HTMLElement>('[data-http]');
  const ms = qs<HTMLElement>('[data-ms]');
  if (!resp || !http) return;
  let body: Record<string, unknown> = {};
  if (action !== 'orders') {
    try {
      body = JSON.parse(bodyEl?.value ?? '{}');
    } catch {
      http.textContent = '422';
      http.classList.add('bad');
      resp.textContent = JSON.stringify({ error: 'invalid_json', message: '请求体不是合法 JSON' }, null, 2);
      if (ms) ms.textContent = '';
      return;
    }
  }
  const started = performance.now();
  try {
    const endpoint = action === 'orders' ? `${meta.apiBase}/orders` : `${meta.apiBase}${action === 'handoff' ? '/handoff' : '/chat'}`;
    const res = await fetch(endpoint, {
      method: action === 'orders' ? 'GET' : 'POST',
      headers: {
        authorization: `Bearer ${meta.token}`,
        ...(action === 'orders' ? {} : { 'content-type': 'application/json' }),
      },
      ...(action === 'orders' ? {} : { body: JSON.stringify(body) }),
    });
    const data = await res.json().catch(() => ({}));
    http.textContent = String(res.status);
    http.classList.toggle('bad', res.status >= 400);
    if (ms) ms.textContent = `${Math.round(performance.now() - started)} ms · ${action === 'orders' ? 'GET' : 'POST'}`;
    resp.textContent = JSON.stringify(data, null, 2);
    if (res.ok && action === 'handoff') {
      renderMini();
      toast('交接已写入 A2A 记录');
    }
  } catch (e) {
    http.textContent = 'ERR';
    http.classList.add('bad');
    if (ms) ms.textContent = '';
    resp.textContent = JSON.stringify({ error: 'request_failed', message: (e as Error).message }, null, 2);
  }
}

/* ---------- 启动 ---------- */
renderMsgs();
renderMini();
if (location.hash === '#api') switchTab('api');
else if (location.hash === '#caps') switchTab('caps');

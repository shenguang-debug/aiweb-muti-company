import { STATUSES, timeAgo } from '../data/types';
import { sendToLogin } from '../lib/api';
import { qs, esc } from '../lib/ui';

/**
 * 总览只使用服务端按当前登录人裁剪过的数据。
 * 不能用 localStorage 里的演示全集，否则财务会看到客服/采购/制造的订单与审批。
 */
type ApiOrder = {
  id: string;
  customer: string;
  status: string;
  amount: number;
  owner: string;
  events?: { at: number; by: string; title: string; note: string }[];
};
type ApiApproval = {
  id: string;
  title: string;
  orderId: string;
  amount: number;
  at: number;
  status: string;
};
type ApiAgent = { id: string; name: string; role: string; dept: string; short: string };

const today = new Date();
const week = ['日', '一', '二', '三', '四', '五', '六'];
const todayEl = qs('[data-today]');
if (todayEl) todayEl.textContent = `${today.getMonth() + 1} 月 ${today.getDate()} 日 · 周${week[today.getDay()]}`;

const set = (key: string, value: string) => {
  const el = qs(`[data-stat="${key}"]`);
  if (el) el.textContent = value;
};

const empty = (title: string, desc: string) =>
  `<div class="empty"><b>${esc(title)}</b><span>${esc(desc)}</span></div>`;

function publicNote(note: string): string {
  if (/单价|毛利|成本|¥|￥|\d[\d,]*\s*万|转化率|背压/.test(note)) {
    return '口径待确认，记录里没有已核过的数字。';
  }
  return note;
}

async function load<T>(url: string): Promise<T> {
  const res = await fetch(url, { credentials: 'same-origin' });
  if (res.status === 401) {
    sendToLogin();
    return new Promise(() => {});
  }
  if (!res.ok) throw new Error(`${url} ${res.status}`);
  return (await res.json()) as T;
}

async function paint() {
  const [ordersRes, approvalsRes, agentsRes] = await Promise.all([
    load<{ data: ApiOrder[] }>('/api/v1/orders'),
    load<{ data: ApiApproval[]; pending: number }>('/api/v1/approvals'),
    load<{ data: ApiAgent[] }>('/api/v1/agents'),
  ]);

  const orders = ordersRes.data || [];
  const pending = (approvalsRes.data || []).filter((a) => a.status === 'pending');
  const agents = agentsRes.data || [];
  const counts = Object.fromEntries(
    STATUSES.map((st) => [st.id, orders.filter((o) => o.status === st.id).length]),
  ) as Record<string, number>;

  set('open', String(orders.filter((o) => o.status !== 'done').length));
  set('unpaid', String(counts.unpaid || 0));
  set('pending', String(pending.length));
  set('done', String(counts.done || 0));

  const todo = qs('[data-todo-list]');
  if (todo) {
    todo.innerHTML = pending.length
      ? pending
          .slice(0, 4)
          .map(
            (a) => `<div class="todo-row">
          <span class="t-ic"><svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M10 3.4 17 16H3L10 3.4Z"/><path d="M10 8v3.2M10 13.6h.01"/></svg></span>
          <span class="t-main"><b>${esc(a.title)}</b><i>${esc(a.orderId)} · 数额待确认 · ${timeAgo(a.at)}</i></span>
          <a href="/workspace/approvals/">去处理</a>
        </div>`,
          )
          .join('')
      : empty('没有待审批', '新的超限报价、采购付款或转段申请会出现在这里。');
  }

  // 没有独立的 A2A 事件接口；从当前可见订单的事件里取最近动态，避免读到别部门的总线。
  const a2a = qs('[data-a2a-list]');
  if (a2a) {
    const events = orders
      .flatMap((o) =>
        (o.events || []).map((e) => ({ ...e, orderId: o.id, customer: o.customer, owner: o.owner })),
      )
      .sort((a, b) => b.at - a.at)
      .slice(0, 6);
    a2a.innerHTML = events.length
      ? events
          .map(
            (e) => `<div class="a2a-row">
        <span class="a2a-idx"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3.5 10h12M11 5.5l4.5 4.5-4.5 4.5"/></svg></span>
        <div class="a2a-main">
          <div class="top-line"><b>${esc(e.by)}</b><span>·</span><b>${esc(e.title)}</b><span class="topic">${esc(e.orderId)}</span></div>
          <p>${esc(publicNote(e.note))}</p>
        </div>
        <span class="a2a-time">${timeAgo(e.at)}</span>
      </div>`,
          )
          .join('')
      : empty('暂无动态', '当前阶段还没有订单事件。');
  }

  const rows = qs('[data-agent-rows]');
  if (rows) {
    rows.innerHTML = agents.length
      ? agents
          .map((a) => {
            const mine = orders.filter((o) => o.owner === a.id && o.status !== 'done');
            const last = orders
              .flatMap((o) => (o.events || []).filter((e) => e.by.includes(a.name)))
              .sort((x, y) => y.at - x.at)[0];
            return `<a class="arow" href="/workspace/agent/?id=${encodeURIComponent(a.id)}">
        <span class="av" style="background:#e9f1eb;color:#2a5b46">${esc(a.short.slice(0, 1))}</span>
        <span class="who-txt"><b>${esc(a.name)}</b><i>${esc(a.role)}</i></span>
        <span class="arow-side"><b>${mine.length} 单在办</b>${last ? timeAgo(last.at) + ' 有动态' : '暂无动态'}</span>
      </a>`;
          })
          .join('')
      : empty('没有可见的部门', '当前账号没有可访问的部门 Agent。');
  }

  const dist = qs('[data-dist]');
  const total = qs('[data-order-total]');
  if (total) total.textContent = String(orders.length);
  if (dist) {
    const bars = STATUSES.map((st) => {
      const n = counts[st.id] || 0;
      const w = orders.length ? (n / orders.length) * 100 : 0;
      return `<span class="s-${st.id}" style="width:${w}%"></span>`;
    }).join('');
    const color: Record<string, string> = {
      unpaid: '#d8a23f',
      making: '#5b93cf',
      ready: '#9a83cf',
      aftersales: '#cf7168',
      done: '#5fa17f',
    };
    const legend = STATUSES.map(
      (st) => `<div><i style="background:${color[st.id]}"></i>${st.name}<b>${counts[st.id] || 0}</b></div>`,
    ).join('');
    dist.innerHTML = `<div class="dist-bar">${bars}</div><div class="dist-legend">${legend}</div>`;
  }
}

paint().catch((err) => {
  console.error('[overview] load failed', err);
  ['open', 'unpaid', 'pending', 'done'].forEach((k) => set(k, '—'));
  const todo = qs('[data-todo-list]');
  if (todo) todo.innerHTML = empty('数据加载失败', '请刷新页面，或确认后端网关是否在线。');
  const a2a = qs('[data-a2a-list]');
  if (a2a) a2a.innerHTML = empty('数据加载失败', '没有读到当前账号可见的订单事件。');
  const rows = qs('[data-agent-rows]');
  if (rows) rows.innerHTML = empty('数据加载失败', '没有读到当前账号可见的部门。');
});

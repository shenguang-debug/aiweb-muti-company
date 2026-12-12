import { auth } from '../lib/store';
import { STATUSES, statusIndex, money, dateTime, shortDate } from '../data/types';
import type { Order } from '../data/types';
import { qs, esc, toast, statusPill } from '../lib/ui';

const session = auth.get();
if (!session || session.role !== 'customer') {
  location.replace('/login/?role=customer&next=' + encodeURIComponent(location.pathname + location.search));
}

const listEl = qs<HTMLElement>('[data-order-list]');
const detailEl = qs<HTMLElement>('[data-detail]');
const countEl = qs<HTMLElement>('[data-order-count]');

let mine: Order[] = [];
let selected: string | null = null;
const wanted = new URLSearchParams(location.search).get('no');

async function load() {
  try {
    const res = await fetch('/api/v1/me/orders', { credentials: 'same-origin' });
    if (res.status === 401) {
      location.replace('/login/?role=customer&next=' + encodeURIComponent(location.pathname));
      return;
    }
    const body = await res.json();
    mine = (body.data || []).map((b: Record<string, unknown>) => ({
      id: String(b.billId || b.id || ''),
      customer: String(b.customer || ''),
      customerId: session?.id ?? '',
      contact: String(b.contact || ''),
      phone: String(b.phone || ''),
      product: String(b.product || ''),
      productName: String(b.productName || ''),
      qty: Number(b.qty || 0),
      amount: Number(b.amount || 0),
      unitPrice: Number(b.unitPrice || 0),
      scenario: String(b.remark || ''),
      displacement: '',
      status: String(b.status || 'unpaid') as Order['status'],
      stageId: '',
      progress: Number(b.progress || 0),
      createdAt: Number(b.createdAt || 0),
      dueAt: Number(b.dueAt || 0),
      owner: 'cs',
      source: 'portal',
      events: [],
      shipments: [],
      docs: [],
      stageName: String(b.stageName || ''),
    })) as (Order & { stageName?: string })[];
    mine.sort((a, b) => b.createdAt - a.createdAt);
    selected = mine.find((o) => o.id === wanted)?.id ?? mine[0]?.id ?? null;
    if (!mine.length && wanted) toast('这个账号下没有这个单号', 'warn');
    renderList();
    renderDetail();
  } catch (e) {
    if (listEl) listEl.innerHTML = `<div class="ol-empty">读取订单失败：${esc((e as Error).message)}</div>`;
  }
}

function renderList() {
  if (!listEl) return;
  if (countEl) countEl.textContent = `${mine.length} 单`;
  if (!mine.length) {
    listEl.innerHTML = `<div class="ol-empty">还没有订单。<br /><a href="/service/" style="color:var(--green)">去问客服，或下单 →</a></div>`;
    return;
  }
  listEl.innerHTML = mine
    .map(
      (o) => `<button type="button" class="ol-item ${o.id === selected ? 'on' : ''}" data-order="${o.id}">
      <div class="ol-top"><span class="oid">${o.id}</span>${statusPill(o.status)}</div>
      <b>${esc(o.productName)} · ${o.qty} 套</b>
      <div class="meta"><span>${money(o.amount)}</span><span>${shortDate(o.createdAt)} 建单</span></div>
    </button>`
    )
    .join('');
}

function renderDetail() {
  if (!detailEl) return;
  const o = mine.find((x) => x.id === selected);
  if (!o) {
    detailEl.innerHTML = `<div class="empty" style="padding:64px 24px"><b>还没有订单</b><span>在在线客服里说「我要下单」，填一张表就能建单。</span><a class="btn" href="/service/" style="margin-top:8px">去在线客服</a></div>`;
    return;
  }
  const idx = statusIndex(o.status);
  const steps = STATUSES.map((st, i) => {
    const ev = [...o.events].reverse().find((e) => e.status === st.id);
    const cls = i < idx || o.status === 'done' ? 'done' : i === idx ? 'now' : '';
    return `<div class="td-step ${cls}">
      <span class="dot"></span>
      <b>${st.name}</b>
      <i>${ev ? dateTime(ev.at).slice(0, 5) : i === idx ? '进行中' : '待更新'}</i>
    </div>`;
  }).join('');

  const events = [...o.events]
    .reverse()
    .map(
      (e, i) => `<div class="tl ${i === 0 ? 'now' : ''}">
      <span class="tl-dot"></span>
      <div class="tl-body"><b>${esc(e.title)}</b>${e.note ? `<p>${esc(e.note)}</p>` : ''}<span>${esc(e.by)} · ${dateTime(e.at)}</span></div>
    </div>`
    )
    .join('');

  const ship = o.shipments.length
    ? o.shipments
        .map(
          (x) => `<div class="ship-card" style="margin-bottom:8px"><b>${esc(x.carrier)}</b>
        <div class="row"><span>运单号</span><strong>${esc(x.no)}</strong></div>
        <div class="row"><span>状态</span><span>${esc(x.status)}</span></div>
        <div class="row"><span>预计到达</span><span>${esc(x.eta)}</span></div></div>`
        )
        .join('')
    : `<div class="small faint">还没有发运信息。下线质检后会同步承运商与运单号。</div>`;

  const docs = o.docs.length
    ? o.docs
        .map(
          (d) => `<a href="#" onclick="return false"><svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M5 2.5h6l4 4v11H5z"/><path d="M11 2.5v4h4"/></svg>${esc(d.name)}<span>${esc(d.kind)}</span></a>`
        )
        .join('')
    : `<div class="small faint">暂无单据。</div>`;

  detailEl.innerHTML = `<div class="td-head">
    <div class="td-top">
      <span class="oid">${o.id}</span>
      ${statusPill(o.status)}
      <span class="tag">${o.source === 'portal' ? '门户建单' : '内部建单'}</span>
    </div>
    <h2>${esc(o.productName)} · ${o.qty} 套</h2>
    <div class="sub">${esc(o.customer)} · ${esc(o.scenario)} · 编号 ${esc(o.product)}</div>
    <div class="td-meta">
      <div><span>订单金额</span><b>${money(o.amount)}</b></div>
      <div><span>单价</span><b>${money(o.unitPrice)}</b></div>
      <div><span>建单日期</span><b>${shortDate(o.createdAt)}</b></div>
      <div><span>预计交付</span><b>${shortDate(o.dueAt)}</b></div>
      <div><span>当前环节</span><b>${esc((o as Order & { stageName?: string }).stageName || '处理中')}</b></div>
    </div>
  </div>
  <div class="td-steps">${steps}</div>
  <div class="td-body">
    <div class="td-sec">
      <h4>进度记录</h4>
      <div class="timeline">${events}</div>
    </div>
    <div class="td-sec">
      <h4>物流</h4>
      ${ship}
      <h4 style="margin-top:18px">单据</h4>
      <div class="td-docs">${docs}</div>
    </div>
  </div>
  <div class="td-cta">
    <a class="btn primary" href="/service/${o.status === 'aftersales' ? '?channel=after' : ''}">联系${o.status === 'aftersales' ? '售后' : '客服'}</a>
  </div>`;
}

listEl?.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-order]');
  if (!btn) return;
  selected = btn.dataset.order!;
  const url = new URL(location.href);
  url.searchParams.set('no', selected);
  history.replaceState(null, '', url.toString());
  renderList();
  renderDetail();
});

void load();

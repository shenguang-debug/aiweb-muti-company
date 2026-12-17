import { state, auth, flow, people } from '../lib/store';
import { STATUSES, dateTime, shortDate, timeAgo, statusMeta } from '../data/types';
import type { Approval, Order, OrderStatus } from '../data/types';
import { kernelApi as api } from '../lib/api';
import { qs, qsa, toast, statusPill, esc, debounce } from '../lib/ui';

const s = state.load();
const session = auth.get();
type KernelEvent = { from: string; to: string; topic: string; summary: string; at: number; orderId?: string };
let orders: Order[] = [];
let approvals: Approval[] = [];
let kernelEvents: KernelEvent[] = [];
let query = '';
let owner = '';
let currentId: string | null = null;

const board = qs<HTMLElement>('[data-board]');
const countEl = qs<HTMLElement>('[data-result-count]');
const mask = qs<HTMLElement>('[data-mask]');
const modal = qs<HTMLElement>('[data-order-modal]');
const modalCard = modal?.querySelector<HTMLElement>('.modal-card') ?? null;
const drawer = qs<HTMLElement>('[data-drawer]');
const ownerFilter = qs<HTMLSelectElement>('[data-owner-filter]');
const badgeEl = qs<HTMLElement>('[data-nav-ap-badge]');

const toneColor: Record<string, string> = {
  amber: '#d8a23f',
  blue: '#5b93cf',
  violet: '#9a83cf',
  red: '#cf7168',
  green: '#5fa17f',
};

if (ownerFilter) {
  ownerFilter.innerHTML =
    `<option value="">全部</option>` +
    people
      .agentList(s)
      .map((a) => `<option value="${esc(a.id)}">${esc(a.short || a.name)}</option>`)
      .join('');
  ownerFilter.addEventListener('change', () => {
    owner = ownerFilter.value;
    render();
  });
}

function render() {
  if (!board) return;
  const q = query.trim().toLowerCase();
  const list = orders.filter((o) => {
    if (owner && o.owner !== owner) return false;
    if (!q) return true;
    return (
      o.id.toLowerCase().includes(q) ||
      o.customer.toLowerCase().includes(q) ||
      o.productName.toLowerCase().includes(q) ||
      (o.scenario || '').toLowerCase().includes(q)
    );
  });
  if (countEl) countEl.textContent = `${list.length} / ${orders.length} 单`;

  board.innerHTML = STATUSES.map((st) => {
    const items = list.filter((o) => o.status === st.id);
    return `<section class="col" aria-label="${st.name}">
      <div class="col-head">
        <span class="dot" style="background:${toneColor[st.tone]}"></span>
        <b>${st.name}</b>
        <span class="n">${items.length}</span>
        <span class="sum"></span>
      </div>
      <div class="col-body">
        ${
          items.length
            ? items
                .map(
                  (o) => `<button class="ocard" type="button" data-order-id="${o.id}">
            <div class="oid">${o.id}<span>${shortDate(o.createdAt)}</span></div>
            <div class="cust">${esc(o.customer)}</div>
            <div class="prod">${esc(o.productName)} · ${esc(o.scenario)}</div>
            <div class="amtx"><span class="amt">待财务确认</span><span class="qty">${o.qty} 套</span></div>
            ${o.risk ? `<div class="risk"><svg width="11" height="11" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M10 3.4 17 16H3L10 3.4Z"/><path d="M10 8v3.2M10 13.6h.01"/></svg>${esc(o.risk)}</div>` : ''}
            <div class="card-foot">
              <span class="who"><i class="av" style="background:${people.agent(s, o.owner).soft};color:${people.agent(s, o.owner).color};width:19px;height:19px;font-size:9.5px;border-radius:6px">${people.agent(s, o.owner).initial}</i>${esc(people.agent(s, o.owner).short)}</span>
              <span class="due">${shortDate(o.dueAt)} 交</span>
            </div>
          </button>`
                )
                .join('')
            : `<div class="col-empty">暂无订单</div>`
        }
      </div>
    </section>`;
  }).join('');
}

function pipe(order: Order) {
  const idx = flow.index(s, order.stageId);
  return s.flow
    .map((st, i) => {
      let cls = '';
      if (order.status === 'done' || (idx >= 0 && i < idx)) cls = 'done';
      else if (i === idx) cls = 'now';
      const agent = people.agent(s, st.owner);
      return `<div class="pipe-step ${cls}">
        <span class="pipe-dot">${cls === 'done' ? '<svg width="8" height="8" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="3"><path d="m4 10 4 4 8-8"/></svg>' : ''}</span>
        <div class="pipe-body">
          <b>${esc(st.name)}</b>
          <i>${esc(agent.short)} · ${statusMeta(st.status).name}${st.approval ? ' · 需审批' : ''}</i>
          ${i === idx && order.status !== 'done' ? `<div class="meta">当前环节</div>` : ''}
        </div>
      </div>`;
    })
    .join('');
}

function detailHtml(o: Order) {
  const pending = approvals.find((a) => a.orderId === o.id && a.status === 'pending');
  const a2a = kernelEvents.filter((e) => e.orderId === o.id).slice(0, 4);
  const docs = (o.docs || []).length
    ? o.docs
        .map(
          (d) => `<div class="doc-row"><svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M5 2.5h6l4 4v11H5z"/><path d="M11 2.5v4h4"/></svg>${esc(d.name)}<span>${esc(d.kind)}</span></div>`
        )
        .join('')
    : `<div class="small faint">暂无单据</div>`;
  const ship = (o.shipments || []).length
    ? o.shipments
        .map(
          (x) => `<div class="ship-card" style="margin-bottom:8px">
        <b>${esc(x.carrier)} · ${esc(x.status)}</b>
        <div class="row"><span>运单号</span><strong>${esc(x.no)}</strong></div>
        <div class="row"><span>预计到达</span><span>${esc(x.eta)}</span></div>
      </div>`
        )
        .join('')
    : '';
  const events = [...(o.events || [])]
    .reverse()
    .map(
      (e, i) => `<div class="tl ${i === 0 ? 'now' : ''}">
      <span class="tl-dot"></span>
      <div class="tl-body"><b>${esc(e.title)}</b>${e.note ? `<p>${esc(e.note)}</p>` : ''}<span>${esc(e.by)} · ${dateTime(e.at)}</span></div>
    </div>`
    )
    .join('');

  const stage = flow.stage(s, o.stageId);
  const canOperate = !session?.deptId || (stage?.owner ?? o.owner) === session.deptId;
  const actions = canOperate
    ? `<button class="btn primary" type="button" data-advance ${o.status === 'done' ? 'disabled' : ''}>推进到下一环节</button>
    <select class="select" data-status-select aria-label="更新订单状态">
      ${STATUSES.map((x) => `<option value="${x.id}" ${x.id === o.status ? 'selected' : ''}>${x.name}</option>`).join('')}
    </select>
    <button class="btn" type="button" data-status-apply>更新状态</button>`
    : `<span class="small faint">当前环节由${esc(people.agent(s, stage?.owner ?? o.owner).short)}处理，仅可查看</span>`;

  return `<div class="drawer-head">
    <div class="d-head">
      <div>
        <h2>${esc(o.customer)}</h2>
        <div class="sub"><span class="mono">${o.id}</span> · ${esc(o.productName)} · ${o.qty} 套 · ${esc(o.source === 'portal' ? '客户门户建单' : '内部建单')}</div>
      </div>
      ${statusPill(o.status)}
      <button class="icon-btn" type="button" data-close-drawer aria-label="关闭"><svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5"><path d="m5 5 10 10M15 5 5 15"/></svg></button>
    </div>
    <div class="d-amount">
      <div><span>订单金额</span><b>待财务确认</b></div>
      <span>单价待财务确认 · 交期待确认</span>
    </div>
  </div>
  <div class="drawer-body">
    ${
      pending
        ? `<div class="risk" style="background:var(--amber-soft);color:var(--amber);padding:9px 11px;border-radius:8px;font-size:12px;display:flex;gap:6px;align-items:center">
            <svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M10 3.4 17 16H3L10 3.4Z"/><path d="M10 8v3.2M10 13.6h.01"/></svg>
            待审批 ${pending.id} · ${esc(pending.title)}，通过后才能进入下一环节
          </div>`
        : ''
    }
    <div class="d-sec">
      <h4>流程进度 <span>${esc(people.agent(s, o.owner).name)} 负责</span></h4>
      <div class="pipe">${pipe(o)}</div>
    </div>
    <div class="d-sec">
      <h4>订单信息</h4>
      <dl class="kv">
        <dt>客户</dt><dd>${esc(o.customer)}</dd>
        <dt>联系人</dt><dd>${esc(o.contact)}<br /><span class="faint">${esc(o.phone)}</span></dd>
        <dt>产品</dt><dd>${esc(o.productName)}<br /><span class="mono">${esc(o.product)}</span></dd>
        <dt>数量</dt><dd>${o.qty} 套</dd>
        <dt>工况</dt><dd>${esc(o.scenario)}</dd>
        <dt>排量</dt><dd>${esc(o.displacement)}</dd>
        <dt>建单</dt><dd>${dateTime(o.createdAt)}</dd>
        <dt>付款</dt><dd>${o.paidAt ? dateTime(o.paidAt) + ' 到账' : '未到账'}</dd>
      </dl>
      ${o.risk ? `<div class="small" style="margin-top:10px;color:var(--amber)">风险：${esc(o.risk)}</div>` : ''}
    </div>
    <div class="d-sec">
      <h4>最近交接</h4>
      ${
        a2a.length
          ? a2a
              .map(
                (e) => `<div class="a2a-row" style="padding:8px 0;border-top:1px solid #f0f2ec">
          <div class="a2a-main"><div class="top-line"><b>${esc(people.agent(s, e.from).short)}</b><span>→</span><b>${esc(people.agent(s, e.to).short)}</b><span class="topic">${esc(e.topic)}</span></div><p>${esc(e.summary)}</p></div>
          <span class="a2a-time">${timeAgo(e.at)}</span></div>`
              )
              .join('')
          : `<div class="small faint">还没有交接记录</div>`
      }
    </div>
    <div class="d-sec">
      <h4>事件记录</h4>
      <div class="timeline">${events || '<div class="small faint">暂无事件</div>'}</div>
    </div>
    <div class="d-sec">
      <h4>单据与物流</h4>
      ${ship}
      <div class="doc-list">${docs}</div>
    </div>
  </div>
  <div class="drawer-actions">${actions}</div>`;
}

async function refresh() {
  const [orderList, approvalList, stateBody] = await Promise.all([
    api<{ data: Order[] }>('/orders?scope=all'),
    api<{ data: Approval[]; recent?: Approval[] }>('/approvals').catch(() => ({ data: [] })),
    api<{ events?: KernelEvent[] }>('/state').catch(() => ({ events: [] })),
  ]);
  orders = orderList.data || [];
  approvals = approvalList.data || [];
  kernelEvents = stateBody.events || [];
  if (badgeEl) {
    badgeEl.textContent = String(approvals.length);
    badgeEl.hidden = approvals.length === 0;
  }
  render();
}

function openDrawer(id: string) {
  currentId = id;
  const o = orders.find((x) => x.id === id);
  if (!o || !drawer) return;
  drawer.innerHTML = detailHtml(o);
  drawer.classList.add('is-on');
  drawer.setAttribute('aria-hidden', 'false');
  mask?.classList.add('is-on');
  drawer.querySelector('[data-close-drawer]')?.addEventListener('click', closeAll);
  drawer.querySelector('[data-advance]')?.addEventListener('click', async () => {
    try {
      const result = await api<{ ok: boolean; message: string }>(`/orders/${encodeURIComponent(id)}/advance`, {
        method: 'POST',
        body: JSON.stringify({ by: session?.name ?? '员工' }),
      });
      toast(result.message, result.ok ? 'ok' : 'warn');
      await refresh();
      if (result.ok) openDrawer(id);
    } catch (e) {
      toast((e as Error).message, 'bad');
    }
  });
  drawer.querySelector('[data-status-apply]')?.addEventListener('click', async () => {
    const sel = drawer!.querySelector<HTMLSelectElement>('[data-status-select]');
    if (!sel) return;
    try {
      await api(`/orders/${encodeURIComponent(id)}/status`, {
        method: 'POST',
        body: JSON.stringify({ status: sel.value, by: session?.name ?? '员工' }),
      });
      await refresh();
      openDrawer(id);
      toast(`状态已更新为「${statusMeta(sel.value as OrderStatus).name}」`);
    } catch (e) {
      toast((e as Error).message, 'bad');
    }
  });
}

function closeAll() {
  modal?.classList.remove('is-on');
  modalCard?.classList.remove('is-on');
  modal?.setAttribute('aria-hidden', 'true');
  drawer?.classList.remove('is-on');
  drawer?.setAttribute('aria-hidden', 'true');
  mask?.classList.remove('is-on');
  currentId = null;
}

board?.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-order-id]');
  if (btn) openDrawer(btn.dataset.orderId!);
});

qs('[data-search]')?.addEventListener(
  'input',
  debounce((e: Event) => {
    query = (e.target as HTMLInputElement).value;
    render();
  }, 120)
);

/* 新建订单 */
const priceInput = qs<HTMLInputElement>('input[name="price"]');
const qtyInput = qs<HTMLInputElement>('input[name="qty"]');
const amountPreview = qs<HTMLElement>('[data-amount-preview]');
const form = qs<HTMLFormElement>('[data-order-form]');

function updateAmount() {
  const price = Number(priceInput?.value || 0);
  const qty = Number(qtyInput?.value || 0);
  if (amountPreview) amountPreview.textContent = '待财务确认';
}
priceInput?.addEventListener('input', updateAmount);
qtyInput?.addEventListener('input', updateAmount);
updateAmount();

qs<HTMLSelectElement>('[data-sku]')?.addEventListener('change', (e) => {
  const opt = (e.target as HTMLSelectElement).selectedOptions[0];
  if (priceInput && opt?.dataset.price) priceInput.value = opt.dataset.price;
  updateAmount();
});

qs('[data-new-order]')?.addEventListener('click', () => {
  modal?.classList.add('is-on');
  modalCard?.classList.add('is-on');
  modal?.setAttribute('aria-hidden', 'false');
  mask?.classList.add('is-on');
  form?.querySelector<HTMLInputElement>('input[name="scenario"]')?.focus();
});

qsa('[data-modal-close]').forEach((b) => b.addEventListener('click', closeAll));
mask?.addEventListener('click', closeAll);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeAll();
});

form?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(form);
  const custId = String(fd.get('customer'));
  const customerOpt = form.querySelector<HTMLSelectElement>('[name="customer"]')?.selectedOptions[0];
  const sku = String(fd.get('sku'));
  const skuOpt = form.querySelector<HTMLSelectElement>('[name="sku"]')?.selectedOptions[0];
  const qty = Math.max(1, Math.min(999, Number(fd.get('qty') || 1)));
  const price = Math.max(1, Number(fd.get('price') || 0));
  const scenario = String(fd.get('scenario') || '').trim();
  const note = String(fd.get('note') || '').trim();
  if (!customerOpt || !skuOpt) return;

  try {
    const order = await api<Order>('/orders', {
      method: 'POST',
      body: JSON.stringify({
        customer: customerOpt.dataset.name ?? customerOpt.textContent ?? '',
        customer_id: custId,
        contact: customerOpt.dataset.contact ?? '',
        phone: customerOpt.dataset.phone ?? '',
        sku,
        product_name: skuOpt.dataset.name ?? sku,
        qty,
        unit_price: price,
        scenario: scenario + (note ? ` · ${note}` : ''),
        displacement: scenario.match(/\d+(\.\d+)?\s*[Ll升]/)?.[0] ?? '待补充',
        source: 'workspace',
        by: session?.name ?? '员工',
      }),
    });
    closeAll();
    await refresh();
    openDrawer(order.id);
    toast(`已建立订单 ${order.id}`);
  } catch (err) {
    toast((err as Error).message, 'bad');
  }
});

void refresh().catch((e) => {
  if (board) board.innerHTML = `<div class="empty panel"><b>读取订单失败</b><span>${esc((e as Error).message)}</span></div>`;
});

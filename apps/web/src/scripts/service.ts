import { state, auth, portal } from '../lib/store';
import { PRODUCTS, productBySku } from '../data/catalog';
import { timeAgo, shortDate } from '../data/types';
import type { PortalMessage } from '../data/types';
import { renderMarkdown } from '../lib/markdown';
import { qs, qsa, toast, esc, statusPill } from '../lib/ui';

let s = state.load();
const session = auth.get();
if (!session || session.role !== 'customer') {
  location.replace('/login/?role=customer&next=' + encodeURIComponent(location.pathname + location.search));
}

let channel: 'sales' | 'after' = new URLSearchParams(location.search).get('channel') === 'after' ? 'after' : 'sales';

const msgsEl = qs<HTMLElement>('[data-msgs]');
const quickEl = qs<HTMLElement>('[data-quick]');
const input = qs<HTMLTextAreaElement>('[data-input]');
const nameEl = qs<HTMLElement>('[data-agent-name]');
const miniEl = qs<HTMLElement>('[data-mini-orders]');

const QUICK: Record<'sales' | 'after', string[]> = {
  sales: ['矿卡 10L 怎么选', '轻卡 4.5L 用哪种', '再生灯亮了怎么办', '我要下单'],
  after: ['再生灯常亮', '动力发闷', '尿素结晶', '我要报修'],
};

function greeting(ch: 'sales' | 'after'): PortalMessage {
  const company = session?.company ?? '你好';
  return {
    id: 'g' + Date.now().toString(36),
    at: Date.now(),
    role: 'agent',
    channel: ch,
    text:
      ch === 'sales'
        ? `${company}，我是销售助手。说车型和排量就能先给结构倾向；要下单我发你一张表，价格与交期由财务核价。`
        : `${company}，这里是售后入口。说现象就行，比如再生灯常亮、动力发闷、尿素结晶；我先按知识库初判，需要时再建维修工单。`,
  };
}

function ensureGreeting() {
  if (!session) return;
  const list = portal.thread(s, session.id);
  if (!list.some((m) => m.channel === channel)) {
    list.push(greeting(channel));
    state.save(s);
  }
}

function formHtml() {
  return `<form class="order-form" data-order-form>
    <label class="field"><span>产品</span>
      <select class="select" name="sku">
        ${PRODUCTS.map((p) => `<option value="${p.sku}" data-price="${p.price}">${esc(p.name)} · ${p.sku}</option>`).join('')}
      </select>
    </label>
    <div class="row2">
      <label class="field"><span>数量 <i>套</i></span><input class="input" name="qty" type="number" min="1" max="999" value="10" required /></label>
      <label class="field"><span>车型 / 排量</span><input class="input" name="scenario" placeholder="矿卡 10L" /></label>
    </div>
    <button class="btn primary" type="submit">提交需求，等财务核价</button>
  </form>`;
}

function msgHtml(m: PortalMessage) {
  const mine = m.role === 'customer';
  const human = m.role === 'staff';
  const text = mine ? esc(m.text).replace(/\n/g, '<br />') : `<div class="md">${renderMarkdown(m.text)}</div>`;
  const body = `<div class="pbubble${mine ? '' : ' md'}">${text}${
    m.card?.kind === 'order-form'
      ? formHtml()
      : m.card?.kind === 'order-ok'
        ? `<div class="mcard"><div class="mc-head">订单已建立</div><div class="row"><span>单号</span><b class="mono">${esc(m.card.orderId)}</b></div><div class="row"><span>下一步</span><span>财务核价 → 待支付</span></div></div><a class="btn sm" style="margin-top:8px" href="/track/?no=${encodeURIComponent(m.card.orderId)}">查看订单进度</a>`
        : ''
  }</div>`;
  return `<div class="pmsg ${mine ? 'me' : ''} ${human ? 'human' : ''}" data-msg="${m.id}">
    ${mine ? '' : `<span class="avatar">${human ? '人' : m.channel === 'sales' ? '销' : '售'}</span>`}
    <div>
      ${body}
      <div class="ptime">${mine ? '我' : human ? '人工客服' : m.channel === 'sales' ? '销售助手' : '售后助手'} · ${timeAgo(m.at)}</div>
    </div>
  </div>`;
}

function renderMsgs() {
  if (!msgsEl || !session) return;
  const list = s.portal[session.id] ?? [];
  const view = list.filter((m) => m.channel === channel);
  if (!view.length) {
    msgsEl.innerHTML = `<div class="empty"><b>还没有对话</b><span>发一句试试。</span></div>`;
    return;
  }
  msgsEl.innerHTML = view.map(msgHtml).join('');
  msgsEl.scrollTop = msgsEl.scrollHeight;
}

let miniOrders: { id: string; status: string; productName: string; qty: number; customer: string; createdAt: number }[] = [];
async function loadMini() {
  if (!session) return;
  try {
    const res = await fetch('/api/v1/me/orders', { credentials: 'same-origin' });
    if (!res.ok) return;
    const data = await res.json();
    miniOrders = (data.data || []).map((b: Record<string, unknown>) => ({
      id: String(b.billId || b.id || ''),
      status: String(b.status || 'unpaid'),
      productName: String(b.productName || ''),
      qty: Number(b.qty || 0),
      customer: String(b.customer || ''),
      createdAt: Number(b.createdAt || 0),
    })).slice(0, 4);
    renderMini();
  } catch (_) {}
}

function renderMini() {
  if (!miniEl || !session) return;
  miniEl.innerHTML = miniOrders.length
    ? miniOrders
        .map(
          (o) => `<a class="mini-order" href="/track/?no=${o.id}">
        <div class="mo-top"><span class="oid">${o.id}</span>${statusPill(o.status)}</div>
        <b>${esc(o.productName)} · ${o.qty} 套</b>
        <div class="mo-foot"><span>${esc(o.customer)}</span><span>${shortDate(o.createdAt)}</span></div>
      </a>`
        )
        .join('')
    : `<div class="empty" style="padding:22px 12px"><span>还没有订单</span></div>`;
}

function renderChannel() {
  qsa<HTMLButtonElement>('[data-channel] button').forEach((b) => b.classList.toggle('on', b.dataset.ch === channel));
  if (nameEl) nameEl.textContent = channel === 'sales' ? '销售助手' : '售后助手';
  if (quickEl) {
    quickEl.innerHTML = QUICK[channel].map((q) => `<button type="button" data-quick-text="${esc(q)}">${esc(q)}</button>`).join('');
  }
  if (input) {
    input.placeholder = channel === 'sales' ? '说车型和排量，或直接说「我要下单」…' : '描述现象，例如「再生灯常亮、动力发闷」…';
  }
  const url = new URL(location.href);
  if (channel === 'after') url.searchParams.set('channel', 'after');
  else url.searchParams.delete('channel');
  history.replaceState(null, '', url.toString());
  ensureGreeting();
  renderMsgs();
}

async function send() {
  if (!input || !session) return;
  const text = input.value.trim();
  if (!text) return;
  const list = portal.thread(s, session.id);
  list.push({ id: 'm' + Date.now().toString(36), at: Date.now(), role: 'customer', channel, text });
  input.value = '';
  input.style.height = 'auto';
  state.save(s);
  renderMsgs();

  if (msgsEl) {
    const t = document.createElement('div');
    t.className = 'pmsg';
    t.innerHTML = `<span class="avatar">${channel === 'sales' ? '销' : '售'}</span><div class="pbubble"><span class="typing"><i></i><i></i><i></i></span></div>`;
    msgsEl.appendChild(t);
    msgsEl.scrollTop = msgsEl.scrollHeight;
  }

  try {
    const res = await fetch('/api/v1/me/chat', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message: text, channel }),
    });
    if (res.status === 401) {
      location.replace('/login/?role=customer&next=' + encodeURIComponent(location.pathname));
      return;
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
    if (data.takenOver) {
      const banner = qs<HTMLElement>('[data-human]');
      if (banner) banner.hidden = false;
      state.save(s);
      renderMsgs();
      return;
    }
    const answer = data.answer || data.reply?.text || '（没有返回内容）';
    const wantsOrder = channel === 'sales' && /下单|购买|订货|要货|买/.test(text);
    list.push({
      id: 'm' + Date.now().toString(36) + 'r',
      at: Date.now(),
      role: 'agent',
      channel,
      text: answer,
      orderId: data.reply?.order_id,
      card: wantsOrder ? { kind: 'order-form' } : undefined,
    });
    state.save(s);
  } catch (e) {
    list.push({
      id: 'm' + Date.now().toString(36) + 'e',
      at: Date.now(),
      role: 'agent',
      channel,
      text: '客服暂时不可用：' + (e as Error).message,
    });
    state.save(s);
    toast((e as Error).message, 'bad');
  }
  renderMsgs();
}

qsa<HTMLButtonElement>('[data-channel] button').forEach((b) =>
  b.addEventListener('click', () => {
    channel = b.dataset.ch as 'sales' | 'after';
    renderChannel();
  })
);

quickEl?.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-quick-text]');
  if (!b || !input) return;
  input.value = b.dataset.quickText!;
  input.focus();
});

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

msgsEl?.addEventListener('submit', async (e) => {
  const form = (e.target as HTMLElement).closest<HTMLFormElement>('[data-order-form]');
  if (!form || !session) return;
  e.preventDefault();
  const fd = new FormData(form);
  const sku = String(fd.get('sku'));
  const product = productBySku(sku);
  const qty = Math.max(1, Math.min(999, Number(fd.get('qty') || 1)));
  const scenario = String(fd.get('scenario') || '').trim();
  if (!product) return;

  let order: { id: string };
  try {
    const res = await fetch('/api/v1/orders', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        customer: session.company ?? session.name,
        customer_id: session.id,
        contact: session.contact ?? session.name,
        phone: session.phone ?? '',
        sku,
        product_name: product.name,
        qty,
        unit_price: product.price,
        scenario: scenario || '客户门户提交，工况待补充',
        displacement: scenario.match(/\d+(\.\d+)?\s*[Ll升]/)?.[0] ?? '待补充',
        source: 'portal',
        by: '客服 · 销售',
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
    order = { id: String(data.id || data.billId || '') };
    if (!order.id) throw new Error('服务端没有返回单号');
  } catch (err) {
    toast((err as Error).message, 'bad');
    return;
  }
  const holder = form.closest<HTMLElement>('[data-msg]');
  if (holder) {
    const list = portal.thread(s, session.id);
    const src = list.find((m) => m.id === holder.dataset.msg);
    if (src) src.card = undefined;
  }
  const list = portal.thread(s, session.id);
  list.push({
    id: 'm' + Date.now().toString(36) + 'ok',
    at: Date.now(),
    role: 'agent',
    channel,
    text: `收到，已建立订单 ${order.id}：${product.name} ${qty} 套，当前「待支付」。\n财务核价后会从订单进度里更新，定金到账即转入制造中。`,
    orderId: order.id,
    card: { kind: 'order-ok', orderId: order.id },
  });
  state.save(s);
  renderMsgs();
  renderMini();
  toast(`订单 ${order.id} 已提交`);
});

async function pullStaff() {
  if (!session) return;
  try {
    const res = await fetch(`/api/v1/me/thread?channel=${channel}`, { credentials: 'same-origin' });
    if (!res.ok) return;
    const data = await res.json();
    const banner = qs<HTMLElement>('[data-human]');
    if (banner) banner.hidden = data.mode !== 'human';
    const list = portal.thread(s, session.id);
    let changed = false;
    for (const item of data.messages || []) {
      if (item.from !== 'staff' || list.some((row) => row.id === item.id)) continue;
      list.push({
        id: String(item.id),
        at: Number(item.at || Date.now()),
        role: 'staff',
        channel,
        text: String(item.text || ''),
      });
      changed = true;
    }
    if (changed) {
      state.save(s);
      renderMsgs();
    }
  } catch {
    /* 下一次再拉 */
  }
}

renderChannel();
void loadMini();
void pullStaff();
window.setInterval(() => void pullStaff(), 4000);

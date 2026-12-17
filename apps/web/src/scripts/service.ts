import { state, auth, portal } from '../lib/store';
import { PRODUCTS, productBySku } from '../data/catalog';
import { timeAgo, shortDate, statusMeta } from '../data/types';
import type { OrderStatus, PortalFile, PortalMessage } from '../data/types';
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

const KNOWN_STATUS = ['unpaid', 'making', 'ready', 'aftersales', 'done'];
let deskMode: 'ai' | 'waiting' | 'human' = 'ai';

function statusName(status: string): string {
  return KNOWN_STATUS.includes(status) ? statusMeta(status as OrderStatus).name : '处理中';
}

function fileHtml(files: PortalFile[] | undefined): string {
  return (files || [])
    .map((file) => {
      if (file.kind === 'order') {
        return `<div class="attach-order"><b>${esc(file.name)}</b><span class="mono">${esc(file.id)}</span><span>${esc(file.detail || '')}</span></div>`;
      }
      if (file.kind === 'image') {
        return `<img class="attach-pic" src="/api/v1/portal/files/${encodeURIComponent(file.id)}" alt="${esc(file.name)}" />`;
      }
      return `<a class="attach-file" href="/api/v1/portal/files/${encodeURIComponent(file.id)}">${esc(file.name)}</a>`;
    })
    .join('');
}

function visibleText(text: string, files: PortalFile[] | undefined): string {
  const placeholder = text === '（图片）' || text === '（文件）' || text === '（附件）';
  const order = (files || []).find((file) => file.kind === 'order');
  if (!text || (placeholder && files?.length) || (order && text.includes(order.id))) return '';
  return text;
}

function msgHtml(m: PortalMessage) {
  const mine = m.role === 'customer';
  const human = m.role === 'staff';
  const shown = visibleText(m.text, m.files);
  const text = !shown ? '' : mine ? esc(shown).replace(/\n/g, '<br />') : `<div class="md">${renderMarkdown(shown)}</div>`;
  const body = `<div class="pbubble${mine ? '' : ' md'}">${text}${fileHtml(m.files)}${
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
        <div class="mo-top"><b>${esc(o.productName)} · ${o.qty} 套</b>${statusPill(o.status)}</div>
        <div class="mo-foot"><span class="oid">${esc(o.id)}</span><span>${shortDate(o.createdAt)}</span></div>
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
  void pullStaff();
}

function setDesk(mode: string) {
  deskMode = mode === 'waiting' || mode === 'human' ? mode : 'ai';
  const banner = qs<HTMLElement>('[data-human]');
  if (!banner) return;
  if (deskMode === 'ai') {
    banner.hidden = true;
    banner.textContent = '';
    return;
  }
  banner.hidden = false;
  banner.textContent = deskMode === 'human' ? '人工客服已接入，助手先不回复。' : '已转人工，等待客服接入。助手先不回复。';
}

function wantsHuman(text: string): boolean {
  return /转人工|找人工|转接人工/.test(text);
}

async function postChat(text: string, files: PortalFile[] = []) {
  if (!session) return;
  const list = portal.thread(s, session.id);
  list.push({ id: 'm' + Date.now().toString(36), at: Date.now(), role: 'customer', channel, text, files: files.length ? files : undefined });
  state.save(s);
  renderMsgs();
  const askModel = deskMode === 'ai' && !wantsHuman(text) && !files.some((file) => file.kind !== 'order');
  if (askModel && msgsEl) {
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
      body: JSON.stringify({
        message: text,
        channel,
        attachments: files.map((file) => ({ id: file.id, kind: file.kind, name: file.name })),
      }),
    });
    if (res.status === 401) {
      location.replace('/login/?role=customer&next=' + encodeURIComponent(location.pathname));
      return;
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
    if (data.handoff || data.takenOver) setDesk(data.mode || 'waiting');
    if (data.takenOver && !data.answer) {
      state.save(s);
      renderMsgs();
      return;
    }
    const answer = data.answer || data.reply?.text || '';
    if (!answer) {
      renderMsgs();
      return;
    }
    const wantsOrder = channel === 'sales' && deskMode === 'ai' && /下单|购买|订货|要货|买/.test(text);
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

async function send() {
  if (!input || !session) return;
  const text = input.value.trim();
  if (!text) return;
  input.value = '';
  input.style.height = 'auto';
  await postChat(text);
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
    setDesk(String(data.mode || 'ai'));
    const list = portal.thread(s, session.id);
    let changed = false;
    for (const item of data.messages || []) {
      if (item.from !== 'staff' || list.some((row) => row.id === item.id)) continue;
      const files = Array.isArray(item.files)
        ? item.files.map((file: Record<string, unknown>) => ({
            id: String(file.id || ''),
            name: String(file.name || ''),
            kind: String(file.kind || 'file') as PortalFile['kind'],
            detail: String(file.detail || ''),
          }))
        : undefined;
      list.push({
        id: String(item.id),
        at: Number(item.at || Date.now()),
        role: 'staff',
        channel,
        text: String(item.text || ''),
        files,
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

const attachEl = qs<HTMLElement>('[data-attach]');
const plusBtn = qs<HTMLButtonElement>('[data-plus]');
const filePick = qs<HTMLInputElement>('[data-file]');
const orderMask = qs<HTMLElement>('[data-order-pick]');
const orderList = qs<HTMLElement>('[data-order-list]');

function closeAttach() {
  if (attachEl) attachEl.hidden = true;
  plusBtn?.classList.remove('on');
}

plusBtn?.addEventListener('click', () => {
  if (!attachEl) return;
  attachEl.hidden = !attachEl.hidden;
  plusBtn.classList.toggle('on', !attachEl.hidden);
});

attachEl?.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-a]');
  if (!button) return;
  const kind = button.dataset.a;
  closeAttach();
  if (kind === 'human') {
    void postChat('转人工');
    return;
  }
  if (kind === 'order') {
    void openOrderPick();
    return;
  }
  if (!filePick) return;
  filePick.accept = kind === 'image' ? 'image/png,image/jpeg,image/webp,image/gif' : '.pdf,.txt,.md,.csv,.json';
  filePick.dataset.kind = kind;
  filePick.value = '';
  filePick.click();
});

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('读不到这个文件'));
    reader.readAsDataURL(file);
  });
}

filePick?.addEventListener('change', () => {
  const file = filePick.files?.[0];
  if (!file) return;
  const kind = filePick.dataset.kind === 'image' ? 'image' : 'file';
  void sendUpload(file, kind);
});

async function sendUpload(file: File, kind: 'image' | 'file') {
  if (file.size > 1_500_000) {
    toast('单份附件不能超过 1.5 MB', 'warn');
    return;
  }
  try {
    const data = await readFile(file);
    const res = await fetch('/api/v1/portal/files', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: file.name, data }),
    });
    const saved = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(saved.message || `HTTP ${res.status}`);
    await postChat(kind === 'image' ? '（图片）' : '（文件）', [
      { id: String(saved.id || ''), name: String(saved.name || file.name), kind },
    ]);
  } catch (error) {
    toast((error as Error).message, 'bad');
  }
}

async function openOrderPick() {
  if (!orderMask || !orderList) return;
  orderMask.hidden = false;
  orderList.innerHTML = `<div class="empty">正在读取订单…</div>`;
  try {
    const res = await fetch('/api/v1/me/orders', { credentials: 'same-origin' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
    const rows = (data.data || []) as Record<string, unknown>[];
    orderList.innerHTML = rows.length
      ? rows
          .map((row) => {
            const id = String(row.billId || row.id || '');
            const name = String(row.productName || '');
            const qty = Number(row.qty || 0);
            const status = String(row.status || '');
            const label = statusName(status);
            return `<div class="ocard"><div class="ometa"><div class="oname">${esc(name)}</div><div class="oid">${esc(id)}</div><div class="ost">${esc(label)} · ${qty} 套</div></div><button type="button" class="osend" data-bill="${esc(id)}" data-name="${esc(name)}" data-qty="${qty}" data-label="${esc(label)}">发送</button></div>`;
          })
          .join('')
      : `<div class="empty">还没有订单</div>`;
  } catch (error) {
    orderList.innerHTML = `<div class="empty">${esc((error as Error).message)}</div>`;
  }
}

function closeOrderPick() {
  if (orderMask) orderMask.hidden = true;
}

qs('[data-order-close]')?.addEventListener('click', closeOrderPick);
orderMask?.addEventListener('click', (event) => {
  if (event.target === orderMask) closeOrderPick();
});
orderList?.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-bill]');
  if (!button) return;
  const id = button.dataset.bill || '';
  const name = button.dataset.name || '';
  const qty = button.dataset.qty || '';
  const label = button.dataset.label || '';
  closeOrderPick();
  void postChat(`咨询订单「${name}」，订单号 ${id}`, [
    { id, name, kind: 'order', detail: `${qty} 套 · ${label}` },
  ]);
});

const lightbox = qs<HTMLElement>('[data-lightbox]');
qs('[data-lightbox-close]')?.addEventListener('click', () => {
  if (lightbox) lightbox.hidden = true;
});
lightbox?.addEventListener('click', (event) => {
  if (event.target === lightbox) lightbox.hidden = true;
});
msgsEl?.addEventListener('dblclick', (event) => {
  const img = (event.target as HTMLElement).closest<HTMLImageElement>('img.attach-pic');
  if (!img || !lightbox) return;
  const view = lightbox.querySelector('img');
  if (view) {
    view.src = img.src;
    view.alt = img.alt;
  }
  lightbox.hidden = false;
});

renderChannel();
void loadMini();
void pullStaff();
window.setInterval(() => void pullStaff(), 4000);

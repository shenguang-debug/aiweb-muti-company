import { kernelApi } from '../lib/api';
import { auth } from '../lib/store';
import { qs, qsa, esc } from '../lib/ui';
import { AFFAIR_KINDS, AFFAIR_NOTE, affairKind, affairLine, affairStatus } from './affairs-kinds.js';

type Affair = {
  id: string;
  kind: string;
  status: string;
  staffName?: string;
  title?: string;
  agentName?: string;
  nextTitle?: string;
  nextAgentName?: string;
  start?: string;
  end?: string;
  place?: string;
  item?: string;
  amount?: string;
  cover?: string;
  note?: string;
  at?: number;
};

type Agent = { id: string; name: string };

const session = auth.get();
const isAdmin = Boolean(session && session.role === 'employee' && !session.deptId);
if (isAdmin) {
  const form = qs<HTMLFormElement>('[data-affair-form]');
  if (form) form.hidden = true;
  const hint = qs<HTMLElement>('[data-affair-admin-note]');
  if (hint) hint.hidden = false;
  const heading = qs<HTMLElement>('[data-affair-heading]');
  if (heading) heading.textContent = '人事事务（管理员可直接处理）';
}

const note = qs<HTMLElement>('[data-affair-note]');
if (note) note.textContent = AFFAIR_NOTE;

const kindBox = qs<HTMLSelectElement>('[data-affair-kind]');
if (kindBox) {
  const groups = [...new Set(AFFAIR_KINDS.map((item) => item.group))];
  kindBox.innerHTML = groups
    .map((group) => {
      const options = AFFAIR_KINDS.filter((item) => item.group === group)
        .map((item) => `<option value="${esc(item.id)}">${esc(item.label)}</option>`)
        .join('');
      return `<optgroup label="${esc(group)}">${options}</optgroup>`;
    })
    .join('');
  kindBox.value = 'leave';
}

function syncFields() {
  const spec = affairKind(kindBox?.value || 'leave');
  qsa<HTMLElement>('[data-affair-field]').forEach((el) => {
    el.hidden = !spec.fields.includes(el.dataset.affairField || '');
  });
  const start = qs('[data-affair-start]');
  const end = qs('[data-affair-end]');
  const item = qs('[data-affair-item]');
  if (start) start.textContent = spec.start;
  if (end) end.textContent = spec.end;
  if (item) item.textContent = spec.item;
}

kindBox?.addEventListener('change', syncFields);
syncFields();

qsa<HTMLInputElement>('.affair-form input[type="date"], .affair-form input[type="time"], .affair-form input[type="datetime-local"]').forEach((el) => {
  el.addEventListener('click', () => {
    if (typeof el.showPicker !== 'function') return;
    try {
      el.showPicker();
    } catch {
      /* 选择器已经打开时再点一次会抛错 */
    }
  });
});

async function loadAgents() {
  const box = qs<HTMLSelectElement>('[data-affair-agents]');
  if (!box) return;
  try {
    const data = await kernelApi<{ data?: Agent[] }>('/agents');
    const keep = box.value;
    box.innerHTML =
      '<option value="">不换部门</option>' +
      (data.data || []).map((agent) => `<option value="${esc(agent.id)}">${esc(agent.name)}</option>`).join('');
    box.value = keep;
  } catch {
    /* 部门列表失败时仍可提交不换部门的申请 */
  }
}

function paint(items: Affair[]) {
  const list = qs('[data-affair-list]');
  if (!list) return;
  list.innerHTML = items.length
    ? items
        .map((row) => {
          const actions =
            isAdmin && row.status === 'pending'
              ? `<div class="affair-actions">
                  <button class="btn sm primary" type="button" data-affair-decide="${esc(row.id)}" data-decision="approved">通过</button>
                  <button class="btn sm danger" type="button" data-affair-decide="${esc(row.id)}" data-decision="rejected">驳回</button>
                </div>`
              : '';
          return `<article class="affair-row">
            <header><b>${isAdmin && row.staffName ? esc(row.staffName) + ' · ' : ''}${esc(affairKind(row.kind).label)}</b><span class="tag">${esc(affairStatus(row.status))}</span></header>
            <p>${esc(affairLine(row))}</p>
            <span class="small faint">${esc(row.agentName || '')}${row.title ? ' · ' + esc(row.title) : ''}</span>
            ${actions}
          </article>`;
        })
        .join('')
    : '<div class="empty">还没有提交。</div>';
}

async function refresh() {
  const data = await kernelApi<{ items: Affair[] }>('/affairs');
  paint(data.items || []);
}

qs<HTMLFormElement>('[data-affair-form]')?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget as HTMLFormElement;
  const msg = qs('[data-affair-msg]');
  qsa<HTMLElement>('[data-affair-field]').forEach((el) => {
    if (!el.hidden) return;
    el.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('input,textarea,select').forEach((input) => {
      input.value = '';
    });
  });
  const body = Object.fromEntries(new FormData(form).entries());
  try {
    await kernelApi('/affairs', { method: 'POST', body: JSON.stringify(body) });
    if (msg) msg.textContent = '已提交，等管理员处理。';
    form.reset();
    if (kindBox) kindBox.value = 'leave';
    syncFields();
    await refresh();
  } catch (error) {
    if (msg) msg.textContent = error instanceof Error ? error.message : '提交失败';
  }
});

qs('[data-affair-list]')?.addEventListener('click', async (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-affair-decide]');
  if (!button || !isAdmin) return;
  const decision = button.dataset.decision;
  if (decision !== 'approved' && decision !== 'rejected') return;
  if (!window.confirm(decision === 'approved' ? '确认通过这条人事申请？' : '确认驳回这条人事申请？')) return;
  try {
    await kernelApi(`/affairs/${encodeURIComponent(button.dataset.affairDecide || '')}/decide`, { method: 'POST', body: JSON.stringify({ decision }) });
    const msg = qs('[data-affair-msg]');
    if (msg) msg.textContent = '';
    await refresh();
  } catch (error) {
    const msg = qs('[data-affair-msg]');
    if (msg) msg.textContent = error instanceof Error ? error.message : '处理失败';
  }
});

loadAgents();
refresh().catch((error) => {
  const list = qs('[data-affair-list]');
  if (list) list.textContent = error instanceof Error ? error.message : '读取失败';
});

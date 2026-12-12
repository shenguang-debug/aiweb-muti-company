import { state, people, auth } from '../lib/store';
import { DEFAULT_FLOW } from '../data/flow';
import { STATUSES, statusMeta } from '../data/types';
import type { FlowStage, OrderStatus } from '../data/types';
import { qs, qsa, toast, esc } from '../lib/ui';

let s = state.load();
const list = qs<HTMLElement>('[data-stage-list]');
const preview = qs<HTMLElement>('[data-preview]');
const stageCount = qs<HTMLElement>('[data-stage-count]');
const deptList = qs<HTMLElement>('[data-dept-list]');
const deptCount = qs<HTMLElement>('[data-dept-count]');
const form = qs<HTMLFormElement>('[data-dept-form]');

// 流程/部门是公司级配置：员工页只读，真正的修改走建设台。
const canEditFlow = (auth.get() as { role?: string } | null)?.role === 'owner';
if (!canEditFlow) {
  form?.setAttribute('hidden', '');
  qsa('[data-add-stage], [data-reset-flow], [data-reset-demo], [data-flow-admin]').forEach((el) => {
    el.setAttribute('hidden', '');
  });
  qsa('[data-stage-list] input, [data-stage-list] select, [data-stage-list] button, [data-dept-list] button').forEach((el) => {
    (el as HTMLInputElement).disabled = true;
  });
  const foot = qs<HTMLElement>('.stage-foot');
  if (foot) foot.hidden = true;
}

const PALETTE = [
  { color: '#3d6b7a', soft: '#e8f0f2' },
  { color: '#7a5b2e', soft: '#f5efe3' },
  { color: '#6b4f8a', soft: '#f0ebf6' },
  { color: '#8a4f4f', soft: '#f7ecec' },
  { color: '#4f7a4f', soft: '#ecf3ea' },
];

const icon = (name: 'up' | 'down' | 'trash') => {
  const paths = {
    up: '<path d="M10 15V5M5.6 9.4 10 5l4.4 4.4"/>',
    down: '<path d="M10 5v10M5.6 10.6 10 15l4.4-4.4"/>',
    trash: '<path d="M4 6h12M8 4h4M6 6l.8 10h6.4L14 6M8.5 9v4M11.5 9v4"/>',
  };
  return `<svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`;
};

function agentOptions(selected: string) {
  return people
    .agentList(s)
    .map((a) => `<option value="${a.id}" ${a.id === selected ? 'selected' : ''}>${esc(a.name)}</option>`)
    .join('');
}

function statusOptions(selected: OrderStatus) {
  return STATUSES.map((st) => `<option value="${st.id}" ${st.id === selected ? 'selected' : ''}>${st.name}</option>`).join('');
}

function renderPreview() {
  if (!preview) return;
  preview.innerHTML = s.flow
    .map((st, i) => {
      const a = people.agent(s, st.owner);
      return `<span class="pv"><i style="background:${a.color}"></i>${esc(st.name)}<span class="faint" style="margin-left:2px">${statusMeta(st.status).name}${st.approval ? ' · 审批' : ''}</span></span>${i < s.flow.length - 1 ? '<span class="arw">→</span>' : ''}`;
    })
    .join('');
  if (stageCount) stageCount.textContent = String(s.flow.length);
}

function renderStages() {
  if (!list) return;
  const ro = canEditFlow ? '' : ' disabled';
  list.innerHTML = s.flow
    .map(
      (st, i) => `<div class="stage-row" data-stage="${st.id}">
      <span class="idx">${String(i + 1).padStart(2, '0')}</span>
      <input class="input" data-field="name" maxlength="20" value="${esc(st.name)}" aria-label="环节名称"${ro} />
      <select class="select" data-field="owner" aria-label="负责部门"${ro}>${agentOptions(st.owner)}</select>
      <select class="select" data-field="status" aria-label="映射到订单状态"${ro}>${statusOptions(st.status)}</select>
      <label class="approval"><input type="checkbox" data-field="approval" ${st.approval ? 'checked' : ''}${ro} />审批</label>
      <div class="stage-ops">
        <button class="icon-btn" type="button" data-op="up" title="上移" ${!canEditFlow || i === 0 ? 'disabled' : ''}>${icon('up')}</button>
        <button class="icon-btn" type="button" data-op="down" title="下移" ${!canEditFlow || i === s.flow.length - 1 ? 'disabled' : ''}>${icon('down')}</button>
        <button class="icon-btn" type="button" data-op="del" title="删除环节" ${!canEditFlow ? 'disabled' : ''}>${icon('trash')}</button>
      </div>
    </div>`
    )
    .join('');
  renderPreview();
}

function stageOf(el: Element) {
  const row = el.closest<HTMLElement>('[data-stage]');
  return s.flow.find((x) => x.id === row?.dataset.stage);
}

list?.addEventListener('input', (e) => {
  const target = e.target as HTMLInputElement;
  const st = stageOf(target);
  if (!st || target.dataset.field !== 'name') return;
  st.name = target.value.slice(0, 20);
  state.save(s);
  renderPreview();
});
list?.addEventListener('change', (e) => {
  const target = e.target as HTMLInputElement | HTMLSelectElement;
  const st = stageOf(target);
  if (!st) return;
  if (target.dataset.field === 'owner') st.owner = target.value;
  if (target.dataset.field === 'status') st.status = target.value as OrderStatus;
  if (target.dataset.field === 'approval') st.approval = (target as HTMLInputElement).checked;
  state.save(s);
  renderPreview();
});
list?.addEventListener(
  'blur',
  (e) => {
    const target = e.target as HTMLInputElement;
    if (target.dataset?.field !== 'name') return;
    const st = stageOf(target);
    if (st && !st.name.trim()) {
      st.name = '未命名环节';
      target.value = st.name;
      state.save(s);
      renderPreview();
    }
  },
  true
);
list?.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-op]');
  if (!btn) return;
  const st = stageOf(btn);
  if (!st) return;
  const i = s.flow.findIndex((x) => x.id === st.id);
  const op = btn.dataset.op;
  if (op === 'up' && i > 0) {
    [s.flow[i - 1], s.flow[i]] = [s.flow[i], s.flow[i - 1]];
  } else if (op === 'down' && i < s.flow.length - 1) {
    [s.flow[i + 1], s.flow[i]] = [s.flow[i], s.flow[i + 1]];
  } else if (op === 'del') {
    if (s.flow.length <= 2) {
      toast('至少保留 2 个环节。', 'warn');
      return;
    }
    const used = s.orders.filter((o) => o.stageId === st.id).length;
    if (used) {
      toast(`还有 ${used} 单停在这个环节，先推进订单再删。`, 'warn');
      return;
    }
    if (!window.confirm(`删除环节「${st.name}」？`)) return;
    s.flow = s.flow.filter((x) => x.id !== st.id);
  } else {
    return;
  }
  state.save(s);
  renderStages();
  toast('流程已更新');
});

qs('[data-add-stage]')?.addEventListener('click', () => {
  if (s.flow.length >= 10) {
    toast('最多 10 个环节。', 'warn');
    return;
  }
  const last = s.flow[s.flow.length - 1];
  const stage: FlowStage = {
    id: 'st-' + Math.random().toString(36).slice(2, 6),
    name: '新环节',
    desc: '在流程设置里补充这个环节做什么',
    owner: last.owner,
    status: last.status,
    approval: false,
    topic: 'task.request',
  };
  s.flow.push(stage);
  state.save(s);
  renderStages();
  toast('已增加一个环节');
});

/* ---------- 部门 ---------- */
function renderDepts() {
  if (!deptList) return;
  const base = people.agentList(s);
  deptList.innerHTML = base
    .map((a) => {
      const custom = s.custom.find((c) => c.id === a.id);
      return `<div class="dept">
        <span class="av" style="background:${a.soft};color:${a.color}">${esc(a.initial)}</span>
        <span class="dept-txt"><b>${esc(a.name)}</b><i>${esc(a.role)}</i></span>
        <span class="api">/api/v1/agents/${a.id}/chat</span>
        ${
          custom
            ? `<button class="icon-btn" type="button" data-del-dept="${a.id}" title="删除部门">${icon('trash')}</button>`
            : `<span class="tag" style="font-size:10px">内置</span>`
        }
      </div>`;
    })
    .join('');
  if (deptCount) deptCount.textContent = String(base.length);
}

deptList?.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-del-dept]');
  if (!btn) return;
  const id = btn.dataset.delDept!;
  const dept = s.custom.find((c) => c.id === id);
  if (!dept) return;
  if (!window.confirm(`删除部门「${dept.name}」？它负责的流程环节会转给客服。`)) return;
  s.custom = s.custom.filter((c) => c.id !== id);
  s.flow.forEach((st) => {
    if (st.owner === id) st.owner = 'cs';
  });
  state.save(s);
  renderDepts();
  renderStages();
  toast('部门已删除');
});

form?.addEventListener('submit', (e) => {
  e.preventDefault();
  const fd = new FormData(form);
  const name = String(fd.get('name') || '').trim().slice(0, 100);
  const role = String(fd.get('role') || '').trim().slice(0, 40);
  const purpose = String(fd.get('purpose') || '').trim().slice(0, 160);
  if (!name || !role) {
    toast('部门名称和职责要填。', 'warn');
    return;
  }
  if (people.agentList(s).some((a) => a.name === name)) {
    toast('已经有同名部门。', 'warn');
    return;
  }
  const id = 'd' + Math.random().toString(36).slice(2, 7);
  const tone = PALETTE[s.custom.length % PALETTE.length];
  s.custom.push({
    id,
    name,
    role,
    purpose: purpose || role,
    initial: name.slice(0, 1),
    color: tone.color,
    soft: tone.soft,
    createdAt: Date.now(),
    enabled: true,
  });
  state.save(s);
  form.reset();
  renderDepts();
  renderStages();
  toast(`已添加「${name}」，接口 /api/v1/agents/${id}/chat 立即可用`);
  document.getElementById('departments')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
});

/* ---------- 重置 ---------- */
qs('[data-reset-flow]')?.addEventListener('click', () => {
  if (!window.confirm('恢复默认的六段流程？')) return;
  s.flow = DEFAULT_FLOW.map((x) => ({ ...x }));
  state.save(s);
  renderStages();
  toast('已恢复默认流程');
});

qs('[data-reset-demo]')?.addEventListener('click', () => {
  if (!window.confirm('重置本机的全部演示数据？订单、审批、对话都会回到初始状态。')) return;
  state.reset();
  location.reload();
});

renderStages();
renderDepts();

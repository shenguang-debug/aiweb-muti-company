import { state, auth, people } from '../lib/store';
import type { Approval, ApprovalType } from '../data/types';
import { money, timeAgo, dateTime } from '../data/types';
import { APPROVAL_LABEL } from '../data/flow';
import { PERMISSION_LABELS, ALLOW_SCOPE_NOTE } from '../data/rules';
import { kernelApi as api } from '../lib/api';
import { qs, qsa, toast, esc } from '../lib/ui';

const s = state.load();
const session = auth.get();
const types: ApprovalType[] = ['credit', 'po', 'release', 'ship'];

const pendingList = qs<HTMLElement>('[data-pending-list]');
const decidedList = qs<HTMLElement>('[data-decided-list]');
const policyList = qs<HTMLElement>('[data-policy-list]');
const noteEl = qs<HTMLElement>('[data-policy-note]');
const countEl = qs<HTMLElement>('[data-pending-count]');
const badgeEl = qs<HTMLElement>('[data-nav-ap-badge]');

type ApiRoute = { dept: string; name: string; rule: string };
type ApiRiskDim = { id: string; name: string; weight: number; points: number; status: string; evidence: string[]; note?: string };
type ApiRisk = {
  score: number;
  max: number;
  tier: string;
  tierId: string;
  suggestion: string;
  advisory: boolean;
  note: string;
  missing: string[];
  dimensions: ApiRiskDim[];
};
type ApiApproval = Approval & { type: ApprovalType; route?: ApiRoute; risk?: ApiRisk };
type ApiList = { data: ApiApproval[]; recent?: ApiApproval[]; pending?: number; routing?: string };

let pending: ApiApproval[] = [];
let recent: ApiApproval[] = [];
let orders = new Map<string, { customer: string }>();

function requesterName(id: string) {
  return people.agent(s, id)?.name ?? id ?? '—';
}

function approvalCard(a: ApiApproval, decided = false) {
  const order = orders.get(a.orderId);
  const policy = s.policy[a.type];
  const locked = !decided && policy === 'never';
  return `<article class="ap ${decided ? 'is-done' : ''}" data-ap="${a.id}">
    <div class="ap-top">
      <span class="ap-type">${APPROVAL_LABEL[a.type]}</span>
      <div class="ap-title">
        <b>${esc(a.title)}</b>
        <div class="sub"><span class="mono">${a.orderId}</span> · ${esc(order?.customer ?? '订单不存在')} · ${esc(requesterName(a.requester))} 提交 · ${timeAgo(a.at)}</div>
      </div>
      <div class="ap-amt"><b>${a.amount ? money(a.amount) : '—'}</b><span>${a.amount ? '涉及金额' : '无数额'}</span></div>
    </div>
    <div class="ap-need">${esc(a.need)}</div>
    ${a.route ? `<div class="ap-route small">分流受理：<b>${esc(a.route.name)}</b> · <span class="faint">${esc(a.route.rule)}</span></div>` : ''}
    <ul class="ap-basis">${(a.basis || []).map((b) => `<li>${esc(b)}</li>`).join('')}</ul>
    ${
      a.risk
        ? `<div class="ap-risk">
            <div class="ap-risk-head">
              <span class="tag ${a.risk.tierId === 'low' ? 'green' : a.risk.tierId === 'medium' ? 'amber' : 'red'}">风险 ${esc(a.risk.tier)} · ${a.risk.score}/100</span>
              <span class="faint small">AI 辅助评估：只给依据与建议，不审批、不驳回、不动资金</span>
            </div>
            <div class="small">${esc(a.risk.suggestion)}</div>
            <details class="small"><summary>评分依据（六维度 · 100 分制）</summary>
              <ul>${a.risk.dimensions.map((d) => `<li>${esc(d.name)}（权重 ${d.weight}）→ ${d.points} 分 · ${esc(d.status)}${d.evidence?.length ? `：${d.evidence.map(esc).join('；')}` : ''}</li>`).join('')}</ul>
              <p class="faint">${esc(a.risk.note)}</p>
            </details>
          </div>`
        : ''
    }
    ${
      decided
        ? `<div class="ap-decided">
            ${a.status === 'approved' ? '<span class="pill pill-green"><i></i>已通过</span>' : '<span class="pill pill-red"><i></i>已驳回</span>'}
            <span>${a.decidedAt ? dateTime(a.decidedAt) : ''} · 已处理</span>
            ${a.note ? `<span class="faint">备注：${esc(a.note)}</span>` : ''}
          </div>`
        : `<div class="ap-foot">
            <input class="input note" placeholder="审批意见（可选）" data-note="${a.id}" ${locked ? 'disabled' : ''} />
            <span class="tag" title="当前策略">${PERMISSION_LABELS[policy]}</span>
            <button class="btn sm danger" type="button" data-reject="${a.id}">驳回</button>
            <button class="btn sm primary" type="button" data-approve="${a.id}" ${locked ? 'disabled title="「从不允许」已锁定通过"' : ''}>通过</button>
          </div>`
    }
  </article>`;
}

function renderPolicies() {
  if (!policyList) return;
  policyList.innerHTML = types
    .map(
      (t) => `<div class="policy-row">
        <b>${APPROVAL_LABEL[t]}</b>
        <div class="seg mini" role="group" aria-label="${APPROVAL_LABEL[t]}权限">
          ${(['always', 'ask', 'never'] as const)
            .map((m) => `<button type="button" class="${s.policy[t] === m ? 'on' : ''}" data-policy-type="${t}" data-mode="${m}">${PERMISSION_LABELS[m]}</button>`)
            .join('')}
        </div>
      </div>`
    )
    .join('');
  if (noteEl) noteEl.textContent = ALLOW_SCOPE_NOTE;
}

function render() {
  if (countEl) countEl.textContent = String(pending.length);
  if (badgeEl) {
    badgeEl.textContent = String(pending.length);
    badgeEl.hidden = pending.length === 0;
  }
  if (pendingList) {
    pendingList.innerHTML = pending.length
      ? pending.map((a) => approvalCard(a)).join('')
      : `<div class="empty panel"><b>审批已清空</b><span>新的信用复核、采购付款与转段申请会自动出现在这里。</span></div>`;
  }
  if (decidedList) {
    decidedList.innerHTML = recent.length
      ? recent.map((a) => approvalCard(a, true)).join('')
      : `<div class="empty"><span>还没有处理记录</span></div>`;
  }
  renderPolicies();
}

async function load() {
  try {
    const [list, orderList] = await Promise.all([
      api<ApiList>('/approvals'),
      api<{ data: { id: string; customer: string }[] }>('/orders').catch(() => ({ data: [] })),
    ]);
    pending = list.data || [];
    recent = list.recent || [];
    orders = new Map((orderList.data || []).map((o) => [o.id, o]));
    render();
  } catch (e) {
    if (pendingList) pendingList.innerHTML = `<div class="empty panel"><b>读取失败</b><span>${esc((e as Error).message)}</span></div>`;
    if (decidedList) decidedList.innerHTML = '';
  }
}

async function decide(id: string, decision: 'approved' | 'rejected') {
  const a = pending.find((x) => x.id === id);
  if (!a) return;
  const policy = s.policy[a.type];
  if (decision === 'approved' && policy === 'never') {
    toast('「从不允许」已锁定通过，先改策略再批。', 'warn');
    return;
  }
  if (decision === 'approved' && policy === 'ask') {
    if (!window.confirm(`当前「${APPROVAL_LABEL[a.type]}」策略是「每次询问」。确认通过 ${a.id}？`)) return;
  }
  if (decision === 'rejected' && !window.confirm(`确认驳回 ${a.id}？`)) return;
  const note = qs<HTMLInputElement>(`[data-note="${id}"]`)?.value ?? '';
  try {
    await api(`/approvals/${encodeURIComponent(id)}/decide`, {
      method: 'POST',
      body: JSON.stringify({ decision, by: session?.name ?? '员工', note }),
    });
    toast(decision === 'approved' ? `${a.id} 已通过，订单进入下一环节` : `${a.id} 已驳回`, decision === 'approved' ? 'ok' : 'warn');
    await load();
  } catch (e) {
    toast((e as Error).message, 'bad');
  }
}

pendingList?.addEventListener('click', (e) => {
  const target = e.target as HTMLElement;
  const approveBtn = target.closest<HTMLButtonElement>('[data-approve]');
  const rejectBtn = target.closest<HTMLButtonElement>('[data-reject]');
  const id = approveBtn?.dataset.approve ?? rejectBtn?.dataset.reject;
  if (!id) return;
  void decide(id, approveBtn ? 'approved' : 'rejected');
});

policyList?.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-policy-type]');
  if (!btn) return;
  const type = btn.dataset.policyType as ApprovalType;
  const mode = btn.dataset.mode as 'always' | 'ask' | 'never';
  s.policy[type] = mode;
  state.save(s);
  renderPolicies();
  toast(`${APPROVAL_LABEL[type]} 权限改为「${PERMISSION_LABELS[mode]}」`);
});

void load();

const apTabs = qsa<HTMLButtonElement>('[data-ap-tab]');
function showApTab(name: string) {
  apTabs.forEach((tab) => {
    const on = tab.dataset.apTab === name;
    tab.classList.toggle('on', on);
    tab.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  qsa<HTMLElement>('[data-ap-pane]').forEach((pane) => {
    pane.hidden = pane.dataset.apPane !== name;
  });
}
apTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    const name = tab.dataset.apTab || 'approvals';
    showApTab(name);
    const url = new URL(location.href);
    if (name === 'approvals') url.searchParams.delete('tab');
    else url.searchParams.set('tab', name);
    history.replaceState(null, '', url.pathname + url.search);
  });
});
showApTab(new URLSearchParams(location.search).get('tab') === 'affairs' ? 'affairs' : 'approvals');

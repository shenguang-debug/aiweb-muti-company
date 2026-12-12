import { sendToLogin } from '../lib/api';
import { loadPrefs, savePrefs, type DeskHome, type DeskLayout } from '../lib/prefs';
import { state, auth } from '../lib/store';
import { qs, qsa, esc } from '../lib/ui';

type ApiAgent = { id: string; name: string; short: string; role: string };

const session = auth.get();
if (session && session.role === 'employee') {
  qsa('[data-me-name]').forEach((n) => (n.textContent = session.name));
  qsa('[data-me-title]').forEach((n) => (n.textContent = session.title ?? '员工'));
  qsa('[data-me-initial]').forEach((n) => (n.textContent = session.name.slice(0, 1)));
}

const palette: Record<string, { soft: string; color: string }> = {
  cs: { soft: '#f6ecdd', color: '#9a6a2a' },
  finance: { soft: '#e9f1eb', color: '#2a5b46' },
  procurement: { soft: '#eceaf5', color: '#5b4b9a' },
  manufacturing: { soft: '#e7eef8', color: '#335e91' },
  delivery: { soft: '#f8e9e6', color: '#9a4438' },
};

const sideWrap = qs<HTMLElement>('[data-side-agents]');
const activeAgent = document.body.dataset.agent;
const local = state.load();
const deptScope = session?.role === 'employee' ? session.deptId : undefined;

function agentHtml(a: { id: string; name: string; role: string; short?: string }) {
  const c = palette[a.id] ?? { soft: '#eef1ee', color: '#40564a' };
  return `<a class="agent-item${activeAgent === a.id ? ' is-on' : ''}" href="/workspace/agent/?id=${encodeURIComponent(a.id)}" data-side-agent="${esc(a.id)}">
      <span class="av" style="background:${c.soft};color:${c.color}">${esc((a.short || a.name).slice(0, 1))}</span>
      <span class="agent-txt"><b>${esc(a.name)}</b><i>${esc(a.role)}</i></span>
      <span class="agent-dot" title="在线"></span>
    </a>`;
}

function setCount(n: number) {
  const el = qs<HTMLElement>('[data-side-agent-count]');
  if (el) el.textContent = String(n).padStart(2, '0');
}

async function loadSideAgents() {
  if (!sideWrap) return;
  try {
    const res = await fetch('/api/v1/agents', { credentials: 'same-origin' });
    if (res.status === 401) {
      sendToLogin();
      return;
    }
    if (!res.ok) throw new Error(String(res.status));
    const json = (await res.json()) as { data: ApiAgent[] };
    const list = json.data || [];
    // 自定义部门的接口不一定在内置列表里；只补当前员工自己的那个。
    const custom = (Array.isArray(local.custom) ? local.custom : [])
      .filter((c) => c.enabled && (!deptScope || c.id === deptScope) && !list.some((a) => a.id === c.id))
      .map((c) => ({ id: c.id, name: c.name, role: c.role, short: c.initial }));
    const all = [...list, ...custom];
    const current = [...sideWrap.querySelectorAll<HTMLElement>('[data-side-agent]')];
    const same =
      current.length === all.length &&
      all.every((agent, index) => current[index]?.dataset.sideAgent === agent.id);
    if (same) {
      all.forEach((agent, index) => {
        const item = current[index];
        const name = item?.querySelector('b');
        const role = item?.querySelector('i');
        if (name && name.textContent !== agent.name) name.textContent = agent.name;
        if (role && role.textContent !== agent.role) role.textContent = agent.role;
      });
    } else {
      sideWrap.innerHTML =
        (all.length
          ? all.map(agentHtml).join('')
          : '<div class="empty" style="padding:10px 4px"><b>没有可见部门</b><span>此账号没有部门 Agent。</span></div>') +
        '<div data-custom-agents></div>';
    }
    setCount(all.length);
  } catch (err) {
    console.error('[workspace] agents failed', err);
    if (sideWrap.querySelector('[data-side-agent]')) return;
    sideWrap.innerHTML =
      '<div class="empty" style="padding:10px 4px"><b>加载失败</b><span>稍后刷新页面。</span></div><div data-custom-agents></div>';
    setCount(0);
  }
}

async function loadBadges() {
  try {
    const [ordersRes, approvalsRes] = await Promise.all([
      fetch('/api/v1/orders', { credentials: 'same-origin' }),
      fetch('/api/v1/approvals', { credentials: 'same-origin' }),
    ]);
    if (!ordersRes.ok || !approvalsRes.ok) throw new Error('badge http');
    const orders = (await ordersRes.json()) as { data: { status: string }[] };
    const approvals = (await approvalsRes.json()) as { data: { status: string }[]; pending?: number };
    const open = (orders.data || []).filter((o) => o.status !== 'done').length;
    const pending = approvals.pending ?? (approvals.data || []).filter((a) => a.status === 'pending').length;

    const orderBadge = qs<HTMLElement>('[data-nav-order-badge]');
    if (orderBadge) {
      orderBadge.textContent = String(open);
      orderBadge.hidden = open === 0;
    }
    const apBadge = qs<HTMLElement>('[data-nav-ap-badge]');
    if (apBadge) {
      apBadge.textContent = String(pending);
      apBadge.hidden = pending === 0;
    }
  } catch (err) {
    console.error('[workspace] badges failed', err);
  }
}

void loadSideAgents();
void loadBadges();

const settingsBtn = qs<HTMLButtonElement>('[data-settings]');
const settingsPanel = qs<HTMLElement>('[data-settings-panel]');

function setSettingsOpen(open: boolean) {
  if (!settingsPanel || !settingsBtn) return;
  settingsPanel.hidden = !open;
  settingsBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
}

const homeSelect = qs<HTMLSelectElement>('[data-set-home]');
const layoutInputs = qsa<HTMLInputElement>('input[name="set-layout"]');
const rememberInput = qs<HTMLInputElement>('[data-set-remember]');

function paintPrefs() {
  const prefs = loadPrefs();
  if (homeSelect) homeSelect.value = prefs.home;
  layoutInputs.forEach((input) => {
    input.checked = input.value === prefs.layout;
  });
  if (rememberInput) rememberInput.checked = prefs.rememberDevice;
  const sessionNow = auth.get();
  const name = qs('[data-set-name]');
  const dept = qs('[data-set-dept]');
  const account = qs('[data-set-account]');
  if (name) name.textContent = sessionNow?.name || '员工';
  if (dept) dept.textContent = sessionNow?.title || '部门';
  if (account) account.textContent = sessionNow?.id ? `工号 ${sessionNow.id}` : '工号';
}

async function paintAccount() {
  paintPrefs();
  try {
    const res = await fetch('/api/v1/auth/me', { credentials: 'same-origin' });
    if (!res.ok) return;
    const body = (await res.json()) as { user?: { name?: string; deptName?: string; staffId?: string } };
    const user = body.user;
    if (!user) return;
    const name = qs('[data-set-name]');
    const dept = qs('[data-set-dept]');
    const account = qs('[data-set-account]');
    if (name && user.name) name.textContent = user.name;
    if (dept && user.deptName) dept.textContent = user.deptName;
    if (account && user.staffId) account.textContent = `工号 ${user.staffId}`;
  } catch {
    /* 会话里的姓名够用 */
  }
}

async function paintOps() {
  const logs = qs('[data-set-logs]');
  const sent = qs('[data-set-feedback-list]');
  try {
    const response = await fetch('/api/ops/logs', { credentials: 'same-origin' });
    if (!response.ok) {
      if (logs) logs.textContent = '日志还读不到';
      return;
    }
    const body = (await response.json()) as {
      logs?: Array<{ at: string; message: string }>;
      feedback?: Array<{ at: string; title: string }>;
    };
    if (logs) {
      const rows = body.logs ?? [];
      logs.textContent = rows.length ? rows.slice(0, 8).map((row) => `${row.at.slice(5, 16)} ${row.message}`).join('\n') : '还没有日志';
    }
    if (sent) {
      const rows = body.feedback ?? [];
      sent.textContent = rows.length ? rows.slice(0, 4).map((row) => row.title).join(' · ') : '';
    }
  } catch {
    if (logs) logs.textContent = '日志还读不到';
  }
}

settingsBtn?.addEventListener('click', (event) => {
  event.stopPropagation();
  const open = settingsPanel?.hidden !== false;
  if (open) {
    void paintAccount();
    void paintOps();
  }
  setSettingsOpen(open);
});

qs<HTMLFormElement>('[data-set-feedback]')?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget as HTMLFormElement;
  const data = new FormData(form);
  try {
    const response = await fetch('/api/ops/feedback', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ title: String(data.get('title') || ''), detail: String(data.get('detail') || '') }),
    });
    const body = (await response.json().catch(() => null)) as { message?: string } | null;
    if (!response.ok) throw new Error(body?.message || '反馈没有记下');
    form.reset();
    void paintOps();
  } catch (error) {
    const logs = qs('[data-set-logs]');
    if (logs) logs.textContent = (error as Error).message;
  }
});

homeSelect?.addEventListener('change', () => {
  const prefs = loadPrefs();
  const home = homeSelect.value as DeskHome;
  savePrefs({ ...prefs, home });
});

layoutInputs.forEach((input) => {
  input.addEventListener('change', () => {
    if (!input.checked) return;
    const prefs = loadPrefs();
    savePrefs({ ...prefs, layout: input.value as DeskLayout });
  });
});

rememberInput?.addEventListener('change', () => {
  const prefs = loadPrefs();
  const rememberDevice = rememberInput.checked;
  savePrefs({ ...prefs, rememberDevice });
  void fetch('/api/v1/auth/remember', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ remember: rememberDevice }),
  }).catch(() => {});
});

document.addEventListener('click', (event) => {
  if (!settingsPanel || settingsPanel.hidden) return;
  const target = event.target as Node;
  if (settingsPanel.contains(target) || settingsBtn?.contains(target)) return;
  setSettingsOpen(false);
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') setSettingsOpen(false);
});

qsa('[data-logout]').forEach((btn) =>
  btn.addEventListener('click', async () => {
    await fetch('/api/v1/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
    auth.clear();
    location.href = '/login/?role=employee';
  }),
);


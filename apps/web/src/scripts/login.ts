import { qs, qsa, esc } from '../lib/ui';
import { auth } from '../lib/store';
import { loadPrefs } from '../lib/prefs';

const params = new URLSearchParams(location.search);
let role: 'employee' | 'customer' = params.get('role') === 'customer' ? 'customer' : 'employee';
const rawNext = params.get('next') || '';

const tabs = qsa<HTMLAnchorElement>('[data-role]');
const chips = qs<HTMLElement>('[data-demo-chips]');
const account = qs<HTMLInputElement>('[data-account]');
const password = qs<HTMLInputElement>('[data-password]');
const err = qs<HTMLElement>('[data-err]');
const sessionBox = qs<HTMLElement>('[data-session]');
const form = qs<HTMLFormElement>('[data-login-form]');
const submit = qs<HTMLButtonElement>('[data-submit]');

const DEMO = {
  employee: [
    { id: 'admin', name: '管理员', sub: '工作台 / 全部权限', pass: '123456' },
    { id: 'cs01', name: '李倩', sub: '客服 · 员工', pass: '123456' },
    { id: 'tech01', name: '孙工', sub: '技术 · 员工', pass: '123456' },
    { id: 'buy01', name: '赵岩', sub: '采购 · 员工', pass: '123456' },
    { id: 'fin01', name: '王敏', sub: '财务 · 员工', pass: '123456' },
    { id: 'mfg01', name: '陈立', sub: '制造 · 员工', pass: '123456' },
    { id: 'dlv01', name: '周航', sub: '交付 · 员工', pass: '123456' },
    { id: 'cc01', name: '吴敏', sub: '仓储 · 员工', pass: '123456' },
    { id: 'IT01', name: '王磊', sub: 'IT · 员工', pass: '123456' },
    { id: 'rs01', name: '杨亮', sub: '人事 · 员工', pass: '123456' },
  ],
  customer: [
    { id: 'cust01', name: '东岭工程机械', sub: '陈经理', pass: '123456' },
    { id: 'cust02', name: '鲁南农机合作社', sub: '李社长', pass: '123456' },
    { id: 'cust03', name: '江城物流', sub: '王经理', pass: '123456' },
  ],
};

function homeFor(r: string) {
  if (r === 'customer') return '/customer/';
  if (r === 'owner' || r === 'admin') return '/workspace/admin/';
  return '/workspace/';
}

function safeNext(r: string) {
  const known = r === 'owner' || r === 'admin' || r === 'customer' || r === 'employee';
  const role = known ? r : 'employee';
  if (!rawNext || !rawNext.startsWith('/') || rawNext.startsWith('//')) return homeFor(role);
  if ((role === 'owner' || role === 'admin') && /^\/studio(\/|$)/.test(rawNext)) return homeFor(role);
  if (role !== 'customer' && /^\/(track|service)/.test(rawNext)) return homeFor(role);
  if (role === 'customer' && /^\/workspace/.test(rawNext)) return '/customer/';
  return rawNext;
}

function renderChips() {
  if (!chips) return;
  const list = role === 'employee' ? DEMO.employee : DEMO.customer;
  chips.innerHTML = list
    .map((a) => {
      const initial = String(a.name || '').trim().slice(0, 1);
      return (
        `<button type="button" class="demo-account" data-demo-id="${esc(a.id)}" data-demo-pass="${esc(a.pass)}" aria-label="用 ${esc(a.name)} 账号登录">` +
        `<span class="demo-account-av" aria-hidden="true">${esc(initial)}</span>` +
        `<span class="demo-account-txt"><b>${esc(a.name)}</b><i>${esc(a.sub)}</i></span>` +
        `<span class="demo-account-go" aria-hidden="true">点击登录</span>` +
        `</button>`
      );
    })
    .join('');
}

async function renderSession() {
  try {
    const res = await fetch('/api/v1/auth/me', { credentials: 'same-origin' });
    if (!res.ok || !sessionBox) return;
    const d = await res.json();
    const u = d.user || d;
    if (!u || !u.role) return;
    sessionBox.hidden = false;
    const label = u.role === 'customer' ? u.customerName || u.name : u.name;
    sessionBox.innerHTML = `当前已登录：<b>${esc(label || '')}</b> · <a href="${homeFor(u.role)}" style="text-decoration:underline">继续进入</a> · <a href="#" data-quick-logout style="text-decoration:underline">退出</a>`;
    sessionBox.querySelector('[data-quick-logout]')?.addEventListener('click', async (e) => {
      e.preventDefault();
      await fetch('/api/v1/auth/logout', { method: 'POST', credentials: 'same-origin' });
      auth.clear();
      sessionBox.hidden = true;
    });
  } catch (_) {}
}

function setRole(r: 'employee' | 'customer', push = false) {
  role = r;
  tabs.forEach((t) => t.classList.toggle('on', t.dataset.role === r));
  if (account) account.placeholder = r === 'employee' ? 'admin / cs01' : 'cust01';
  if (submit) submit.textContent = r === 'employee' ? '登录到工作台' : '登录到客户中心';
  if (err) err.hidden = true;
  renderChips();
  const url = new URL(location.href);
  url.searchParams.set('role', r);
  history.replaceState(null, '', url.toString());
  if (push) account?.focus();
}

tabs.forEach((t) =>
  t.addEventListener('click', (e) => {
    e.preventDefault();
    setRole(t.dataset.role as 'employee' | 'customer', true);
  })
);

chips?.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-demo-id]');
  if (!b) return;
  if (account) account.value = b.dataset.demoId ?? '';
  if (password) password.value = b.dataset.demoPass || '123456';
  if (err) err.hidden = true;
  // 点账号预设直接登录，不用再点一次「登录」
  if (form) form.requestSubmit();
  else submit?.click();
});

form?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = account?.value.trim() ?? '';
  const pass = password?.value ?? '';
  if (submit) submit.disabled = true;
  try {
    const res = await fetch('/api/v1/auth/login', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ account: id, password: pass, remember: loadPrefs().rememberDevice }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok || !d.ok) {
      if (err) {
        err.hidden = false;
        err.textContent = d.message || '账号或密码不对。员工账号 admin / cs01，客户 cust01，密码 123456。';
      }
      return;
    }
    const u = d.user || d;
    const actual = u.role || role;
    const isCustomer = actual === 'customer';
    auth.set({
      role: isCustomer ? 'customer' : 'employee',
      id: (isCustomer ? u.customerId : u.staffId) || u.account || id,
      deptId: isCustomer ? undefined : (u.deptId || undefined),
      name: (isCustomer ? (u.customerName || u.name) : (u.name || id)),
      company: isCustomer ? (u.customerName || undefined) : undefined,
      title: isCustomer ? undefined : (u.deptName || undefined),
      contact: isCustomer ? (u.name || undefined) : undefined,
      at: Date.now(),
    });
    location.replace(safeNext(actual));
  } catch (_) {
    if (err) {
      err.hidden = false;
      err.textContent = '无法连接后端，请确认内核已启动。';
    }
  } finally {
    if (submit) submit.disabled = false;
  }
});

setRole(role);
renderSession();
if (!account?.value) account?.focus();

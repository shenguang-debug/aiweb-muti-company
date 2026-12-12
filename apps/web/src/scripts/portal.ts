import { auth } from '../lib/store';

const session = auth.get();

document.querySelectorAll<HTMLElement>('[data-auth-out]').forEach((el) => {
  el.hidden = Boolean(session);
});
document.querySelectorAll<HTMLElement>('[data-auth-in]').forEach((el) => {
  el.hidden = !session;
});

if (session) {
  document.querySelectorAll<HTMLAnchorElement>('[data-auth-name]').forEach((el) => {
    el.textContent = session.role === 'customer' ? session.company ?? session.name : `${session.name} · 工作台`;
    el.href = session.role === 'customer' ? '/track/' : '/workspace/';
  });

  // 已经登录的人不该再被送到登录页：把带 next 的入口直接换成目标地址
  document.querySelectorAll<HTMLAnchorElement>(`a[href*="role=${session.role}"]`).forEach((a) => {
    const url = new URL(a.href);
    const next = url.searchParams.get('next');
    const fallback = session.role === 'customer' ? '/service/' : '/workspace/';
    a.href = next && next.startsWith('/') ? next : fallback;
  });

  if (session.role === 'customer') {
    document.querySelectorAll<HTMLAnchorElement>('.p-ctas a').forEach((a, i) => {
      a.textContent = i === 0 ? '继续咨询选型' : '查看订单进度';
    });
  }

  if (session.role === 'employee') {
    document.querySelectorAll<HTMLAnchorElement>('.p-ctas a').forEach((a, i) => {
      a.href = i === 0 ? '/workspace/agent/?id=cs' : '/workspace/orders/';
      a.textContent = i === 0 ? '进入部门对话' : '查看订单看板';
    });
    document.querySelectorAll<HTMLAnchorElement>('.p-links a[href="/track/"]').forEach((a) => {
      a.href = '/workspace/orders/';
      a.textContent = '订单看板';
    });
    document.querySelectorAll<HTMLAnchorElement>('.p-links a[href="/service/"]').forEach((a) => {
      a.href = '/workspace/agent/?id=cs';
      a.textContent = '部门对话';
    });
  }
}

document.querySelectorAll('[data-logout]').forEach((btn) =>
  btn.addEventListener('click', async () => {
    await fetch('/api/v1/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
    auth.clear();
    location.href = '/login/?role=customer';
  })
);

// 锚点滚动给固定头部留位置
document.querySelectorAll<HTMLAnchorElement>('a[href^="/#"]').forEach((a) => {
  a.addEventListener('click', (e) => {
    if (location.pathname !== '/') return;
    const id = a.getAttribute('href')!.slice(2);
    const target = document.getElementById(id);
    if (!target) return;
    e.preventDefault();
    const top = target.getBoundingClientRect().top + window.scrollY - 72;
    window.scrollTo({ top, behavior: 'smooth' });
    history.replaceState(null, '', `#${id}`);
  });
});

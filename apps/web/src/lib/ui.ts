import type { AppState, OrderStatus } from '../data/types';
import { statusMeta } from '../data/types';
import { people } from './store';

export const qs = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) =>
  root.querySelector(sel) as T | null;

export const qsa = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) =>
  Array.from(root.querySelectorAll(sel)) as T[];

export const esc = (s: unknown) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export function toast(message: string, kind: 'ok' | 'warn' | 'bad' = 'ok') {
  let el = qs('[data-toast]');
  if (!el) {
    el = document.createElement('div');
    el.className = 'toast';
    el.setAttribute('data-toast', '');
    document.body.appendChild(el);
  }
  el.textContent = message;
  el.dataset.kind = kind;
  el.classList.add('is-on');
  window.clearTimeout((el as HTMLElement & { _t?: number })._t);
  (el as HTMLElement & { _t?: number })._t = window.setTimeout(() => el!.classList.remove('is-on'), 2600);
}

export const statusPill = (status: OrderStatus, extra = '') =>
  `<span class="pill pill-${statusMeta(status).tone} ${extra}"><i></i>${statusMeta(status).name}</span>`;

export const agentChip = (s: AppState, id: string) => {
  const a = people.agent(s, id);
  return `<span class="who"><i class="av" style="background:${a.soft};color:${a.color}">${esc(a.initial)}</i>${esc(a.short)}</span>`;
};

export const copyText = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text);
    toast('已复制');
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    toast('已复制');
  }
};

export const debounce = <T extends (...args: never[]) => void>(fn: T, ms = 220) => {
  let t = 0;
  return (...args: Parameters<T>) => {
    window.clearTimeout(t);
    t = window.setTimeout(() => fn(...args), ms);
  };
};

export const rel = (ts: number) => {
  const diff = Date.now() - ts;
  if (diff < 60_000) return '刚刚';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`;
  return `${Math.floor(diff / 86_400_000)} 天前`;
};

export const initialOf = (name: string) => name.trim().slice(0, 1) || '新';

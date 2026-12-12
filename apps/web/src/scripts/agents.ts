import { state, auth } from '../lib/store';
import { qs, esc } from '../lib/ui';

type AgentBrief = { id: string; name: string; short: string; role: string; sla: string };
type AgentDetail = AgentBrief & {
  purpose: string;
  skills?: { name: string }[];
  datasets?: { name: string }[];
};

const palette: Record<string, { soft: string; color: string }> = {
  cs: { soft: '#f6ecdd', color: '#9a6a2a' },
  finance: { soft: '#e9f1eb', color: '#2a5b46' },
  procurement: { soft: '#eceaf5', color: '#5b4b9a' },
  manufacturing: { soft: '#e7eef8', color: '#335e91' },
  delivery: { soft: '#f8e9e6', color: '#9a4438' },
};

const colors = (id: string) => palette[id] ?? { soft: '#eef1ee', color: '#40564a' };
const cards = qs<HTMLElement>('[data-cards]');
const apiIndex = qs<HTMLElement>('[data-api-index]');

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`${url} ${res.status}`);
  return (await res.json()) as T;
}

function card(a: AgentDetail) {
  const c = colors(a.id);
  return `<article class="agent-card">
    <div class="ac-top">
      <span class="av" style="background:${c.soft};color:${c.color}">${esc((a.short || a.name).slice(0, 1))}</span>
      <div><h3>${esc(a.name)}</h3><div class="ac-role">${esc(a.role)} · ${esc(a.sla)}</div></div>
    </div>
    <p>${esc(a.purpose)}</p>
    <div class="ac-api">POST /api/v1/agents/${esc(a.id)}/chat</div>
    <div class="ac-foot">
      <span class="tag">${a.skills?.length ?? 0} 个技能</span>
      <span class="tag">${a.datasets?.length ?? 0} 个数据源</span>
      <a class="btn sm" href="/workspace/agent/?id=${encodeURIComponent(a.id)}">打开工作台</a>
    </div>
  </article>`;
}

function apiRow(a: AgentDetail) {
  const c = colors(a.id);
  return `<div class="api-row">
    <span class="who"><i class="av" style="background:${c.soft};color:${c.color}">${esc((a.short || a.name).slice(0, 1))}</i>${esc(a.name)}</span>
    <code>POST /api/v1/agents/${esc(a.id)}/chat · GET /api/v1/agents/${esc(a.id)}/orders · POST /api/v1/agents/${esc(a.id)}/handoff</code>
    <span class="acts"><a class="btn sm ghost" href="/workspace/agent/?id=${encodeURIComponent(a.id)}#api">文档与试用</a></span>
  </div>`;
}

async function paint() {
  if (!cards || !apiIndex) return;
  const list = (await getJson<{ data: AgentBrief[] }>('/api/v1/agents')).data || [];
  if (!list.length) {
    cards.innerHTML = '<div class="empty"><b>没有可见部门</b><span>当前账号没有可访问的部门 Agent。</span></div>';
    apiIndex.innerHTML = '<div class="empty"><b>没有可见接口</b><span>当前账号没有可访问的部门 Agent。</span></div>';
    return;
  }
  // 列表接口只有摘要；逐个取详情拿技能/数据源数量。员工只有一个部门，最多 5 个请求。
  const details = await Promise.all(
    list.map(async (a) => {
      try {
        return await getJson<AgentDetail>(`/api/v1/agents/${encodeURIComponent(a.id)}`);
      } catch {
        return { ...a, purpose: a.role, skills: [], datasets: [] };
      }
    }),
  );
  cards.innerHTML = details.map(card).join('');
  apiIndex.innerHTML = details.map(apiRow).join('');
}

async function custom() {
  const section = qs<HTMLElement>('[data-custom-section]');
  const wrap = qs<HTMLElement>('[data-custom-cards]');
  const session = auth.get();
  const deptScope = session?.role === 'employee' ? session.deptId : undefined;
  const s = state.load();
  const list = s.custom.filter((c) => c.enabled && (!deptScope || c.id === deptScope));
  if (!section || !wrap || !list.length) return;
  section.hidden = false;
  wrap.innerHTML = list
    .map(
      (c) => `<article class="agent-card">
      <div class="ac-top">
        <span class="av" style="background:${c.soft};color:${c.color}">${esc(c.initial)}</span>
        <div><h3>${esc(c.name)}</h3><div class="ac-role">${esc(c.role)} · 自定义部门</div></div>
      </div>
      <p>${esc(c.purpose)}</p>
      <div class="ac-api">POST /api/v1/agents/${esc(c.id)}/chat</div>
      <div class="ac-foot">
        <span class="tag">自定义</span>
        <a class="btn sm" href="/workspace/agent/?id=${encodeURIComponent(c.id)}">打开工作台</a>
      </div>
    </article>`,
    )
    .join('');
}

paint().catch((err) => {
  console.error('[agents] load failed', err);
  if (cards) cards.innerHTML = '<div class="empty"><b>加载失败</b><span>请刷新页面，或确认后端网关是否在线。</span></div>';
  if (apiIndex) apiIndex.innerHTML = '<div class="empty"><b>加载失败</b><span>没有读到当前账号可访问的接口。</span></div>';
});
void custom();

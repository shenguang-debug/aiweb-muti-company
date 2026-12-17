import { kernelApi } from "../lib/api";
import { esc } from "../lib/ui";

type CockpitValue = { value: number | null; dataKind?: string; note?: string; source?: string };
type CockpitDept = {
  id: string;
  name: string;
  stages: string[];
  orders: number;
  orderAmount: number;
  pendingApprovals: number;
  decidedApprovals: number;
  highRiskApprovals: Array<{ id: string; title: string; score: number; tier: string; route: string }>;
  messages: number;
  events: number;
  dataKind: string;
};
type CockpitPending = {
  id: string;
  orderId: string;
  title: string;
  amount: number | null;
  route: string;
  routeDept: string;
  score: number;
  tier: string;
  tierId: string;
  missing: string[];
};
type Cockpit = {
  readonly: boolean;
  generatedAt: number;
  kpis: Record<string, CockpitValue>;
  orders: { total: number; amount: number; byStatus: Array<{ status: string; label: string; count: number; amount: number }> };
  departments: CockpitDept[];
  approvals: {
    pending: number;
    approved: number;
    rejected: number;
    byRoute: Array<{ dept: string; name: string; pending: number }>;
    pendingList: CockpitPending[];
  };
  finance: Record<string, CockpitValue>;
  supply: Record<string, CockpitValue>;
  production: Record<string, CockpitValue>;
  delivery: Record<string, CockpitValue>;
  risk: { tiers: Record<string, number>; highRiskPending: number; method: string; advisory: boolean };
  agents: { total: number; enabled: number; runs: number; knowledge: number; handoffs: number; messages: number };
  ai: {
    advisory: boolean;
    dataKind: string;
    source: string;
    summary: string;
    basis: string[];
    risks: string[];
    suggestions: string[];
    missing: string[];
    note: string;
  };
  missing: string[];
};

function money(n: number): string {
  return "¥" + Math.round(n).toLocaleString("zh-CN");
}

function kpi(label: string, item: CockpitValue | undefined, format?: (v: number) => string): string {
  const value = item?.value;
  const shown = value === null || value === undefined ? "暂无数据" : format ? format(value) : String(value);
  const kind = item?.dataKind || "统计";
  return `<div class="stat"><b>${esc(shown)}</b><span>${esc(label)}</span><span class="tag">${esc(kind)}</span></div>`;
}

function valueRows(title: string, group: Record<string, CockpitValue> | undefined, labels: Record<string, string>): string {
  const rows = Object.entries(labels)
    .map(([key, label]) => {
      const item = group?.[key];
      const none = item?.value === null || item?.value === undefined;
      const val = none ? "暂无数据" : typeof item?.value === "number" ? String(item.value) : String(item?.value ?? "暂无数据");
      return `<div class="step-line"><span>${esc(label)}</span><span class="grow"></span><b>${esc(val)}</b><span class="tag ${none ? "amber" : "green"}">${esc(item?.dataKind || (none ? "暂无数据" : "统计"))}</span></div>`;
    })
    .join("");
  return `<div class="block"><header><h3>${esc(title)}</h3><span class="hint">缺失数据统一显示「暂无数据」，不推算、不补零</span></header><div class="run-card">${rows}</div></div>`;
}

function tierClass(tierId: string): string {
  if (tierId === "critical" || tierId === "high") return "red";
  if (tierId === "medium") return "amber";
  return "green";
}

function renderCockpit(c: Cockpit): string {
  const tiers = c.risk.tiers || {};
  const pendingRows = c.approvals.pendingList.length
    ? c.approvals.pendingList
        .map(
          (p) => `<div class="step-line">
            <span class="tag ${tierClass(p.tierId)}">${esc(p.tier)} · ${esc(p.score)} 分</span>
            <b>${esc(p.id)}</b><span>${esc(p.title)}</span>
            <span class="tag">分流：${esc(p.route)}</span>
            <span class="grow"></span>
            <span class="muted">${esc(p.orderId)}${p.amount ? " · " + esc(money(p.amount)) : " · 非资金类"}</span>
          </div>`
        )
        .join("")
    : `<div class="empty">当前没有待审批事项。</div>`;
  const deptRows = c.departments
    .map(
      (d) => `<tr>
        <td><b>${esc(d.name)}</b></td>
        <td>${esc(d.stages.join(" / ") || "—")}</td>
        <td>${d.orders}</td>
        <td>${d.orderAmount ? esc(money(d.orderAmount)) : "—"}</td>
        <td>${d.pendingApprovals}</td>
        <td>${d.highRiskApprovals.length ? `<span class="tag red">${d.highRiskApprovals.length}</span>` : "0"}</td>
        <td>${d.messages}</td>
        <td>${d.events}</td>
      </tr>`
    )
    .join("");
  const statusChips = c.orders.byStatus
    .map((s) => `<span class="tag">${esc(s.label)} ${s.count} 张 · ${esc(money(s.amount))}</span>`)
    .join(" ");
  const routeChips = c.approvals.byRoute.map((r) => `<span class="tag">${esc(r.name)} 待办 ${r.pending}</span>`).join(" ");
  const basis = c.ai.basis.map((b) => `<li>${esc(b)}</li>`).join("");
  const risks = c.ai.risks.map((r) => `<li>${esc(r)}</li>`).join("");
  const suggestions = c.ai.suggestions.map((s) => `<li>${esc(s)}</li>`).join("");
  const missing = c.missing.map((m) => `<li>${esc(m)}</li>`).join("");

  return `
    <div class="panel-head">
      <div>
        <h1>经营驾驶舱</h1>
        <div class="sub">只读汇总：经营指标、部门运行、订单与审批、风险与 Agent 运行。不提供任何业务修改入口。</div>
      </div>
      <div class="actions">
        <span class="tag green">只读</span>
        <span class="tag">生成于 ${esc(new Date(c.generatedAt).toLocaleString("zh-CN"))}</span>
        <button class="ghost" type="button" data-cockpit-refresh>刷新</button>
      </div>
    </div>

    <div class="stats">
      ${kpi("订单总数 · 真实数据", c.kpis.orders)}
      ${kpi("订单总额 · 统计口径", c.kpis.orderAmount, money)}
      ${kpi("未完结订单", c.kpis.openOrders)}
      ${kpi("待审批事项", c.kpis.pendingApprovals)}
      ${kpi("高风险及以上待审批", c.kpis.highRiskPending)}
      ${kpi("交接记录", c.kpis.handoffs)}
      ${kpi("Agent 运行记录", c.kpis.agentRuns)}
      ${kpi("对话消息", c.kpis.messages)}
    </div>

    <div class="block" data-cockpit-ai>
      <header><h3>AI 经营分析（辅助）</h3><span class="hint">${esc(c.ai.dataKind)} · 来源 ${esc(c.ai.source)} · ${c.ai.advisory ? "只读、只汇总，不审批、不改单、不动资金" : ""}</span></header>
      <div class="run-card">
        <p>${esc(c.ai.summary)}</p>
        <div class="grid2">
          <div><b>数据依据</b><ul>${basis}</ul></div>
          <div><b>风险提示</b><ul>${risks}</ul><b>建议</b><ul>${suggestions}</ul></div>
        </div>
        <p class="small faint">${esc(c.ai.note)}</p>
      </div>
    </div>

    <div class="block">
      <header><h3>部门运行</h3><span class="hint">按流程当前环节归属统计；审批按分流方向统计；数据口径：统计</span></header>
      <div class="run-card" style="overflow-x:auto">
        <table class="table">
          <thead><tr><th>部门</th><th>当前负责环节</th><th>订单</th><th>订单金额</th><th>待审批</th><th>高风险</th><th>消息</th><th>交接事件</th></tr></thead>
          <tbody>${deptRows}</tbody>
        </table>
      </div>
    </div>

    <div class="block">
      <header><h3>订单与审批</h3><span class="hint">订单 ${c.orders.total} 张 · 合计 ${esc(money(c.orders.amount))}（统计口径，不等于会计口径）</span></header>
      <div class="run-card">
        <div>${statusChips}</div>
        <div style="margin-top:8px">${routeChips} <span class="tag">已通过 ${c.approvals.approved}</span> <span class="tag">已驳回 ${c.approvals.rejected}</span></div>
      </div>
    </div>

    <div class="block">
      <header><h3>风险与待审批</h3><span class="hint">100 分制六维度初筛：低 ${tiers.low || 0} · 中 ${tiers.medium || 0} · 高 ${tiers.high || 0} · 重大 ${tiers.critical || 0}；仅作人工审批辅助</span></header>
      <div class="run-card">${pendingRows}</div>
      <p class="small faint">${esc(c.risk.method)}</p>
    </div>

    ${valueRows("财务管理", c.finance, { orderAmount: "订单金额（统计口径）", receivables: "应收 / 回款", ledger: "财务总账" })}
    ${valueRows("采购与仓储", c.supply, { warehouseOrders: "货物登记环节订单", inventory: "库存台账", purchaseLedger: "采购到货台账" })}
    ${valueRows("制造与质量", c.production, { orders: "在制生产环节订单", workOrders: "生产工单明细", defectRate: "质量不良率" })}
    ${valueRows("交付与售后", c.delivery, { orders: "交付环节订单", done: "已完成交付", aftersales: "售后中", afterSalesCost: "售后成本" })}

    <div class="block">
      <header><h3>数据缺口</h3><span class="hint">没有数据的指标只显示「暂无数据」</span></header>
      <div class="run-card"><ul>${missing}</ul></div>
    </div>
  `;
}

async function loadAndRender(host: HTMLElement) {
  host.innerHTML = `<div class="empty">正在读取经营驾驶舱…</div>`;
  try {
    const data = await kernelApi<Cockpit>("/cockpit");
    host.innerHTML = renderCockpit(data);
    host.querySelector("[data-cockpit-refresh]")?.addEventListener("click", () => void loadAndRender(host));
  } catch (error) {
    host.innerHTML = `<div class="empty">驾驶舱只对管理员开放：${esc((error as Error).message)}</div>`;
  }
}

export function mountCockpit() {
  const mount = () => {
    const host = document.querySelector<HTMLElement>("[data-cockpit-host]");
    if (host && host.dataset.ready !== "1") {
      host.dataset.ready = "1";
      void loadAndRender(host);
    }
  };
  document.addEventListener("studio:cockpit", mount);
  mount();
}

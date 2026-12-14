import { auth } from "../lib/store";
import { esc, qs } from "../lib/ui";

type Kind = "finance" | "procurement" | "manufacturing" | "delivery";
type Metric = { label: string; value: string };
type Row = { title: string; sub: string };
type Desk = {
  name: string;
  metrics: Metric[];
  listTitle: string;
  rows: Row[];
  note: string;
  href: string;
};

const ORDER: Kind[] = ["finance", "procurement", "manufacturing", "delivery"];
const TAB_SHORT: Record<Kind, string> = {
  finance: "财",
  procurement: "采",
  manufacturing: "造",
  delivery: "交",
};

const DESKS: Record<Kind, Desk> = {
  finance: {
    name: "财务台",
    metrics: [
      { label: "待核价", value: "2" },
      { label: "待放行", value: "1" },
      { label: "本月结算", value: "¥0" },
      { label: "例外单", value: "1" },
    ],
    listTitle: "例外队列",
    rows: [
      { title: "P20261126003 · 北方重工", sub: "EGP-BOX 箱式 · 超额度或低毛利，待人工复核" },
    ],
    note: "金额、毛利、税率、账期均待财务确认，不作为报价依据。核价通过后交采购齐套。",
    href: "/workspace/finance/",
  },
  procurement: {
    name: "采购台",
    metrics: [
      { label: "待齐套", value: "2" },
      { label: "缺项物料", value: "3" },
      { label: "建议到货", value: "6" },
      { label: "已齐套", value: "0" },
    ],
    listTitle: "缺料处置",
    rows: [
      { title: "P20261125002 · 尿素喷嘴", sub: "江城物流 · 缺口 40 件，替代料待比价" },
      { title: "P20261124001 · 衬垫", sub: "华北矿运集团 · 缺口 40 件，加急交期待物流确认" },
    ],
    note: "物料名、数量、缺口、建议到货均待人填写；比价、差价与账期待财务确认。",
    href: "/workspace/procurement/",
  },
  manufacturing: {
    name: "制造台",
    metrics: [
      { label: "待排产", value: "1" },
      { label: "生产中", value: "1" },
      { label: "卡点", value: "3" },
      { label: "可交付", value: "1" },
    ],
    listTitle: "工序草稿",
    rows: [
      { title: "P20261125002 · 试制", sub: "江城物流 · 卡点 首件确认，负责人待制造确认" },
      { title: "P20261124001 · 量产", sub: "华北矿运集团 · 卡点 首件下线，产能待确认" },
    ],
    note: "工序草稿、卡点、负责人均由制造人工填写；工序时间、良率、产能待制造确认。",
    href: "/workspace/manufacturing/",
  },
  delivery: {
    name: "交付台",
    metrics: [
      { label: "待发运", value: "1" },
      { label: "在途", value: "1" },
      { label: "已签收", value: "0" },
      { label: "报修", value: "2" },
    ],
    listTitle: "报修初判",
    rows: [
      { title: "P20261124001 · EGP-BOX 箱式", sub: "华北矿运集团 · 连接端口松动，保修期待确认" },
      { title: "P20261125002 · EGP-U", sub: "江城物流 · 尿素喷嘴堵塞，处置方案待制造确认" },
    ],
    note: "承运、ETA、签收、报修初判均由交付人工填写；ETA、运费、保修期待物流确认。",
    href: "/workspace/delivery/",
  },
};

function isKind(v: string): v is Kind {
  return (ORDER as string[]).includes(v);
}

const card = qs<HTMLElement>("[data-dept-desk]");
const session = auth.get();
const deptId = session?.deptId || "";
const isAdmin = !deptId || deptId === "admin";
const queryId = new URLSearchParams(location.search).get("id") || "";

let current: Kind | null = null;
if (isKind(deptId)) {
  current = deptId;
} else if (isAdmin) {
  current = isKind(queryId) ? queryId : "finance";
}

if (!current) {
  card?.remove();
} else if (card) {
  render(current, isAdmin);
}

function render(kind: Kind, admin: boolean) {
  if (!card) return;
  const desk = DESKS[kind];
  const tabs = admin
    ? `<div class="dept-tabs" role="tablist" aria-label="切换本门台">${ORDER.map(
        (k) =>
          `<button type="button" role="tab" aria-selected="${k === kind}" class="${k === kind ? "on" : ""}" data-desk-pick="${k}" title="${esc(DESKS[k].name)}">${TAB_SHORT[k]}</button>`,
      ).join("")}</div>`
    : "";
  card.innerHTML = `
    <div class="sc-head"><span>${esc(desk.name)}</span>${tabs}</div>
    <div class="sc-body dept-desk-scroll">
      <div class="dept-metrics">${desk.metrics
        .map((m) => `<div class="dept-metric"><span>${esc(m.label)}</span><b>${esc(m.value)}</b></div>`)
        .join("")}</div>
      <div class="dept-list-head">${esc(desk.listTitle)}</div>
      <ul class="dept-list">${desk.rows
        .map((r) => `<li><b>${esc(r.title)}</b><i>${esc(r.sub)}</i></li>`)
        .join("")}</ul>
      <p class="dept-note">${esc(desk.note)}</p>
    </div>
    <a class="dept-full" href="${esc(desk.href)}">打开完整台 <span aria-hidden="true">→</span></a>`;
  card.querySelectorAll<HTMLButtonElement>("[data-desk-pick]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = btn.dataset.deskPick || "";
      if (isKind(next)) render(next, admin);
    });
  });
}

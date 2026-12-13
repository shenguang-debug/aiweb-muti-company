import { kernelApi } from "../lib/api";
import { esc, qs, toast } from "../lib/ui";
import { affairKind, affairLine, affairStatus } from "./affairs-kinds.js";

const id = new URLSearchParams(location.search).get("id") || "";
const DUTY = new Set(["quality", "warehouse", "hr", "rd"]);
const link = document.querySelector<HTMLElement>('[data-desk="duty"]');
if (!DUTY.has(id)) {
  link?.remove();
} else {
  link?.removeAttribute("hidden");
  document.addEventListener("desk-duty", () => void render());
  if (new URLSearchParams(location.search).get("pane") === "duty") void render();
}

type OrderRow = { id: string; customer: string; product_name?: string };
type Affair = {
  id: string;
  kind: string;
  status: string;
  staffName?: string;
  item?: string;
  note?: string;
  amount?: string;
  nextTitle?: string;
  nextAgentName?: string;
  start?: string;
  end?: string;
  place?: string;
};

async function render() {
  const host = qs<HTMLElement>("[data-duty-host]");
  if (!host || host.dataset.ready === "1") return;
  host.dataset.ready = "1";
  if (id === "hr") {
    host.innerHTML = await hrHtml();
    return;
  }
  const orders = await loadOrders();
  host.innerHTML = id === "warehouse" ? warehouseHtml(orders) : id === "rd" ? rdHtml(orders) : qualityHtml(orders);
  if (id === "warehouse") {
    const list = qs<HTMLElement>("[data-duty-draws]");
    if (list) list.innerHTML = await drawHtml();
  }
  host.querySelector("[data-duty-send]")?.addEventListener("click", () => void send(host));
}

async function loadOrders(): Promise<OrderRow[]> {
  try {
    const body = await kernelApi<{ data?: OrderRow[] }>("/orders");
    return body.data || [];
  } catch {
    return [];
  }
}

function orderOptions(orders: OrderRow[]): string {
  if (!orders.length) return `<option value="">当前没有订单</option>`;
  return orders
    .map((order) => `<option value="${esc(order.id)}">${esc(order.id)} · ${esc(order.customer)}</option>`)
    .join("");
}

function qualityHtml(orders: OrderRow[]): string {
  return `<h3>检验意见</h3>
    <p class="small faint">写给制造看。这不是放行，也不会改订单阶段。不要写通过或不合格。</p>
    <form class="duty-form">
      <label>对象<select data-duty-order>${orderOptions(orders)}</select></label>
      <label>意见<textarea data-duty-note rows="4" maxlength="400" placeholder="现象和要人确认的点"></textarea></label>
      <button class="btn primary" type="button" data-duty-send>交给制造</button>
    </form>`;
}

function warehouseHtml(orders: OrderRow[]): string {
  return `<h3>领料登记</h3>
    <p class="small faint">只登记物料和去向。没有实点就写未实点。不改库存，也不把申请标成已领。</p>
    <form class="duty-form">
      <label>相关订单<select data-duty-order><option value="">不挂订单</option>${orderOptions(orders)}</select></label>
      <label>物料<input data-duty-item maxlength="80" placeholder="物料名称"></label>
      <label>去向<input data-duty-where maxlength="40" value="制造"></label>
      <button class="btn primary" type="button" data-duty-send>交给制造</button>
    </form>
    <h3>领料申请</h3>
    <div data-duty-draws><p class="small faint">正在读取。</p></div>`;
}

function rdHtml(orders: OrderRow[]): string {
  return `<h3>变更说明</h3>
    <p class="small faint">交给制造。不写未确认的尺寸、材料和验收标准。说明不是已发布的图纸。</p>
    <form class="duty-form">
      <label>订单<select data-duty-order>${orderOptions(orders)}</select></label>
      <label>说明<textarea data-duty-note rows="4" maxlength="400" placeholder="要制造注意什么"></textarea></label>
      <button class="btn primary" type="button" data-duty-send>交给制造</button>
    </form>`;
}

async function hrHtml(): Promise<string> {
  let rows: Affair[] = [];
  try {
    const body = await kernelApi<{ items?: Affair[] }>("/affairs");
    rows = body.items || [];
  } catch (error) {
    return `<h3>人事队列</h3><p class="small faint">${esc((error as Error).message)}</p>`;
  }
  const cards = rows.slice(0, 12).map((row) => {
    const kind = affairKind(row.kind);
    return `<article>
      <b>${esc(kind.label)} · ${esc(affairStatus(row.status))}</b>
      <span>${esc(row.staffName || "未署名")} · ${esc(row.id)}</span>
      <p>${esc(affairLine(row) || row.note || "没有补充说明")}</p>
    </article>`;
  });
  return `<h3>人事队列</h3>
    <p class="small faint">这里只查看。通过或驳回仍在人事页，由管理员处理。报销不入账，领料不改库存。</p>
    <p><a href="/workspace/affairs/">打开人事页</a></p>
    <div class="duty-list">${cards.join("") || `<p class="small faint">还没有申请。</p>`}</div>`;
}

async function drawHtml(): Promise<string> {
  try {
    const body = await kernelApi<{ items?: Affair[] }>("/affairs");
    const rows = (body.items || []).filter((row) => row.kind === "draw").slice(0, 8);
    if (!rows.length) return `<p class="small faint">还没有领料申请。</p>`;
    return `<div class="duty-list">${rows
      .map(
        (row) => `<article>
          <b>${esc(affairStatus(row.status))} · ${esc(row.item || "未填物料")}</b>
          <span>${esc(row.staffName || "未署名")}</span>
          <p>${esc(row.note || "没有补充说明")}</p>
        </article>`,
      )
      .join("")}</div>`;
  } catch (error) {
    return `<p class="small faint">${esc((error as Error).message)}</p>`;
  }
}

async function send(host: HTMLElement) {
  const order = host.querySelector<HTMLSelectElement>("[data-duty-order]")?.value || "";
  const note = host.querySelector<HTMLTextAreaElement>("[data-duty-note]")?.value.trim() || "";
  const item = host.querySelector<HTMLInputElement>("[data-duty-item]")?.value.trim() || "";
  const where = host.querySelector<HTMLInputElement>("[data-duty-where]")?.value.trim() || "";
  let summary = "";
  let done = "";
  if (id === "quality") {
    if (!order || note.length < 2) {
      toast("先选对象，并写意见", "warn");
      return;
    }
    summary = `对象=${order}；意见=${note}`;
    done = "已交给制造。这不是放行，订单阶段没有变。";
  } else if (id === "warehouse") {
    if (item.length < 1 || where.length < 1) {
      toast("先写物料和去向", "warn");
      return;
    }
    summary = `物料=${item}；去向=${where}；数量=未实点`;
    done = "已交给制造。库存没有改。";
  } else if (id === "rd") {
    if (!order || note.length < 2) {
      toast("先选订单，并写说明", "warn");
      return;
    }
    summary = `订单=${order}；说明=${note}`;
    done = "已交给制造。未确认的尺寸、材料和验收标准不要写进说明。";
  } else {
    return;
  }
  try {
    await kernelApi(`/agents/${encodeURIComponent(id)}/handoff`, {
      method: "POST",
      body: JSON.stringify({
        to: "manufacturing",
        topic: "task.handoff",
        order_id: order,
        summary,
      }),
    });
    toast(done);
    const box = host.querySelector<HTMLTextAreaElement>("[data-duty-note]");
    const field = host.querySelector<HTMLInputElement>("[data-duty-item]");
    if (box) box.value = "";
    if (field) field.value = "";
  } catch (error) {
    toast((error as Error).message, "bad");
  }
}

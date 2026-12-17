import { auth, people, state } from "../lib/store";
import { kernelApi } from "../lib/api";
import { esc, qs, toast } from "../lib/ui";
import { loadProposals } from "../lib/sandbox";
import { renderMarkdown } from "../lib/markdown";
import { DEPT_REQUIREMENT, APPROVAL_LABEL } from "../data/flow";
import { agentById } from "../data/agents";
import type { Approval } from "../data/types";

type Doc = { name: string; kind: string };
type OrderRow = { id: string; customer: string; product_name?: string; owner?: string; docs?: Doc[] };
type EventRow = { id: string; at: number; from: string; to: string; topic: string; order_id?: string; summary: string };
type ReviewApproval = Approval & { need?: string; productName?: string };

const session = auth.get();
const sessionDept = session?.role === "employee" ? session.deptId || "" : "";
let dept = sessionDept;

function syncDept() {
  const wrap = qs<HTMLElement>("[data-ho-from-wrap]");
  const from = qs<HTMLSelectElement>("[data-ho-from]");
  if (sessionDept) {
    dept = sessionDept;
    if (wrap) wrap.hidden = true;
    return;
  }
  if (wrap && from) {
    wrap.hidden = false;
    if (!from.options.length) {
      from.innerHTML = DEPTS.map((id) => `<option value="${id}">${esc(agentName(id))}</option>`).join("");
      from.value = "cs";
    }
    dept = from.value || "cs";
  } else {
    dept = "cs";
  }
}
const JUDGES = ["cs", "tech", "procurement", "finance", "warehouse", "manufacturing", "delivery"];
const DEPTS = [...JUDGES, "hr"];
const DEPT_APPROVAL: Record<string, Approval["type"]> = {
  finance: "credit",
  procurement: "po",
  tech: "release",
  manufacturing: "release",
  delivery: "ship",
};
const NO_REVIEW = new Set(["warehouse", "hr"]);
let liveApprovals: ReviewApproval[] = [];
type Picked = { key: string; name: string; file: File };
const picked: Picked[] = [];
let orders: OrderRow[] = [];
let events: EventRow[] = [];
let rounds: Array<{ batch: string; orderId: string; summary: string; delivered: boolean; judges: Array<{ dept: string; decision: string; reason: string }> }> = [];

function agentName(id: string): string {
  return people.agent(state.load(), id).name;
}

async function load() {
  const [orderBody, state, roundRes] = await Promise.all([
    kernelApi<{ data: OrderRow[] }>("/orders"),
    kernelApi<{ events?: EventRow[] }>("/state"),
    fetch("/api/workflow/round", { credentials: "same-origin" }),
  ]);
  orders = orderBody.data || [];
  events = state.events || [];
  if (roundRes.ok) {
    const body = (await roundRes.json()) as { rounds?: typeof rounds };
    rounds = body.rounds || [];
  }
  render();
  paintPicked();
}

function reviewPrompt(item: ReviewApproval): string {
  const order = orders.find((row) => row.id === item.orderId);
  const rules = (agentById(dept)?.rules || []).map((rule) => `- ${rule}`).join("\n");
  return [
    "请只做检查，给出建议。不要写成已经提交，也不要写成已经通过。",
    `部门规则：\n${rules}`,
    `待检查：${APPROVAL_LABEL[item.type] || item.type} ${item.id}`,
    order ? `订单：${order.id} · ${order.customer} · ${order.product_name || ""}` : `订单：${item.orderId}`,
    `事项：${item.title}。${item.need || ""}`,
    "对照规则说明哪一条对得上、哪一条对不上。对不上的写待确认。最后用一句话写建议，并写明要由人决定。",
  ].join("\n");
}

async function renderReview() {
  const host = qs<HTMLElement>("[data-review-list]");
  const note = qs<HTMLElement>("[data-review-note]");
  if (!host) return;
  if (!dept) {
    host.innerHTML = `<div class="faint">先选择部门，再看这个部门的交接审批。</div>`;
    return;
  }
  if (NO_REVIEW.has(dept)) {
    host.innerHTML = `<div class="faint">本职登记在「本职」里。这里不代替审批。</div>`;
    return;
  }
  try {
    const body = await kernelApi<{ data?: ReviewApproval[] }>("/approvals");
    liveApprovals = body.data || [];
  } catch {
    liveApprovals = [];
  }
  const kind = DEPT_APPROVAL[dept];
  const list = liveApprovals.filter((item) => item.status === "pending" && (!kind || item.type === kind)).slice(0, 6);
  host.innerHTML = list.length
    ? list
        .map((item) => {
          const order = orders.find((row) => row.id === item.orderId);
          return `<article class="review-item">
            <b>${esc(item.id)} · ${esc(APPROVAL_LABEL[item.type] || item.type)}</b>
            <span>${esc(order ? `${order.id} · ${order.customer}` : item.orderId)}</span>
            <span>${esc(item.need || item.title)}</span>
            <button class="btn sm" type="button" data-review="${esc(item.id)}">请助手检查</button>
          </article>`;
        })
        .join("")
    : `<div class="faint">这个部门没有待检查的交接。</div>`;
  if (note) note.textContent = "";
}

qs("[data-review-list]")?.addEventListener("click", async (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-review]");
  if (!button || !dept) return;
  const item = liveApprovals.find((row) => row.id === button.dataset.review);
  if (!item) return;
  const replyBox = qs<HTMLElement>("[data-review-reply]");
  const note = qs<HTMLElement>("[data-review-note]");
  button.disabled = true;
  if (replyBox) {
    replyBox.hidden = false;
    replyBox.innerHTML = `<p class="small faint">助手正在检查 ${esc(item.id)}…</p>`;
  }
  try {
    const res = await fetch(`/api/v1/agents/${encodeURIComponent(dept)}/chat`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: reviewPrompt(item) }),
    });
    const data = (await res.json().catch(() => ({}))) as { reply?: { text?: string }; answer?: string; message?: string };
    if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
    const text = data.reply?.text || data.answer || "（没有返回内容）";
    if (replyBox) {
      replyBox.hidden = false;
      replyBox.innerHTML = `<div class="small faint">${esc(item.id)} · 助手检查结果</div><div class="md">${renderMarkdown(text)}</div>`;
    }
    if (note) note.textContent = "助手只写建议，不会提交，也不会通过审批。";
  } catch (error) {
    if (replyBox) {
      replyBox.hidden = false;
      replyBox.innerHTML = `<p class="small">助手暂时不可用：${esc((error as Error).message)}</p>`;
    }
  } finally {
    button.disabled = false;
  }
});

function render() {
  const orderPick = qs<HTMLSelectElement>("[data-ho-order]");
  const target = qs<HTMLSelectElement>("[data-ho-to]");
  const files = qs<HTMLElement>("[data-ho-files]");
  const inbox = qs<HTMLElement>("[data-ho-inbox]");
  const outbox = qs<HTMLElement>("[data-ho-out]");
  if (!orderPick || !target || !files || !inbox || !outbox) return;
  syncDept();
  if (!dept) {
    inbox.innerHTML = `<div class="empty"><b>需要员工部门</b><span>用本部门账号登录后才能交接。</span></div>`;
    void renderReview();
    return;
  }
  void renderReview();
  const current = orderPick.value;
  orderPick.innerHTML = orders.map((o) => `<option value="${esc(o.id)}">${esc(o.id)} · ${esc(o.customer)}</option>`).join("");
  if (current) orderPick.value = current;
  const selected = orderPick.value;
  const docs = orders.find((o) => o.id === selected)?.docs ?? [];
  const copies = loadProposals().filter((p) => p.folder === "user" && (!p.orderId || p.orderId === selected));
  const keptFiles = new Set(
    [...files.querySelectorAll<HTMLInputElement>("input:checked")].map((box) => box.value),
  );
  const rows = [
    ...docs.map((d) => ({ id: `doc:${d.name}`, label: `${d.name} · 源文件 ${d.kind}` })),
    ...copies.map((p) => ({ id: `proposal:${p.id}`, label: `${p.name} · 沙箱副本` })),
  ];
  files.innerHTML = rows.length
    ? rows
        .map(
          (r) =>
            `<label class="check-line"><input type="checkbox" name="file" value="${esc(r.id)}" ${keptFiles.has(r.id) ? "checked" : ""} /> ${esc(r.label)}</label>`,
        )
        .join("")
    : `<p class="small faint">这个订单还没有文件。可以先到工作台的文件页做一份沙箱提案。</p>`;
  const others = DEPTS.filter((id) => id !== dept);
  const next = DEPT_REQUIREMENT[dept]?.next ?? "";
  const chosen = target.value;
  const finalOption = dept === "delivery" ? `<option value="all">五个部门评判</option>` : "";
  target.innerHTML = finalOption + others.map((id) => `<option value="${id}">${esc(agentName(id))}</option>`).join("");
  if (chosen === "all" || others.includes(chosen)) target.value = chosen;
  else if (dept === "delivery") target.value = "all";
  else if (others.includes(next)) target.value = next;
  const mine = DEPT_REQUIREMENT[dept];
  const theirs = DEPT_REQUIREMENT[target.value];
  const standard = qs<HTMLElement>("[data-ho-standard]");
  if (standard && mine) {
    const kept = new Map(
      [...standard.querySelectorAll<HTMLInputElement>("input")].map((input) => [input.name, input.value]),
    );
    const custom = target.value !== "all" && target.value !== mine.next;
    const fields = custom
      ? `<label class="field"><span>自定义原因</span><input class="input" name="custom" required maxlength="200" value="${esc(kept.get("custom") || "")}" placeholder="写明为什么不交给默认的下一部门" /></label>`
      : mine.fields
          .map(
            (field) =>
              `<label class="field"><span>${esc(field.label)}</span><input class="input" name="field-${esc(field.key)}" required maxlength="80" value="${esc(kept.get(`field-${field.key}`) || "")}" placeholder="由人填写。没有确认就写未确认" /></label>`,
          )
          .join("");
    standard.innerHTML = `<p><b>本部门交付要求</b> ${esc(mine.deliver)}</p>
      <p><b>打回原因</b> ${esc(mine.reject)}</p>
      <p class="small faint">${target.value === "all" ? "最后一环节由五个部门评判，都通过才交付。" : custom ? "这是自定义提交，不走默认下一部门。" : "默认交给下一部门验收。改选其他部门就是自定义提交。"}</p>
      ${theirs ? `<p class="small">对方接收时看：${esc(theirs.deliver)}</p>` : ""}
      ${fields}`;
  }

  const incoming = events.filter((e) => e.to === dept && (e.topic === "task.handoff" || e.topic === "task.final"));
  inbox.innerHTML = incoming.length
    ? incoming
        .map((e) => {
          if (e.topic === "task.final") return finalCard(e);
          const returned = events.find((r) => r.topic === "task.return" && r.summary.startsWith(`[return:${e.id}]`));
          const accepted = events.find((r) => r.topic === "task.accept" && r.from === dept && r.summary.startsWith(`[accept:${e.id}]`));
          const shown = presentSummary(e.summary);
          return `<article class="handoff-card">
            <header><b>${esc(agentName(e.from))}</b> 交给本部门 · ${esc(e.order_id || "未挂订单")}</header>
            <p class="small">对方交付要求：${esc(DEPT_REQUIREMENT[e.from]?.deliver || "按交接说明核对。")}</p>
            <p>${esc(shown.text)}</p>
            ${attachLinks(shown.files)}
            ${
              accepted
                ? `<p class="small">本部门已验收。</p>`
                : returned
                ? `<p class="small">打回原因：${esc(returned.summary.replace(`[return:${e.id}] `, ""))}</p>`
                : `<div class="stack">
                    <button class="btn sm primary" type="button" data-accept="${esc(e.id)}" data-order="${esc(e.order_id || "")}" data-from="${esc(e.from)}">验收</button>
                    <form data-return="${esc(e.id)}" data-order="${esc(e.order_id || "")}" data-from="${esc(e.from)}">
                    <label class="field"><span>打回原因 <i>接收方填写，不能空</i></span>
                      <textarea class="textarea" name="reason" required maxlength="400" placeholder="写明缺什么、哪份文件不能收"></textarea>
                    </label>
                    <button class="btn sm" type="submit">打回并写明原因</button>
                  </form></div>`
            }
          </article>`;
        })
        .join("")
    : `<div class="empty"><b>没有待接收的交接</b><span>别的部门提交到这里之后会出现。</span></div>`;

  const outgoing = events.filter((e) => e.from === dept && (e.topic === "task.handoff" || e.topic === "task.return" || e.topic === "task.final" || e.topic === "task.accept"));
  outbox.innerHTML = outgoing.length
    ? outgoing
        .map((e) => {
          const shown = presentSummary(e.summary);
          return `<article class="handoff-card"><header>${e.topic === "task.return" ? "打回" : "提交"} → ${esc(agentName(e.to))}</header><p>${esc(shown.text)}</p>${attachLinks(shown.files)}</article>`;
        })
        .join("")
    : `<div class="empty"><b>还没有发出的交接</b><span>选择订单和文件后再提交。</span></div>`;
}

function presentSummary(summary: string): { text: string; files: Array<{ id: string; name: string }> } {
  const files: Array<{ id: string; name: string }> = [];
  const text = summary.replace(/附件:([0-9a-f]{32}):([^；]+)/g, (_all, id: string, name: string) => {
    files.push({ id, name });
    return `附件 ${name}`;
  });
  return { text, files };
}

function attachLinks(files: Array<{ id: string; name: string }>): string {
  if (!files.length) return "";
  return `<div class="attach-links">${files
    .map((file) => {
      const url = `/api/v1/handoff/files/${esc(file.id)}`;
      if (/\.(png|jpe?g|webp|gif|svg)$/i.test(file.name)) {
        return `<img class="attach-pic" src="${url}" alt="${esc(file.name)}" title="双击预览" />`;
      }
      return `<a href="${url}">${esc(file.name)}</a>`;
    })
    .join("")}</div>`;
}

function paintPicked() {
  const host = qs<HTMLElement>("[data-ho-picked]");
  if (!host) return;
  host.hidden = picked.length === 0;
  host.innerHTML = picked
    .map((item) => `<span>${esc(item.name)}<button type="button" data-ho-drop="${esc(item.key)}" aria-label="去掉">×</button></span>`)
    .join("");
}

function fileData(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || "");
      const comma = raw.indexOf(",");
      resolve(comma >= 0 ? raw.slice(comma + 1) : raw);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

async function uploadPicked(): Promise<Array<{ id: string; name: string }>> {
  const saved: Array<{ id: string; name: string }> = [];
  for (const item of picked) {
    if (item.file.size > 1_500_000) {
      throw new Error(`${item.name} 超过 1.5 MB`);
    }
    const data = await fileData(item.file);
    const body = await kernelApi<{ id: string; name: string }>("/handoff/files", {
      method: "POST",
      body: JSON.stringify({ name: item.name, data }),
    });
    saved.push({ id: body.id, name: body.name });
  }
  return saved;
}

function finalCard(event: EventRow): string {
  const batch = event.summary.match(/全部门评判\s+([0-9a-f-]{36})/i)?.[1] ?? "";
  const round = rounds.find((item) => item.batch === batch);
  const mine = round?.judges.find((judge) => judge.dept === dept);
  const passed = round?.judges.filter((judge) => judge.decision === "accept").length ?? 0;
  const tally = round?.delivered ? "五个部门都通过，这一单可以交付。" : `已通过 ${passed}/5。都通过才交付。`;
  const done = mine?.decision === "accept" ? `<p class="small">本部门已通过。</p>` : mine?.decision === "return" ? `<p class="small">本部门不通过：${esc(mine.reason)}</p>` : "";
  const form = mine?.decision
    ? ""
    : `<form data-judge="${esc(batch)}">
        <label class="field"><span>不通过的原因 <i>通过可以不填</i></span>
          <textarea class="textarea" name="reason" maxlength="400" placeholder="缺什么、哪一项不能收"></textarea>
        </label>
        <button class="btn sm primary" type="submit" name="decision" value="accept">通过</button>
        <button class="btn sm" type="submit" name="decision" value="return">不通过</button>
      </form>`;
  return `<article class="handoff-card">
    <header>全部门评判 · ${esc(event.order_id || "未挂订单")}</header>
    <p>${esc(event.summary)}</p>
    <p class="small">${esc(tally)}</p>
    ${done}
    ${form}
  </article>`;
}

qs("[data-ho-from]")?.addEventListener("change", () => {
  syncDept();
  render();
});

qs("[data-ho-form]")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!dept) return;
  const form = event.target as HTMLFormElement;
  const data = new FormData(form);
  const names = data
    .getAll("file")
    .map(String)
    .filter(Boolean);
  if (!names.length && !picked.length) {
    toast("至少选一个订单文件，或添加附件", "warn");
    return;
  }
  const note = String(data.get("note") || "").trim();
  const mine = DEPT_REQUIREMENT[dept];
  const to = String(data.get("to") || "");
  const custom = mine ? to !== "all" && to !== mine.next : true;
  let delivery = "";
  if (custom) {
    const reason = String(data.get("custom") || "").trim();
    if (reason.length < 4) {
      toast("自定义提交要写明原因", "warn");
      return;
    }
    delivery = `自定义提交：${reason}`;
  } else if (mine) {
    const missing = mine.fields.some((field) => !String(data.get(`field-${field.key}`) || "").trim());
    if (missing) {
      toast("按工作流交接要写齐交付项", "warn");
      return;
    }
    delivery = mine.fields.map((field) => `${field.label}=${String(data.get(`field-${field.key}`) || "").trim()}`).join("；");
  }
  let uploaded: Array<{ id: string; name: string }> = [];
  try {
    uploaded = await uploadPicked();
  } catch (error) {
    toast((error as Error).message, "bad");
    return;
  }
  const attachPart = uploaded.map((file) => `附件:${file.id}:${file.name}`).join("；");
  const summaryOf = (deliveryText: string) =>
    [deliveryText, names.length ? `文件 ${names.join("、")}` : "", attachPart, `说明 ${note || "无"}`].filter(Boolean).join("；").slice(0, 1200);
  try {
    if (dept === "delivery" && to === "all") {
      const batch = crypto.randomUUID();
      const round = await fetch("/api/workflow/final", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ batch, orderId: String(data.get("order") || ""), summary: delivery }),
      });
      if (!round.ok) {
        const failed = (await round.json().catch(() => null)) as { message?: string } | null;
        throw new Error(failed?.message || "评判没有发起");
      }
      for (const id of JUDGES) {
        await kernelApi(`/agents/${encodeURIComponent(dept)}/handoff`, {
          method: "POST",
          body: JSON.stringify({
            to: id,
            topic: "task.final",
            order_id: String(data.get("order") || ""),
            summary: `全部门评判 ${batch}；${summaryOf(delivery)}`.slice(0, 1200),
          }),
        });
      }
      toast("已交给五个部门评判。都通过才交付。");
      form.querySelectorAll<HTMLInputElement>('input[type="checkbox"]').forEach((box) => (box.checked = false));
      picked.length = 0;
      paintPicked();
      await load();
      return;
    }
    await kernelApi(`/agents/${encodeURIComponent(dept)}/handoff`, {
      method: "POST",
      body: JSON.stringify({
        to,
        topic: "task.handoff",
        order_id: String(data.get("order") || ""),
        summary: summaryOf(delivery),
      }),
    });
    toast("已提交。源文件没有写回。");
    form.querySelectorAll<HTMLInputElement>('input[type="checkbox"]').forEach((box) => (box.checked = false));
    picked.length = 0;
    paintPicked();
    await load();
  } catch (error) {
    toast((error as Error).message, "bad");
  }
});

qs("[data-ho-inbox]")?.addEventListener("click", async (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-accept]");
  if (!button || !dept) return;
  try {
    await kernelApi(`/agents/${encodeURIComponent(dept)}/handoff`, {
      method: "POST",
      body: JSON.stringify({
        to: button.dataset.from,
        topic: "task.accept",
        order_id: button.dataset.order || "",
        summary: `[accept:${button.dataset.accept}] 下一部门验收`,
      }),
    });
    toast("已验收。");
    await load();
  } catch (error) {
    toast((error as Error).message, "bad");
  }
});

qs("[data-ho-inbox]")?.addEventListener("submit", async (event) => {
  const judge = (event.target as HTMLElement).closest<HTMLFormElement>("[data-judge]");
  if (judge && dept) {
    event.preventDefault();
    const submitter = (event as SubmitEvent).submitter as HTMLButtonElement | null;
    const decision = submitter?.value || "";
    const reason = String(new FormData(judge).get("reason") || "").trim();
    if (decision === "return" && reason.length < 4) {
      toast("不通过要写明原因", "warn");
      return;
    }
    try {
      const response = await fetch("/api/workflow/judge", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ batch: judge.dataset.judge, decision, reason }),
      });
      const body = (await response.json().catch(() => null)) as { message?: string; delivered?: boolean } | null;
      if (!response.ok) throw new Error(body?.message || "评判没有记下");
      toast(body?.delivered ? "五个部门都通过，可以交付。" : "已记下本部门的评判。");
      await load();
    } catch (error) {
      toast((error as Error).message, "bad");
    }
    return;
  }
  const form = (event.target as HTMLElement).closest<HTMLFormElement>("[data-return]");
  if (!form || !dept) return;
  event.preventDefault();
  const reason = String(new FormData(form).get("reason") || "").trim();
  if (!reason) {
    toast("回退必须写明理由", "warn");
    return;
  }
  try {
    await kernelApi(`/agents/${encodeURIComponent(dept)}/handoff`, {
      method: "POST",
      body: JSON.stringify({
        to: form.dataset.from,
        topic: "task.return",
        order_id: form.dataset.order || "",
        summary: `[return:${form.dataset.return}] ${reason}`.slice(0, 500),
      }),
    });
    toast("已打回，原因记在交接记录里。源文件未改。");
    await load();
  } catch (error) {
    toast((error as Error).message, "bad");
  }
});

qs("[data-ho-pick]")?.addEventListener("click", () => qs<HTMLInputElement>("[data-ho-attach]")?.click());
qs("[data-ho-attach]")?.addEventListener("change", () => {
  const input = qs<HTMLInputElement>("[data-ho-attach]");
  const files = [...(input?.files ?? [])];
  if (input) input.value = "";
  for (const file of files) {
    if (picked.length >= 5) {
      toast("一次最多 5 个附件", "warn");
      break;
    }
    if (file.size > 1_500_000) {
      toast(`${file.name} 超过 1.5 MB`, "warn");
      continue;
    }
    picked.push({ key: crypto.randomUUID(), name: file.name, file });
  }
  paintPicked();
});
qs("[data-ho-picked]")?.addEventListener("click", (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-ho-drop]");
  if (!button) return;
  const index = picked.findIndex((item) => item.key === button.dataset.hoDrop);
  if (index >= 0) picked.splice(index, 1);
  paintPicked();
});
qs("[data-ho-order]")?.addEventListener("change", render);
qs("[data-ho-to]")?.addEventListener("change", render);

void load().catch((error) => toast((error as Error).message, "bad"));

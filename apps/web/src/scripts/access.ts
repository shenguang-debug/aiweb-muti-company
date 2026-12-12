import { esc, qs, toast } from "../lib/ui";

type Queue = {
  canDecide: boolean;
  canAdmin: boolean;
  requests: Array<{
    id: string;
    kind: string;
    status: string;
    requester: string;
    reason: string;
    note: string | null;
    decidedBy: string | null;
    createdAt: string;
    summary: string;
    receiver: string;
    actionable: boolean;
  }>;
};

type Grants = { grants: Array<Record<string, string | null>> };
type Gateway = {
  note?: string;
  tools: Array<{ code: string; name: string; enabled: boolean; callable: boolean; approval: string; risk: string }>;
};

async function readJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { credentials: "include", ...init });
  const body = (await response.json().catch(() => null)) as { message?: string; error?: string } | null;
  if (!response.ok) throw new Error(body?.message || body?.error || "请求没有完成");
  return body as T;
}

function statusLabel(row: Queue["requests"][number]): string {
  if (row.status === "pending") return row.actionable ? "等你处理" : `等${row.receiver}处理`;
  if (row.status === "approved") return "已同意";
  if (row.status === "rejected") return "已拒绝";
  return row.status;
}

function kindLabel(kind: string): string {
  if (kind === "permission_grant") return "权限";
  if (kind === "tool_call") return "工具调用";
  if (kind === "company_index") return "公司索引";
  return kind;
}

function renderQueue(data: Queue) {
  const host = qs<HTMLElement>("[data-access-queue]");
  const role = qs<HTMLElement>("[data-access-role]");
  const admin = qs<HTMLElement>("[data-access-admin-panel]");
  const grantPanel = qs<HTMLElement>("[data-access-grant-panel]");
  if (!host) return;
  if (role) {
    role.textContent = data.canAdmin
      ? "这些申请在部门之间交接，不堆在这里。"
      : data.canDecide
        ? "交给你的可以处理。你自己的申请在下一部门。"
        : "你的申请交给下一部门。";
  }
  if (admin) admin.hidden = !data.canAdmin;
  if (grantPanel) grantPanel.hidden = data.canAdmin;
  const pending = data.requests.filter((row) => row.status === "pending");
  const decided = data.requests.filter((row) => row.status !== "pending").slice(0, 8);
  const card = (row: Queue["requests"][number], actions: string) => `<article class="handoff-card">
    <header><b>${esc(kindLabel(row.kind))}</b> · ${esc(statusLabel(row))}</header>
    <p>${esc(row.summary)}</p>
    <p class="small faint">${esc(row.requester)} · ${esc(row.reason)}</p>
    ${row.note ? `<p class="small">决定：${esc(row.note)}${row.decidedBy ? `（${esc(row.decidedBy)}）` : ""}</p>` : ""}
    ${actions}
  </article>`;
  host.innerHTML = [
    pending.length ? `<div class="section-head" style="padding:0"><h4>待处理 ${pending.length}</h4></div>` : "",
    ...pending.map((row) =>
      card(
        row,
        row.actionable
          ? `<div class="file-tools">
            <input class="input sm" data-decide-note="${esc(row.id)}" placeholder="批准或拒绝原因" maxlength="200" />
            <button class="btn sm" type="button" data-decide="approve" data-id="${esc(row.id)}">批准</button>
            <button class="btn sm" type="button" data-decide="reject" data-id="${esc(row.id)}">拒绝</button>
          </div>`
          : "",
      ),
    ),
    decided.length ? `<div class="section-head" style="padding:0;margin-top:12px"><h4>已处理</h4></div>` : "",
    ...decided.map((row) => card(row, "")),
    !pending.length && !decided.length ? `<div class="empty"><b>还没有申请</b><span>选一件事，写一句原因，发给下一部门。</span></div>` : "",
  ].join("");
}

function renderGrants(data: Grants) {
  const host = qs<HTMLElement>("[data-access-grants]");
  if (!host) return;
  host.innerHTML = data.grants.length
    ? data.grants
        .map(
          (row) => `<article class="handoff-card">
          <header><b>${esc(String(row.username))}</b> · ${esc(String(row.effect))} · ${esc(String(row.action))}</header>
          <p>${esc(String(row.resourceType))}${row.resourceId ? ` · ${esc(String(row.resourceId))}` : ""}</p>
          <p class="small faint">${esc(String(row.reason))}</p>
          ${
            !row.revokedAt
              ? `<div class="file-tools">
              <input class="input sm" data-revoke-reason="${esc(String(row.id))}" placeholder="撤销原因" maxlength="200" />
              <button class="btn sm" type="button" data-revoke="${esc(String(row.id))}">撤销</button>
            </div>`
              : `<p class="small">已撤销</p>`
          }
        </article>`,
        )
        .join("")
    : `<div class="empty"><b>没有授权记录</b></div>`;
}

function renderGateway(data: Gateway) {
  const note = qs<HTMLElement>("[data-gateway-note]");
  const host = qs<HTMLElement>("[data-gateway-tools]");
  if (note) note.textContent = "这是清单。要用，还得下一部门点头。";
  if (!host) return;
  host.innerHTML = data.tools.length
    ? data.tools
        .map(
          (tool) => `<div class="file-row"><b>${esc(tool.name)}</b><span>${tool.callable ? "下一部门同意后可以用" : "现在只能看见"}</span></div>`,
        )
        .join("")
    : `<div class="empty"><b>还没有登记功能</b></div>`;
}

async function refresh() {
  const [queue, gateway] = await Promise.all([
    readJson<Queue>("/api/access/queue"),
    readJson<Gateway>("/api/tools/gateway"),
  ]);
  renderQueue(queue);
  renderGateway(gateway);
  if (queue.canAdmin) {
    const grants = await readJson<Grants>("/api/admin/grants");
    renderGrants(grants);
  }
}

qs("[data-access-request-form]")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = new FormData(event.target as HTMLFormElement);
  try {
    const response = await fetch("/api/access/requests", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        wish: String(data.get("wish") || "look"),
        reason: String(data.get("reason") || ""),
      }),
    });
    const payload = (await response.json().catch(() => null)) as { message?: string; receiver?: string } | null;
    if (!response.ok) throw new Error(payload?.message || "提交失败");
    toast(payload?.receiver ? `已交给${payload.receiver}。同意之前不会生效。` : "已交给下一部门。同意之前不会生效。");
    (event.target as HTMLFormElement).reset();
    await refresh();
  } catch (error) {
    toast((error as Error).message, "bad");
  }
});

qs("[data-access-queue]")?.addEventListener("click", async (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-decide]");
  if (!button) return;
  const id = button.dataset.id || "";
  const decision = button.dataset.decide || "";
  const noteInput = qs<HTMLInputElement>(`[data-decide-note="${id}"]`);
  const note = noteInput?.value.trim() || "";
  if (note.length < 2) {
    toast("请写批准或拒绝原因。", "bad");
    return;
  }
  try {
    await readJson(`/api/access/queue/${id}/decide`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ decision, note }),
    });
    toast(decision === "approve" ? "已批准。" : "已拒绝。");
    await refresh();
  } catch (error) {
    toast((error as Error).message, "bad");
  }
});

qs("[data-access-grants]")?.addEventListener("click", async (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-revoke]");
  if (!button) return;
  const id = button.dataset.revoke || "";
  const noteInput = qs<HTMLInputElement>(`[data-revoke-reason="${id}"]`);
  const reason = noteInput?.value.trim() || "";
  if (reason.length < 2) {
    toast("请写撤销原因。", "bad");
    return;
  }
  try {
    await readJson(`/api/admin/grants/${id}/revoke`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ reason }),
    });
    toast("已撤销。");
    await refresh();
  } catch (error) {
    toast((error as Error).message, "bad");
  }
});

void refresh().catch((error) => toast((error as Error).message, "bad"));
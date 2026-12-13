import { kernelApi } from "../lib/api";
import { renderMarkdown } from "../lib/markdown";
import { esc, qs, toast } from "../lib/ui";

type InboxFile = { id: string; name: string; kind: "image" | "file" | "order"; detail?: string };
type InboxMessage = { id: string; at: number; from: "customer" | "ai" | "staff"; name: string; text: string; files?: InboxFile[] };
type InboxThread = {
  customerId: string;
  name: string;
  company: string;
  channel: "sales" | "after";
  mode: "ai" | "waiting" | "human";
  holderName: string;
  preview?: string;
  messages?: InboxMessage[];
};

let pendingFile: InboxFile | null = null;

let threads: InboxThread[] = [];
let selected = "";

function keyOf(row: { customerId: string; channel: string }): string {
  return `${row.customerId}:${row.channel}`;
}

function channelName(channel: string): string {
  return channel === "after" ? "售后" : "销售";
}

function modeLabel(row: InboxThread): string {
  if (row.mode === "waiting") return "等待人工";
  if (row.mode === "human") return `人工${row.holderName ? ` · ${row.holderName}` : ""}`;
  return "AI 接待";
}

function fileHtml(files: InboxFile[] | undefined): string {
  return (files || [])
    .map((file) => {
      if (file.kind === "order") {
        return `<div class="attach-order"><b>${esc(file.name)}</b><span>${esc(file.id)}</span><span>${esc(file.detail || "")}</span></div>`;
      }
      if (file.kind === "image") {
        return `<a href="/api/v1/portal/files/${encodeURIComponent(file.id)}" target="_blank" rel="noopener"><img class="attach-pic" src="/api/v1/portal/files/${encodeURIComponent(file.id)}" alt="${esc(file.name)}" /></a>`;
      }
      return `<a class="attach-file" href="/api/v1/portal/files/${encodeURIComponent(file.id)}">${esc(file.name)}</a>`;
    })
    .join("");
}

function shownText(text: string, files: InboxFile[] | undefined): string {
  const placeholder = text === "（图片）" || text === "（文件）" || text === "（附件）";
  const order = (files || []).find((file) => file.kind === "order");
  if (!text || (placeholder && files?.length) || (order && text.includes(order.id))) return "";
  return text;
}

function selectedParts(): { customerId: string; channel: string } | null {
  const split = selected.indexOf(":");
  if (split <= 0) return null;
  return { customerId: selected.slice(0, split), channel: selected.slice(split + 1) };
}

async function loadList() {
  const body = await kernelApi<{ threads?: InboxThread[] }>("/cs/inbox");
  threads = body.threads || [];
  if (selected && !threads.some((row) => keyOf(row) === selected)) selected = "";
  if (!selected && threads[0]) selected = keyOf(threads[0]);
  renderList();
  if (selected) await openSelected();
}

function renderList() {
  const host = qs<HTMLElement>("[data-inbox-list]");
  if (!host) return;
  host.innerHTML = threads.length
    ? threads
        .map((row) => {
          const id = keyOf(row);
          return `<button type="button" class="inbox-row${selected === id ? " on" : ""}${row.mode === "waiting" ? " wait" : ""}" data-inbox-key="${esc(id)}"><span><b>${esc(row.company || row.name || row.customerId)} · ${channelName(row.channel)}</b><br />${esc(row.preview || "")}</span><span>${esc(modeLabel(row))}</span></button>`;
        })
        .join("")
    : `<div class="file-empty">还没有登记客户。</div>`;
}

async function openSelected() {
  const parts = selectedParts();
  const meta = qs<HTMLElement>("[data-inbox-meta]");
  const mode = qs<HTMLElement>("[data-inbox-mode]");
  const msgs = qs<HTMLElement>("[data-inbox-msgs]");
  const take = qs<HTMLButtonElement>("[data-inbox-take]");
  const release = qs<HTMLButtonElement>("[data-inbox-release]");
  const send = qs<HTMLButtonElement>("[data-inbox-send]");
  const input = qs<HTMLTextAreaElement>("[data-inbox-input]");
  if (!parts || !meta || !msgs || !take || !release || !send) return;
  const known = threads.find((row) => keyOf(row) === selected);
  const thread = await kernelApi<InboxThread>(`/cs/inbox/${encodeURIComponent(parts.customerId)}?channel=${encodeURIComponent(parts.channel)}`);
  const human = thread.mode === "human";
  const waiting = thread.mode === "waiting";
  const label = thread.company || known?.company || thread.name || known?.name || parts.customerId;
  meta.textContent = `${label} · ${channelName(parts.channel)}`;
  if (mode) {
    mode.textContent = human ? `已由 ${thread.holderName || "客服"} 接管` : waiting ? "客户要求转人工，尚未接管" : "AI 接待中";
  }
  if (input) input.disabled = !human;
  const list = thread.messages || [];
  msgs.innerHTML = list.length
    ? list
        .map((item) => {
          const who = item.from === "customer" ? item.name || "客户" : item.from === "staff" ? item.name || "客服" : "客服 AI";
          const text = shownText(item.text, item.files);
          const body = !text ? "" : item.from === "customer" ? `<p>${esc(text)}</p>` : `<div class="md">${renderMarkdown(text)}</div>`;
          return `<div class="inbox-bubble"><b>${esc(who)}</b>${body}${fileHtml(item.files)}</div>`;
        })
        .join("")
    : `<div class="file-empty">这通对话还没有内容。</div>`;
  msgs.scrollTop = msgs.scrollHeight;
  take.disabled = human;
  release.disabled = thread.mode === "ai";
  send.disabled = !human;
  const plus = qs<HTMLButtonElement>("[data-inbox-plus]");
  if (plus) plus.disabled = !human;
  if (!human) clearPending();
}

document.addEventListener("desk-customers", () => {
  void loadList().catch((error) => toast((error as Error).message, "bad"));
});

qs("[data-inbox-list]")?.addEventListener("click", (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-inbox-key]");
  if (!button?.dataset.inboxKey) return;
  selected = button.dataset.inboxKey;
  renderList();
  void openSelected().catch((error) => toast((error as Error).message, "bad"));
});

async function act(action: "takeover" | "release") {
  const parts = selectedParts();
  if (!parts) {
    toast("先选一通客户对话", "warn");
    return;
  }
  await kernelApi(`/cs/inbox/${encodeURIComponent(parts.customerId)}/${action}?channel=${encodeURIComponent(parts.channel)}`, {
    method: "POST",
    body: "{}",
  });
  toast(action === "takeover" ? "已接管。客户接下来的话不会再交给 AI。" : "已交还 AI。你和助手的对话没有被写进去。");
  await loadList();
}

qs("[data-inbox-take]")?.addEventListener("click", () => {
  void act("takeover").catch((error) => toast((error as Error).message, "bad"));
});
qs("[data-inbox-release]")?.addEventListener("click", () => {
  void act("release").catch((error) => toast((error as Error).message, "bad"));
});
function clearPending() {
  pendingFile = null;
  const row = qs<HTMLElement>("[data-inbox-pending]");
  if (!row) return;
  row.hidden = true;
  row.textContent = "";
}

function paintPending() {
  const row = qs<HTMLElement>("[data-inbox-pending]");
  if (!row) return;
  row.hidden = !pendingFile;
  row.textContent = pendingFile ? `待发送 · ${pendingFile.kind === "image" ? "图片" : "文件"} ${pendingFile.name}` : "";
}

qs("[data-inbox-plus]")?.addEventListener("click", () => {
  const row = qs<HTMLElement>("[data-inbox-attach]");
  if (!row) return;
  row.hidden = !row.hidden;
});

qs("[data-inbox-attach]")?.addEventListener("click", (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-inbox-kind]");
  const input = qs<HTMLInputElement>("[data-inbox-file]");
  const row = qs<HTMLElement>("[data-inbox-attach]");
  if (!button || !input) return;
  if (row) row.hidden = true;
  input.accept = button.dataset.inboxKind === "image" ? "image/png,image/jpeg,image/webp,image/gif" : ".pdf,.txt,.md,.csv,.json";
  input.dataset.kind = button.dataset.inboxKind || "file";
  input.value = "";
  input.click();
});

qs("[data-inbox-file]")?.addEventListener("change", () => {
  const input = qs<HTMLInputElement>("[data-inbox-file]");
  const file = input?.files?.[0];
  const parts = selectedParts();
  if (!file || !parts) return;
  if (file.size > 1_500_000) {
    toast("单份附件不能超过 1.5 MB", "warn");
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    void kernelApi<{ id: string; name: string; kind: InboxFile["kind"] }>("/portal/files", {
      method: "POST",
      body: JSON.stringify({
        name: file.name,
        data: String(reader.result || ""),
        customerId: parts.customerId,
      }),
    })
      .then((saved) => {
        pendingFile = { id: saved.id, name: saved.name, kind: saved.kind };
        paintPending();
      })
      .catch((error) => toast((error as Error).message, "bad"));
  };
  reader.readAsDataURL(file);
});

qs("[data-inbox-form]")?.addEventListener("submit", (event) => {
  event.preventDefault();
  const parts = selectedParts();
  const input = qs<HTMLTextAreaElement>("[data-inbox-input]");
  const text = input?.value.trim() ?? "";
  if (!parts || (!text && !pendingFile)) return;
  const files = pendingFile ? [pendingFile] : [];
  void kernelApi(`/cs/inbox/${encodeURIComponent(parts.customerId)}/reply?channel=${encodeURIComponent(parts.channel)}`, {
    method: "POST",
    body: JSON.stringify({ text, channel: parts.channel, files }),
  })
    .then(async () => {
      if (input) input.value = "";
      clearPending();
      toast("已发给客户。没有写进你和助手的对话。");
      await loadList();
    })
    .catch((error) => toast((error as Error).message, "bad"));
});

window.setInterval(() => {
  const panel = document.querySelector<HTMLElement>('[data-desk-panel="customers"]');
  if (!panel || panel.hidden) return;
  void loadList().catch(() => undefined);
}, 4000);

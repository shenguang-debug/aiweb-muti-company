import { renderMarkdown } from "../lib/markdown";
import { esc, qs, toast } from "../lib/ui";

type LibraryDoc = { id: string; title: string; text: string };
type Hit = { sourceId: string; title: string; excerpt: string; score: number; scope: string; sourceKind: string };
type Answer = {
  banner: string;
  mode: string;
  modelId: string;
  note: string;
  answer: string;
  hits: Hit[];
};

async function readJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { credentials: "include", ...init });
  const body = (await response.json().catch(() => null)) as { message?: string; error?: string } | null;
  if (!response.ok) throw new Error(body?.message || body?.error || "请求没有完成");
  return body as T;
}

let library: LibraryDoc[] = [];
let renderToken = 0;

function stopLibrary() {
  renderToken += 1;
  const box = qs<HTMLElement>("[data-query-library]");
  if (box) box.replaceChildren();
}

function paintLibrary(question = "") {
  const box = qs<HTMLElement>("[data-query-library]");
  const count = qs<HTMLElement>("[data-query-count]");
  if (!box) return;
  const token = ++renderToken;
  const asked = question.trim();
  const matched = new Set(
    asked ? library.filter((doc) => doc.title.includes(asked) || doc.text.includes(asked)).map((doc) => doc.id) : [],
  );
  if (count) {
    count.textContent = library.length
      ? asked
        ? `知识库 ${library.length} 篇，对上 ${matched.size} 篇`
        : `知识库 ${library.length} 篇`
      : "";
  }
  const ordered = asked
    ? [...library.filter((doc) => matched.has(doc.id)), ...library.filter((doc) => !matched.has(doc.id))]
    : library;
  if (!ordered.length) {
    box.innerHTML = `<div class="empty"><b>知识库还是空的</b><span>向量库里没有文档。</span></div>`;
    return;
  }
  box.innerHTML = ordered
    .map(
      (doc) => `<article class="handoff-card query-doc${matched.has(doc.id) ? " on" : ""}">
        <h2 class="query-title">${esc(doc.title)}</h2>
        <div class="md" hidden></div>
      </article>`,
    )
    .join("");
  const slots = [...box.querySelectorAll<HTMLElement>(".query-doc")];
  let index = 0;
  const step = () => {
    if (token !== renderToken) return;
    const started = performance.now();
    while (index < slots.length && performance.now() - started < 12) {
      const slot = slots[index];
      const body = slot.querySelector<HTMLElement>(".md");
      const title = slot.querySelector(".query-title");
      if (body) {
        body.innerHTML = renderMarkdown(ordered[index]?.text || "");
        body.hidden = false;
      }
      title?.remove();
      index += 1;
    }
    if (index < slots.length) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

async function loadLibrary() {
  const data = await readJson<{ banner: string; docs: LibraryDoc[] }>("/api/retrieval/library");
  const banner = qs<HTMLElement>("[data-query-banner]");
  if (banner && data.banner) banner.textContent = data.banner;
  library = data.docs ?? [];
  const question = qs<HTMLTextAreaElement>("[data-query-form] textarea[name=question]")?.value ?? "";
  paintLibrary(question);
}

async function runQuery(question: string) {
  const banner = qs<HTMLElement>("[data-query-banner]");
  const note = qs<HTMLElement>("[data-query-note]");
  const answer = qs<HTMLElement>("[data-query-answer]");
  const hits = qs<HTMLElement>("[data-query-hits]");
  if (!answer || !hits) return;
  const data = await readJson<Answer>("/api/retrieval/query", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ question }),
  });
  if (banner) banner.textContent = data.banner;
  paintLibrary(question);
  if (note) note.textContent = `${data.mode === "vector" ? "向量排序" : "关键词回落"} · ${data.modelId} · ${data.note}`;
  answer.innerHTML = `<article class="handoff-card"><header><b>回答</b></header><div class="md">${renderMarkdown(data.answer)}</div></article>`;
  hits.innerHTML = data.hits.length
    ? data.hits
        .map(
          (row) => `<article class="handoff-card">
            <header><b>${esc(row.title)}</b> · ${esc(row.scope)} · ${row.score.toFixed(3)}</header>
            <p>${esc(row.excerpt)}</p>
            ${
              row.sourceKind === "memory"
                ? `<form class="stack promote-form" data-promote="${esc(row.sourceId)}">
              <label class="field"><span>提交公司索引</span><input class="input" name="reason" maxlength="200" required placeholder="说明为什么需要管理员批准共享" /></label>
              <button class="btn sm" type="submit">发给管理员</button>
            </form>`
                : ""
            }
          </article>`,
        )
        .join("")
    : `<div class="empty"><b>没有相近摘录</b><span>授权范围内未命中，或问题与现有内容差异较大。</span></div>`;
}

function openQuery() {
  void (async () => {
    try {
      await loadLibrary();
      const q = qs<HTMLTextAreaElement>("[data-query-form] textarea[name=question]");
      if (q?.value.trim()) await runQuery(q.value.trim());
    } catch (error) {
      toast((error as Error).message, "bad");
    }
  })();
}

qs("[data-query-form]")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const question = String(new FormData(event.target as HTMLFormElement).get("question") || "").trim();
  if (!question) return;
  try {
    await runQuery(question);
  } catch (error) {
    toast((error as Error).message, "bad");
  }
});

qs("[data-query-hits]")?.addEventListener("submit", async (event) => {
  const form = (event.target as HTMLElement).closest<HTMLFormElement>(".promote-form");
  if (!form) return;
  event.preventDefault();
  const memoryId = form.dataset.promote || "";
  const reason = String(new FormData(form).get("reason") || "").trim();
  if (!memoryId || !reason) return;
  try {
    await readJson("/api/retrieval/promote", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ memoryId, reason }),
    });
    toast("已提交。管理员批准前不会进入公司索引。");
    form.reset();
  } catch (error) {
    toast((error as Error).message, "bad");
  }
});

document.addEventListener("desk-query-stop", stopLibrary);
document.addEventListener("desk-query", openQuery);
window.addEventListener("pagehide", stopLibrary);
if (!document.querySelector<HTMLElement>('[data-desk-panel="query"]')?.hidden) openQuery();
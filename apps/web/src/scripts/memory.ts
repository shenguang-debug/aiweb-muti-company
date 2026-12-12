import { esc, qs, toast } from "../lib/ui";

type MemoryRow = { id: string; key: string; content: string; version: number; origin: string; createdAt: string };
type Catalog = {
  plugins: Array<{ key: string; version: string; enabled: boolean }>;
  skills: Array<{ name: string; description: string; status: string }>;
  connectors: Array<{ code: string; name: string; status: string }>;
  rules: Array<{ name: string; description: string }>;
};
type Baseline = { bind: string; fallback: string; retrieval: string; gates: string[] };

async function readJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { credentials: "include", ...init });
  const body = (await response.json().catch(() => null)) as { message?: string; error?: string } | null;
  if (!response.ok) throw new Error(body?.message || body?.error || "请求没有完成");
  return body as T;
}

async function refresh(query = "") {
  const list = qs<HTMLElement>("[data-memory-list]");
  const banner = qs<HTMLElement>("[data-memory-banner]");
  if (!list) return;
  const data = await readJson<{ banner: string; results: MemoryRow[] }>(`/api/memory?q=${encodeURIComponent(query)}`);
  if (banner) banner.textContent = data.banner;
  list.innerHTML = data.results.length
    ? data.results
        .map(
          (row) => `<article class="mem-card">
            <header><b>${esc(row.key)}</b><span>第 ${row.version} 版</span></header>
            <p>${esc(row.content)}</p>
            <footer><span>${esc(row.origin)} · ${esc(row.createdAt)}</span><button class="btn sm ghost" type="button" data-memory-withdraw="${esc(row.id)}">撤回</button></footer>
          </article>`,
        )
        .join("")
    : `<div class="empty"><b>没有可检索的记忆</b><span>只显示本部门仍有效的版本。</span></div>`;
}

async function loadCatalog() {
  const host = qs<HTMLElement>("[data-catalog]");
  const baseline = qs<HTMLElement>("[data-baseline]");
  if (!host) return;
  const [catalog, line] = await Promise.all([readJson<Catalog>("/api/catalog"), readJson<Baseline>("/api/baseline")]);
  const plugins = catalog.plugins.map((row) => `${row.key} ${row.enabled ? "开" : "关"}`).join("、");
  const skills = catalog.skills.map((row) => row.name).join("、");
  const connectors = catalog.connectors.length ? catalog.connectors.map((row) => `${row.name} ${row.status}`).join("、") : "还没有登记连接器";
  const rules = catalog.rules.map((row) => row.description).join(" ");
  host.innerHTML = `<dl class="catalog">
    <div><dt>固定插件</dt><dd>${esc(plugins)}</dd></div>
    <div><dt>Skill</dt><dd>${esc(skills)}</dd></div>
    <div><dt>MCP</dt><dd>${esc(connectors)}。网关不向外连接。</dd></div>
    <div><dt>规则</dt><dd>${esc(rules)}</dd></div>
  </dl>`;
  if (baseline) baseline.textContent = `运行只绑定 ${line.bind}。${line.fallback} 人工门闩：${line.gates.join("、")}。${line.retrieval}`;
}

qs("[data-memory-form]")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target as HTMLFormElement;
  const data = new FormData(form);
  try {
    await readJson("/api/memory", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ key: String(data.get("key") || ""), content: String(data.get("content") || "") }),
    });
    form.reset();
    toast("已保存。旧版本还在，检索只看当前这一版。");
    await refresh();
  } catch (error) {
    toast((error as Error).message, "bad");
  }
});

qs("[data-memory-search]")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const q = String(new FormData(event.target as HTMLFormElement).get("q") || "");
  try {
    await refresh(q);
  } catch (error) {
    toast((error as Error).message, "bad");
  }
});

qs("[data-memory-list]")?.addEventListener("click", async (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-memory-withdraw]");
  if (!button) return;
  try {
    await readJson(`/api/memory/${button.dataset.memoryWithdraw}/withdraw`, { method: "POST" });
    toast("已撤回。历史版本还留着，检索不再返回它。");
    await refresh();
  } catch (error) {
    toast((error as Error).message, "bad");
  }
});

function openMemory() {
  void refresh().catch((error) => toast((error as Error).message, "bad"));
  void loadCatalog().catch((error) => toast((error as Error).message, "bad"));
}

document.addEventListener("desk-memory", openMemory);
if (!document.querySelector<HTMLElement>("[data-desk-panel=memory]")?.hidden) openMemory();

import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { recordAudit } from "./audit.ts";
import { KERNEL_BRIDGE, MEMORY_BANNER, kernelDepartmentId, setPluginEnabled } from "./catalog.ts";
import { sha256 } from "./crypto.ts";
import { all, get, run } from "./db.ts";
import { AppError } from "./errors.ts";
import { listSandbox, saveSandbox } from "./file-mirror.ts";
import { USER } from "./fixtures.ts";
import { findRepoRoot } from "./root.ts";
import { embed } from "./vectors.ts";
import { loadUserActor } from "./authz.ts";

export const DEPT_CODES = ["cs", "finance", "procurement", "manufacturing", "delivery"] as const;
export type DeptCode = (typeof DEPT_CODES)[number];

const PLUGIN_KEYS = ["text", "image", "pdf", "office", "data", "cad"] as const;
const IT_BOX = "a1000000-0000-4000-8000-000000000001";

export type OpsCaller = { owner: boolean; dept: string; label: string; userId: string };

type AuditRow = { occurred_at: string; action: string; metadata_redacted: string };

function assertDept(code: string): DeptCode {
  if ((DEPT_CODES as readonly string[]).includes(code)) return code as DeptCode;
  throw new AppError(400, "invalid_field", "部门只能是客服、财务、采购、制造或交付。");
}

function assertOwner(caller: OpsCaller): void {
  if (!caller.owner) throw new AppError(403, "admin_only", "这一步只由管理员做。");
}

export function assertMcpUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new AppError(400, "mcp_url", "地址无法识别。");
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new AppError(400, "mcp_url", "地址里不能带账号、参数或片段。");
  }
  const loopback = url.hostname === "127.0.0.1" || url.hostname === "::1" || url.hostname === "[::1]";
  if (url.protocol === "http:" && loopback) return url;
  if (url.protocol === "https:") return url;
  throw new AppError(400, "mcp_url", "外联只允许 https，或本机 127.0.0.1 与 ::1。");
}

function meta(row: AuditRow): Record<string, unknown> {
  try {
    const parsed = JSON.parse(row.metadata_redacted) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function listOps(db: DatabaseSync, caller: OpsCaller): {
  logs: Array<{ at: string; action: string; message: string; dept: string }>;
  feedback: Array<{ at: string; title: string; detail: string; dept: string }>;
} {
  const rows = all<AuditRow>(
    db,
    `SELECT occurred_at, action, metadata_redacted FROM audit_events
     WHERE action IN ('feedback.report', 'memory.merge', 'plugin.publish', 'plugin.sandbox', 'mcp.register', 'mcp.dial', 'workflow.final', 'workflow.judge')
     ORDER BY occurred_at DESC LIMIT 400`,
  );
  const visible = rows.filter((row) => {
    if (caller.owner) return true;
    return String(meta(row).dept ?? "") === caller.dept;
  });
  const logs = visible.map((row) => {
    const data = meta(row);
    return {
      at: row.occurred_at,
      action: row.action,
      dept: String(data.dept ?? ""),
      message: String(data.message ?? data.title ?? row.action),
    };
  });
  const feedback = visible
    .filter((row) => row.action === "feedback.report")
    .map((row) => {
      const data = meta(row);
      return { at: row.occurred_at, title: String(data.title ?? ""), detail: String(data.detail ?? ""), dept: String(data.dept ?? "") };
    });
  return { logs, feedback };
}

export function submitFeedback(db: DatabaseSync, caller: OpsCaller, title: string, detail: string): { id: string } {
  const name = title.trim();
  const body = detail.trim();
  if (name.length < 2 || name.length > 80) throw new AppError(400, "invalid_field", "标题用几个字写清问题。");
  if (body.length < 4 || body.length > 400) throw new AppError(400, "invalid_field", "说明写具体一点，不超过一段。");
  const dept = caller.dept || (caller.owner ? "admin" : "");
  if (!dept) throw new AppError(403, "memory_scope", "反馈要挂在部门上。");
  const id = recordAudit(db, {
    actorType: "user",
    actorUserId: caller.userId,
    action: "feedback.report",
    resourceType: "audit_event",
    decision: "completed",
    metadata: { dept, title: name, detail: body, message: `${name}：${body}`, installs: false, to: "it" },
  });
  return { id };
}

export function mergeDepartmentMemory(db: DatabaseSync, caller: OpsCaller, deptCode: string, repoRoot = findRepoRoot()): { count: number; file: string } {
  assertOwner(caller);
  const code = assertDept(deptCode);
  const departmentId = kernelDepartmentId(code);
  if (!departmentId) throw new AppError(400, "invalid_field", "这个部门没有知识库。");
  const rows = all<{ id: string; memory_key: string; content_text: string }>(
    db,
    `SELECT id, memory_key, content_text FROM agent_memory_entries
     WHERE status = 'active' AND owner_department_id = ?
       AND (expires_at IS NULL OR expires_at > strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
     ORDER BY created_at`,
    departmentId,
  );
  const fileName = `kb_dept_${code}.db`;
  const dir = path.join(repoRoot, "kernel", "var", "vector");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, fileName);
  const vector = new DatabaseSync(file);
  vector.exec(`CREATE TABLE IF NOT EXISTS docs (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    text TEXT NOT NULL,
    vector_json TEXT NOT NULL
  )`);
  const write = vector.prepare(
    `INSERT INTO docs (id, title, text, vector_json) VALUES (?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET title = excluded.title, text = excluded.text, vector_json = excluded.vector_json`,
  );
  for (const row of rows) {
    const text = `${MEMORY_BANNER}\n${row.content_text}`;
    write.run(row.id, row.memory_key, text, JSON.stringify(embed(`${row.memory_key}\n${text}`)));
  }
  vector.close();
  recordAudit(db, {
    actorType: "user",
    actorUserId: caller.userId,
    action: "memory.merge",
    resourceType: "knowledge_document",
    decision: "completed",
    metadata: { dept: code, count: rows.length, message: `已把${code}的 ${rows.length} 条部门记忆合并进该部门知识库`, model: "local-ngram-v1" },
  });
  return { count: rows.length, file: fileName };
}

const DEPT_LABEL: Record<DeptCode, string> = {
  cs: "客服",
  finance: "财务",
  procurement: "采购",
  manufacturing: "制造",
  delivery: "交付",
};

export type MemoryLibrary = { id: string; name: string };
export type MemoryImportance = "重要" | "不重要" | "未判断";

export type MemoryReviewItem = {
  id: string;
  key: string;
  content: string;
  importance: MemoryImportance;
  category: string;
  knowledgeId: string;
};

const KERNEL_ORIGIN = "http://127.0.0.1:4316";

export function parseMemoryJudgment(
  reply: string,
  ids: readonly string[],
  libraries: readonly MemoryLibrary[],
): Map<string, { importance: "重要" | "不重要"; category: string; knowledgeId: string }> {
  const known = new Set(ids);
  const byName = new Map(libraries.filter((item) => item.name.trim()).map((item) => [item.name.trim(), item.id]));
  const byId = new Set(libraries.map((item) => item.id));
  const found = new Map<string, { importance: "重要" | "不重要"; category: string; knowledgeId: string }>();
  for (const rawLine of reply.split(/\r?\n/)) {
    const parts = rawLine.trim().split(/\t|\|/).map((part) => part.trim()).filter(Boolean);
    if (parts.length < 2) continue;
    const id = parts[0] ?? "";
    if (!known.has(id) || found.has(id)) continue;
    const importance = parts[1] === "重要" || parts[1] === "不重要" ? parts[1] : null;
    if (!importance) continue;
    const label = (parts[2] ?? "").replace(/\s+/g, " ").slice(0, 16);
    const knowledgeId = byName.get(label) || (byId.has(label) ? label : "");
    const named = libraries.find((item) => item.id === knowledgeId)?.name ?? "";
    const category = knowledgeId ? named : label === "未分类" ? "" : label;
    found.set(id, { importance, category, knowledgeId });
  }
  return found;
}

function readLibraries(raw: unknown): MemoryLibrary[] {
  if (!Array.isArray(raw)) return [];
  const libraries: MemoryLibrary[] = [];
  for (const item of raw.slice(0, 40)) {
    if (!item || typeof item !== "object") continue;
    const id = String((item as { id?: unknown }).id ?? "").trim();
    const name = String((item as { name?: unknown }).name ?? "").trim().slice(0, 40);
    if (!/^[A-Za-z0-9_-]{2,64}$/.test(id) || !name) continue;
    libraries.push({ id, name });
  }
  return libraries;
}

function activeMemories(db: DatabaseSync, departmentId: string): Array<{ id: string; memory_key: string; content_text: string }> {
  return all<{ id: string; memory_key: string; content_text: string }>(
    db,
    `SELECT id, memory_key, content_text FROM agent_memory_entries
     WHERE status = 'active' AND owner_department_id = ?
       AND (expires_at IS NULL OR expires_at > strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
     ORDER BY created_at DESC LIMIT 30`,
    departmentId,
  );
}

export async function reviewDepartmentMemory(
  db: DatabaseSync,
  caller: OpsCaller,
  deptCode: string,
  librariesRaw: unknown,
  cookie: string,
): Promise<{ dept: string; modelUsed: boolean; note: string; items: MemoryReviewItem[] }> {
  assertOwner(caller);
  const code = assertDept(deptCode);
  const departmentId = kernelDepartmentId(code);
  if (!departmentId) throw new AppError(400, "invalid_field", "这个部门没有记忆范围。");
  const libraries = readLibraries(librariesRaw);
  const rows = activeMemories(db, departmentId).reverse();
  if (!rows.length) {
    return { dept: code, modelUsed: false, note: "这个部门没有可筛选的记忆。", items: [] };
  }
  const names = libraries.map((item) => item.name).join("、");
  const prompt = [
    "你在帮管理员筛选部门记忆，准备写入知识库。只根据下面原文判断。",
    "不要补充产品参数、价格、成本、报价或验收标准。",
    "每一条只输出一行，用制表符分开：记忆ID、重要或不重要、分类。",
    names ? `分类尽量用这些知识库的名称：${names}。对不上就写未分类。` : "分类写未分类。",
    "不要输出别的说明。",
    "",
    ...rows.map((row) => `${row.id}\t${row.memory_key}\t${row.content_text.replace(/\s+/g, " ").slice(0, 160)}`),
  ].join("\n");
  let modelUsed = false;
  let answer = "";
  let note = "部门 Agent 没有返回，条目保持未判断。";
  if (cookie.includes("ma_sid=")) {
    try {
      const response = await fetch(`${KERNEL_ORIGIN}/api/v1/studio/agents/${code}/chat`, {
        method: "POST",
        headers: { "content-type": "application/json", cookie },
        body: JSON.stringify({ message: prompt }),
        signal: AbortSignal.timeout(25000),
      });
      const payload = (await response.json().catch(() => null)) as { answer?: string; provider?: { used?: boolean } } | null;
      if (response.ok && payload?.provider?.used) {
        modelUsed = true;
        answer = String(payload.answer ?? "");
        note = "模型已按条目给出初判。未出现在回复里的条目保持未判断。";
      } else if (response.ok) {
        note = "部门 Agent 这次没有调用模型。条目保持未判断，请管理员自己筛。";
      }
    } catch {
      note = "部门 Agent 没有返回，条目保持未判断。";
    }
  }
  const judged = modelUsed ? parseMemoryJudgment(answer, rows.map((row) => row.id), libraries) : new Map();
  if (modelUsed && judged.size === 0) note = "模型有回复，但没有按条目给出可解析的判断。条目保持未判断。";
  const items = rows.map((row) => {
    const hit = judged.get(row.id);
    return {
      id: row.id,
      key: row.memory_key,
      content: row.content_text,
      importance: hit?.importance ?? "未判断",
      category: hit?.category ?? "",
      knowledgeId: hit?.knowledgeId ?? "",
    };
  });
  return { dept: code, modelUsed, note, items };
}

type ScreenGroup = { knowledgeId: string; rows: Array<{ id: string; category: string }> };

function readScreen(raw: unknown): ScreenGroup[] {
  if (!Array.isArray(raw) || !raw.length) throw new AppError(400, "invalid_field", "先勾选要留下的记忆。");
  const groups: ScreenGroup[] = [];
  let count = 0;
  for (const item of raw.slice(0, 8)) {
    if (!item || typeof item !== "object") continue;
    const knowledgeId = String((item as { knowledgeId?: unknown }).knowledgeId ?? "").trim();
    if (!/^[A-Za-z0-9_-]{2,64}$/.test(knowledgeId)) throw new AppError(400, "invalid_field", "要指定已有的知识库。");
    const picked = (item as { items?: unknown }).items;
    if (!Array.isArray(picked)) continue;
    const rows: Array<{ id: string; category: string }> = [];
    for (const row of picked) {
      if (!row || typeof row !== "object") continue;
      const id = String((row as { id?: unknown }).id ?? "");
      if (!/^[0-9a-f-]{36}$/i.test(id)) continue;
      const category = String((row as { category?: unknown }).category ?? "").trim().replace(/\s+/g, " ").slice(0, 16);
      rows.push({ id, category: /^[\p{L}\p{N}· ]{1,16}$/u.test(category) ? category : "" });
      count += 1;
      if (count > 30) break;
    }
    if (rows.length) groups.push({ knowledgeId, rows });
  }
  if (!groups.length) throw new AppError(400, "invalid_field", "先勾选要留下的记忆。");
  return groups;
}

export async function applyMemoryScreen(
  db: DatabaseSync,
  caller: OpsCaller,
  deptCode: string,
  groupsRaw: unknown,
  cookie: string,
  maxCharsRaw: unknown,
  overlapRaw: unknown,
): Promise<{ written: Array<{ knowledgeId: string; count: number; chunks: number; source: string; title: string }> }> {
  assertOwner(caller);
  if (!cookie.includes("ma_sid=")) throw new AppError(401, "unauthenticated", "需要管理员登录。");
  const code = assertDept(deptCode);
  const departmentId = kernelDepartmentId(code);
  if (!departmentId) throw new AppError(400, "invalid_field", "这个部门没有记忆范围。");
  const maxChars = Math.min(4000, Math.max(120, Number(maxCharsRaw) || 600));
  const overlap = Math.min(400, Math.max(0, Number(overlapRaw) || 80));
  const written: Array<{ knowledgeId: string; count: number; chunks: number; source: string; title: string }> = [];
  for (const group of readScreen(groupsRaw)) {
    const ids = group.rows.map((row) => row.id);
    const marks = ids.map(() => "?").join(", ");
    const stored = all<{ id: string; memory_key: string; content_text: string }>(
      db,
      `SELECT id, memory_key, content_text FROM agent_memory_entries
       WHERE status = 'active' AND owner_department_id = ? AND id IN (${marks})`,
      departmentId,
      ...ids,
    );
    if (!stored.length) continue;
    const categoryOf = new Map(group.rows.map((row) => [row.id, row.category]));
    const body = stored
      .map((row) => {
        const category = categoryOf.get(row.id);
        return `【${row.memory_key}】${category ? `\n分类：${category}` : ""}\n${row.content_text}`;
      })
      .join("\n\n");
    const text = `${MEMORY_BANNER}\n\n${body}`;
    if (text.length > 12000) throw new AppError(400, "invalid_field", "一次写入太长，请少勾几条。");
    const title = `部门记忆·${DEPT_LABEL[code]}`;
    const response = await fetch(`${KERNEL_ORIGIN}/api/v1/studio/knowledge/${encodeURIComponent(group.knowledgeId)}/ingest`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify({ title, text, maxChars, overlap, allowFallback: true }),
      signal: AbortSignal.timeout(60000),
    });
    const payload = (await response.json().catch(() => null)) as { message?: string; result?: { chunks?: number; source?: string } } | null;
    if (!response.ok) {
      throw new AppError(response.status === 404 ? 404 : 422, "ingest_failed", payload?.message || "知识库没有收下这些记忆。");
    }
    written.push({
      knowledgeId: group.knowledgeId,
      count: stored.length,
      chunks: Number(payload?.result?.chunks ?? 0),
      source: String(payload?.result?.source ?? ""),
      title,
    });
  }
  if (!written.length) throw new AppError(400, "invalid_field", "勾选的记忆已经不在这个部门里。");
  const count = written.reduce((sum, item) => sum + item.count, 0);
  recordAudit(db, {
    actorType: "user",
    actorUserId: caller.userId,
    action: "memory.merge",
    resourceType: "knowledge_document",
    decision: "completed",
    metadata: { dept: code, count, message: `已把${DEPT_LABEL[code]}筛过的 ${count} 条记忆切片写入知识库`, model: "studio-ingest" },
  });
  return { written };
}

const IT_COPY = /^it-(cs|finance|procurement|manufacturing|delivery)-(text|image|pdf|office|data|cad)\.txt$/;

export type SandboxCopy = {
  dept: string;
  plugin: string;
  engine: string;
  network: "none" | "local";
  scope: string;
  copy: string;
  executed: false;
  published: false;
};

function pluginScope(db: DatabaseSync, pluginKey: string): string {
  const row = get<{ capability_scope: string }>(db, "SELECT capability_scope FROM fixed_plugin_settings WHERE plugin_key = ?", pluginKey);
  if (!row) throw new AppError(404, "plugin_list_absent", "不在既有固定插件清单里。不能补造。");
  try {
    const parsed = JSON.parse(row.capability_scope) as unknown;
    if (Array.isArray(parsed) && parsed.length && parsed.every((item) => typeof item === "string" && item.trim())) {
      return parsed.map((item) => String(item).trim()).join("、");
    }
  } catch {
    /* 清单里的范围不是数组时，只回插件代号。 */
  }
  return pluginKey;
}

export function sandboxRoster(copies: SandboxCopy[]): string {
  if (!copies.length) {
    return "【当前 IT 沙盒名单】\n查询成功，结果为空。沙盒里没有有效副本。插件没有执行，也没有上传到主机。";
  }
  const lines = copies.map(
    (copy) =>
      `- ${copy.copy} · 部门 ${copy.dept} · 插件 ${copy.plugin} · ${copy.scope} · ${copy.network === "none" ? "容器写入，网络断开" : "本机脚本写入"} · 未执行 · 未上传`,
  );
  return `【当前 IT 沙盒名单】\n${lines.join("\n")}\n只讨论这份名单。插件没有执行，也没有上传到主机。`;
}

export function listPluginSandbox(db: DatabaseSync, caller: OpsCaller, dataRoot: string): { copies: SandboxCopy[] } {
  assertOwner(caller);
  const best = new Map<string, SandboxCopy & { at: number }>();
  for (const file of listSandbox(dataRoot, IT_BOX)) {
    const match = IT_COPY.exec(file.name);
    const last = file.versions.at(-1);
    if (!match || file.folder !== "user" || !last) continue;
    const plugin = match[2] ?? "";
    const prev = best.get(plugin);
    if (prev && last.at <= prev.at) continue;
    best.set(plugin, {
      dept: match[1] ?? "",
      plugin,
      engine: last.engine,
      network: last.engine === "docker" ? "none" : "local",
      scope: pluginScope(db, plugin),
      copy: file.name,
      executed: false,
      published: false,
      at: last.at,
    });
  }
  return { copies: [...best.values()].map(({ at: _at, ...copy }) => copy) };
}

export async function testPluginSandbox(db: DatabaseSync, caller: OpsCaller, dataRoot: string, deptCode: string, pluginKey: string): Promise<SandboxCopy> {
  assertOwner(caller);
  const code = assertDept(deptCode);
  if (!(PLUGIN_KEYS as readonly string[]).includes(pluginKey)) {
    throw new AppError(404, "plugin_list_absent", "不在既有固定插件清单里。不能补造。");
  }
  const scope = pluginScope(db, pluginKey);
  const saved = await saveSandbox(dataRoot, {
    box: IT_BOX,
    folder: "user",
    name: `it-${code}-${pluginKey}.txt`,
    orderId: "",
    sourceName: "",
    text: `IT 沙盒\n部门 ${code}\n插件 ${pluginKey}\n能力 ${scope}\n这份副本只写在 IT 沙盒里。插件没有执行，也没有上传到主机。\n`,
  });
  const landed = listSandbox(dataRoot, IT_BOX).find((file) => file.id === saved.file.id);
  const text = landed?.versions.at(-1)?.text ?? "";
  if (!landed || landed.name !== `it-${code}-${pluginKey}.txt` || !text.includes(pluginKey) || !text.includes("没有执行")) {
    throw new AppError(422, "sandbox_copy", "副本没有留在 IT 沙盒里。");
  }
  recordAudit(db, {
    actorType: "user",
    actorUserId: caller.userId,
    action: "plugin.sandbox",
    resourceType: "fixed_plugin",
    decision: "completed",
    metadata: {
      dept: code,
      plugin: pluginKey,
      engine: saved.engine,
      executed: false,
      published: false,
      message: `${pluginKey} 的副本写在 ${code} 的 IT 沙盒（${saved.engine}）。插件没有执行，也没有上传。`,
    },
  });
  return {
    engine: saved.engine,
    network: saved.engine === "docker" ? "none" : "local",
    plugin: pluginKey,
    dept: code,
    scope,
    copy: landed.name,
    executed: false,
    published: false,
  };
}

export function publishPlugin(db: DatabaseSync, caller: OpsCaller, pluginKey: string): { key: string; enabled: boolean } {
  assertOwner(caller);
  if (!(PLUGIN_KEYS as readonly string[]).includes(pluginKey)) {
    throw new AppError(404, "plugin_list_absent", "不在既有固定插件清单里。不能补造。");
  }
  const actor = loadUserActor(db, USER.super);
  if (!actor) throw new AppError(403, "admin_only", "管理员身份没有就绪。");
  const result = setPluginEnabled(db, actor, pluginKey, true);
  recordAudit(db, {
    actorType: "user",
    actorUserId: caller.userId,
    action: "plugin.publish",
    resourceType: "fixed_plugin",
    decision: "completed",
    metadata: { dept: "it", plugin: pluginKey, message: `${pluginKey} 已上传到主机，部门直接读主机清单` },
  });
  return result;
}

export function registerMcp(db: DatabaseSync, caller: OpsCaller, code: string, name: string, rawUrl: string): { code: string; url: string } {
  assertOwner(caller);
  if (!/^[a-z0-9-]{2,40}$/.test(code)) throw new AppError(400, "invalid_field", "连接器代号用小写字母、数字或短横线。");
  const title = name.trim();
  if (title.length < 2 || title.length > 40) throw new AppError(400, "invalid_field", "连接器要有名字。");
  const url = assertMcpUrl(rawUrl);
  const config = JSON.stringify({ url: url.toString() });
  const digest = sha256(config);
  const existing = get<{ id: string }>(db, "SELECT id FROM mcp_connectors WHERE code = ? AND version = '1'", code);
  if (existing) {
    run(
      db,
      `UPDATE mcp_connectors
       SET name = ?, description = ?, config_text = ?, content_digest = ?, status = 'enabled', updated_by = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
       WHERE id = ?`,
      title,
      "只按登记地址外联。模型不能改地址。",
      config,
      digest,
      USER.super,
      existing.id,
    );
  } else {
    run(
      db,
      `INSERT INTO mcp_connectors (
        id, code, version, name, description, config_classification, config_text, permission_scopes, content_digest, status, created_by, updated_by
      ) VALUES (?, ?, '1', ?, ?, 'internal', ?, '[]', ?, 'enabled', ?, ?)`,
      randomUUID(),
      code,
      title,
      "只按登记地址外联。模型不能改地址。",
      config,
      digest,
      USER.super,
      USER.super,
    );
  }
  recordAudit(db, {
    actorType: "user",
    actorUserId: caller.userId,
    action: "mcp.register",
    resourceType: "tool",
    decision: "completed",
    metadata: { dept: "it", code, message: `已登记 MCP ${code}，地址不写进日志` },
  });
  return { code, url: url.origin };
}

export async function dialMcp(db: DatabaseSync, caller: OpsCaller, code: string): Promise<{ code: string; status: number; excerpt: string }> {
  assertOwner(caller);
  const row = get<{ config_text: string | null; status: string }>(
    db,
    "SELECT config_text, status FROM mcp_connectors WHERE code = ? ORDER BY version DESC LIMIT 1",
    code,
  );
  if (!row || row.status !== "enabled" || !row.config_text) {
    throw new AppError(404, "mcp_not_registered", "这个连接器没有启用的登记地址。");
  }
  let stored = "";
  try {
    stored = String((JSON.parse(row.config_text) as { url?: string }).url ?? "");
  } catch {
    stored = "";
  }
  const url = assertMcpUrl(stored);
  let status = 0;
  let excerpt = "";
  try {
    const response = await fetch(url, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(3000),
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "qingpai", version: "1" } } }),
    });
    status = response.status;
    excerpt = (await response.text()).slice(0, 180);
  } catch (error) {
    status = 0;
    excerpt = error instanceof Error ? error.name : "失败";
  }
  recordAudit(db, {
    actorType: "user",
    actorUserId: caller.userId,
    action: "mcp.dial",
    resourceType: "tool",
    decision: status >= 200 && status < 300 ? "completed" : "failed",
    metadata: { dept: "it", code, status, message: `MCP ${code} 测试返回 ${status || excerpt}` },
  });
  return { code, status, excerpt };
}

export function openFinalRound(db: DatabaseSync, caller: OpsCaller, batch: string, orderId: string, summary: string): { batch: string } {
  if (caller.dept !== "delivery") throw new AppError(403, "workflow_owner", "最后一环节由交付发起，五个部门一起评判。");
  if (!/^[0-9a-f-]{36}$/i.test(batch)) throw new AppError(400, "invalid_field", "评判批次不对。");
  const text = summary.trim();
  if (text.length < 4 || text.length > 500) throw new AppError(400, "invalid_field", "交付说明写清楚再交给各部门评判。");
  recordAudit(db, {
    actorType: "user",
    actorUserId: caller.userId,
    action: "workflow.final",
    resourceType: "workflow_task",
    decision: "completed",
    metadata: { dept: "delivery", batch, orderId, summary: text, message: `交付发起全部门评判 ${orderId || ""}`.trim() },
  });
  return { batch };
}

export function judgeFinal(db: DatabaseSync, caller: OpsCaller, batch: string, decision: string, reason: string): { batch: string; delivered: boolean } {
  const dept = assertDept(caller.dept);
  if (!/^[0-9a-f-]{36}$/i.test(batch)) throw new AppError(400, "invalid_field", "评判批次不对。");
  const opened = get<{ id: string }>(
    db,
    "SELECT id FROM audit_events WHERE action = 'workflow.final' AND metadata_redacted LIKE ? LIMIT 1",
    `%"batch":"${batch}"%`,
  );
  if (!opened) throw new AppError(404, "workflow_missing", "还没有这一轮评判。");
  const pass = decision === "accept";
  const note = reason.trim();
  if (!pass && decision !== "return") throw new AppError(400, "invalid_field", "评判只能是通过或不通过。");
  if (!pass && note.length < 4) throw new AppError(400, "invalid_field", "不通过要写明原因。");
  recordAudit(db, {
    actorType: "user",
    actorUserId: caller.userId,
    action: "workflow.judge",
    resourceType: "workflow_task",
    decision: "completed",
    metadata: { dept, batch, decision: pass ? "accept" : "return", reason: note, message: `${dept} ${pass ? "通过" : "不通过"}` },
  });
  return { batch, delivered: roundDelivered(db, batch) };
}

export function listRounds(db: DatabaseSync): {
  rounds: Array<{ batch: string; orderId: string; summary: string; delivered: boolean; judges: Array<{ dept: string; decision: string; reason: string }> }>;
} {
  const rows = all<AuditRow>(
    db,
    `SELECT occurred_at, action, metadata_redacted FROM audit_events
     WHERE action IN ('workflow.final', 'workflow.judge') ORDER BY occurred_at`,
  );
  const rounds = new Map<string, { batch: string; orderId: string; summary: string; judges: Map<string, { dept: string; decision: string; reason: string }> }>();
  for (const row of rows) {
    const data = meta(row);
    const batch = String(data.batch ?? "");
    if (!batch) continue;
    if (row.action === "workflow.final" && !rounds.has(batch)) {
      rounds.set(batch, { batch, orderId: String(data.orderId ?? ""), summary: String(data.summary ?? ""), judges: new Map() });
    }
    if (row.action === "workflow.judge") {
      const round = rounds.get(batch);
      if (!round) continue;
      const dept = String(data.dept ?? "");
      round.judges.set(dept, { dept, decision: String(data.decision ?? ""), reason: String(data.reason ?? "") });
    }
  }
  return {
    rounds: [...rounds.values()].map((round) => ({
      batch: round.batch,
      orderId: round.orderId,
      summary: round.summary,
      delivered: DEPT_CODES.every((code) => round.judges.get(code)?.decision === "accept"),
      judges: DEPT_CODES.map((code) => round.judges.get(code) ?? { dept: code, decision: "", reason: "" }),
    })),
  };
}

function roundDelivered(db: DatabaseSync, batch: string): boolean {
  return listRounds(db).rounds.some((round) => round.batch === batch && round.delivered);
}

export function kernelCaller(owner: boolean, dept: string, label: string): OpsCaller {
  return { owner, dept, label, userId: KERNEL_BRIDGE };
}

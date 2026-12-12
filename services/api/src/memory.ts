import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { recordAudit } from "./audit.ts";
import type { Actor } from "./authz.ts";
import { KERNEL_BRIDGE, MEMORY_BANNER, kernelDepartmentId } from "./catalog.ts";
import { all, get, run, withTransaction } from "./db.ts";
import { AppError } from "./errors.ts";
import { activeVectors, cosine, embed, syncVector } from "./vectors.ts";

const KEY_TEXT = /^[\p{L}\p{N} ._:-]{1,80}$/u;

type MemoryRow = {
  id: string;
  memory_family_id: string;
  version_number: number;
  memory_key: string;
  content_text: string;
  origin_label: string;
  status: string;
  created_at: string;
  owner_department_id: string;
};

export type MemoryView = {
  id: string;
  key: string;
  content: string;
  version: number;
  origin: string;
  status: string;
  createdAt: string;
};

function assertWritable(actor: Actor): void {
  if (actor.agentId || actor.principalClass === "sub_admin" || actor.principalClass === "management_agent") {
    throw new AppError(403, "readonly_class", "只读身份和 Agent 不能写记忆。");
  }
}

function memberships(db: DatabaseSync, userId: string): string[] {
  return all<{ department_id: string }>(
    db,
    "SELECT department_id FROM department_memberships WHERE user_id = ? AND (valid_until IS NULL OR valid_until > strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))",
    userId,
  ).map((row) => row.department_id);
}

function rankMemories(db: DatabaseSync, departments: string[], needle: string, rows: MemoryRow[]): MemoryView[] {
  const byId = new Map(rows.map((row) => [row.id, row]));
  if (!needle) return rows.map(view);
  const probe = embed(needle);
  const scored = new Map<string, number>();
  for (const vector of activeVectors(db)) {
    if (vector.source_kind !== "memory" || !vector.owner_department_id || !departments.includes(vector.owner_department_id)) continue;
    let values: number[] = [];
    try {
      const parsed = JSON.parse(vector.vector_json) as unknown;
      if (Array.isArray(parsed)) values = parsed.map((value) => Number(value));
    } catch {
      continue;
    }
    const score = cosine(probe, values);
    const keyword = vector.title.includes(needle) || vector.excerpt.includes(needle);
    if (score < 0.18 && !keyword) continue;
    scored.set(vector.source_id, keyword ? Math.max(score, 0.5) : score);
    if (!byId.has(vector.source_id)) {
      const row = get<MemoryRow>(
        db,
        `SELECT id, memory_family_id, version_number, memory_key, content_text, origin_label, status, created_at, owner_department_id
         FROM agent_memory_entries WHERE id = ? AND status = 'active'`,
        vector.source_id,
      );
      if (row && departments.includes(row.owner_department_id)) byId.set(row.id, row);
    }
  }
  return [...byId.values()]
    .sort((left, right) => (scored.get(right.id) ?? 0) - (scored.get(left.id) ?? 0))
    .slice(0, 20)
    .map(view);
}

function view(row: MemoryRow): MemoryView {
  return {
    id: row.id,
    key: row.memory_key,
    content: row.content_text,
    version: row.version_number,
    origin: row.origin_label,
    status: row.status,
    createdAt: row.created_at,
  };
}

export function searchMemory(db: DatabaseSync, actor: Actor, query: string): { banner: string; results: MemoryView[] } {
  const departments = memberships(db, actor.userId);
  if (!departments.length) return { banner: MEMORY_BANNER, results: [] };
  const needle = query.trim().slice(0, 80);
  const like = `%${needle.replace(/[%_]/g, "")}%`;
  const marks = departments.map(() => "?").join(", ");
  const rows = all<MemoryRow>(
    db,
    `SELECT id, memory_family_id, version_number, memory_key, content_text, origin_label, status, created_at, owner_department_id
     FROM agent_memory_entries
     WHERE status = 'active'
       AND owner_department_id IN (${marks})
       AND (expires_at IS NULL OR expires_at > strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
       AND (? = '' OR memory_key LIKE ? OR content_text LIKE ?)
     ORDER BY created_at DESC
     LIMIT 20`,
    ...departments,
    needle,
    like,
    like,
  );
  const ranked = rankMemories(db, departments, needle, rows);
  recordAudit(db, {
    actorType: actor.agentId ? "agent" : "user",
    actorUserId: actor.agentId ? null : actor.userId,
    actorAgentId: actor.agentId ?? null,
    action: "memory.search",
    resourceType: "agent_memory",
    decision: "completed",
    metadata: { count: ranked.length },
  });
  return { banner: MEMORY_BANNER, results: ranked };
}

export function searchMemoryForDepartment(db: DatabaseSync, departmentId: string, query: string, origin: string): { banner: string; results: MemoryView[] } {
  const needle = query.trim().slice(0, 80);
  const like = `%${needle.replace(/[%_]/g, "")}%`;
  const rows = all<MemoryRow>(
    db,
    `SELECT id, memory_family_id, version_number, memory_key, content_text, origin_label, status, created_at, owner_department_id
     FROM agent_memory_entries
     WHERE status = 'active' AND owner_department_id = ?
       AND (expires_at IS NULL OR expires_at > strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
       AND (? = '' OR memory_key LIKE ? OR content_text LIKE ?)
     ORDER BY created_at DESC
     LIMIT 20`,
    departmentId,
    needle,
    like,
    like,
  );
  const ranked = rankMemories(db, [departmentId], needle, rows);
  recordAudit(db, {
    actorType: "user",
    actorUserId: KERNEL_BRIDGE,
    action: "memory.search",
    resourceType: "agent_memory",
    decision: "completed",
    metadata: { count: ranked.length, origin },
  });
  return { banner: MEMORY_BANNER, results: ranked };
}

function parseKey(value: unknown): string {
  const key = typeof value === "string" ? value.trim() : "";
  if (!KEY_TEXT.test(key)) throw new AppError(400, "invalid_field", "记忆标题无效");
  return key;
}

function parseContent(value: unknown): string {
  const content = typeof value === "string" ? value.trim() : "";
  if (!content || content.length > 2000) throw new AppError(400, "invalid_field", "记忆内容需要 1 到 2000 字");
  return content;
}

function writeVersion(db: DatabaseSync, input: {
  departmentId: string;
  userId: string;
  origin: string;
  key: string;
  content: string;
}): MemoryView {
  return withTransaction(db, () => {
    const current = get<MemoryRow>(
      db,
      `SELECT id, memory_family_id, version_number, memory_key, content_text, origin_label, status, created_at, owner_department_id
       FROM agent_memory_entries
       WHERE owner_department_id = ? AND memory_key = ? AND status = 'active'
       ORDER BY version_number DESC LIMIT 1`,
      input.departmentId,
      input.key,
    );
    const id = randomUUID();
    const family = current?.memory_family_id ?? randomUUID();
    const version = (current?.version_number ?? 0) + 1;
    if (current) {
      run(db, "UPDATE agent_memory_entries SET status = 'superseded' WHERE id = ?", current.id);
      syncVector(db, {
        sourceKind: "memory",
        sourceId: current.id,
        departmentId: input.departmentId,
        scope: "department",
        title: current.memory_key,
        content: current.content_text,
        active: false,
      });
    }
    run(
      db,
      `INSERT INTO agent_memory_entries (
        id, memory_family_id, version_number, supersedes_entry_id, scope_type, owner_department_id,
        memory_key, content_text, origin_label, created_by_user_id, status
      ) VALUES (?, ?, ?, ?, 'department', ?, ?, ?, ?, ?, 'active')`,
      id,
      family,
      version,
      current?.id ?? null,
      input.departmentId,
      input.key,
      input.content,
      input.origin,
      input.userId,
    );
    recordAudit(db, {
      actorType: "user",
      actorUserId: input.userId,
      action: "memory.created",
      resourceType: "agent_memory",
      resourceId: id,
      decision: "allowed",
      metadata: { version, departmentId: input.departmentId },
    });
    const row = get<MemoryRow>(
      db,
      `SELECT id, memory_family_id, version_number, memory_key, content_text, origin_label, status, created_at, owner_department_id
       FROM agent_memory_entries WHERE id = ?`,
      id,
    );
    if (!row) throw new AppError(500, "memory_missing", "记忆没有写入");
    syncVector(db, {
      sourceKind: "memory",
      sourceId: row.id,
      departmentId: row.owner_department_id,
      scope: "department",
      title: row.memory_key,
      content: row.content_text,
      active: true,
    });
    return view(row);
  });
}

export function createMemory(db: DatabaseSync, actor: Actor, body: Record<string, unknown>): MemoryView {
  assertWritable(actor);
  const key = parseKey(body.key);
  const content = parseContent(body.content);
  const departments = memberships(db, actor.userId);
  const requested = typeof body.departmentId === "string" ? body.departmentId : departments[0];
  if (!requested || !departments.includes(requested)) throw new AppError(403, "memory_scope", "只能写本部门的记忆。");
  const person = get<{ display_name: string }>(db, "SELECT display_name FROM internal_users WHERE id = ?", actor.userId);
  return writeVersion(db, {
    departmentId: requested,
    userId: actor.userId,
    origin: person?.display_name ?? actor.username,
    key,
    content,
  });
}

export function createMemoryForKernel(db: DatabaseSync, deptCode: string, origin: string, body: Record<string, unknown>): MemoryView {
  const departmentId = kernelDepartmentId(deptCode);
  if (!departmentId) throw new AppError(403, "memory_scope", "这个部门没有记忆范围。");
  return writeVersion(db, {
    departmentId,
    userId: KERNEL_BRIDGE,
    origin,
    key: parseKey(body.key),
    content: parseContent(body.content),
  });
}

export function withdrawMemory(db: DatabaseSync, actor: Actor, id: string): MemoryView {
  assertWritable(actor);
  return withdrawIn(db, id, memberships(db, actor.userId), actor.userId, actor.username);
}

export function withdrawMemoryForKernel(db: DatabaseSync, deptCode: string, id: string, origin: string): MemoryView {
  const departmentId = kernelDepartmentId(deptCode);
  if (!departmentId) throw new AppError(403, "memory_scope", "这个部门没有记忆范围。");
  return withdrawIn(db, id, [departmentId], KERNEL_BRIDGE, origin);
}

function withdrawIn(db: DatabaseSync, id: string, departments: string[], userId: string, origin: string): MemoryView {
  if (!departments.length) throw new AppError(403, "memory_scope", "只能撤回本部门的记忆。");
  return withTransaction(db, () => {
    const current = get<MemoryRow>(
      db,
      `SELECT id, memory_family_id, version_number, memory_key, content_text, origin_label, status, created_at, owner_department_id
       FROM agent_memory_entries WHERE id = ?`,
      id,
    );
    if (!current || current.status !== "active" || !departments.includes(current.owner_department_id)) {
      throw new AppError(404, "memory_missing", "没有这条可撤回的记忆。");
    }
    const nextId = randomUUID();
    run(db, "UPDATE agent_memory_entries SET status = 'superseded' WHERE id = ?", current.id);
    syncVector(db, {
      sourceKind: "memory",
      sourceId: current.id,
      departmentId: current.owner_department_id,
      scope: "department",
      title: current.memory_key,
      content: current.content_text,
      active: false,
    });
    syncVector(db, {
      sourceKind: "company",
      sourceId: current.id,
      departmentId: current.owner_department_id,
      scope: "company",
      title: current.memory_key,
      content: current.content_text,
      active: false,
    });
    run(
      db,
      `INSERT INTO agent_memory_entries (
        id, memory_family_id, version_number, supersedes_entry_id, scope_type, owner_department_id,
        memory_key, content_text, origin_label, created_by_user_id, status
      ) VALUES (?, ?, ?, ?, 'department', ?, ?, ?, ?, ?, 'withdrawn')`,
      nextId,
      current.memory_family_id,
      current.version_number + 1,
      current.id,
      current.owner_department_id,
      current.memory_key,
      current.content_text,
      origin,
      userId,
    );
    recordAudit(db, {
      actorType: "user",
      actorUserId: userId,
      action: "memory.withdrawn",
      resourceType: "agent_memory",
      resourceId: nextId,
      decision: "allowed",
      metadata: { version: current.version_number + 1 },
    });
    return {
      id: nextId,
      key: current.memory_key,
      content: current.content_text,
      version: current.version_number + 1,
      origin,
      status: "withdrawn",
      createdAt: current.created_at,
    };
  });
}

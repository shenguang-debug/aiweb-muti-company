import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { recordAudit } from "./audit.ts";
import type { Actor } from "./authz.ts";
import { assertCan, isAction } from "./authz.ts";
import { isoNow } from "./crypto.ts";
import { all, get, run } from "./db.ts";
import { AppError } from "./errors.ts";
import { KERNEL_BRIDGE, kernelDepartmentId } from "./catalog.ts";
import { USER } from "./fixtures.ts";
import { publishCompanyMemory } from "./retrieval.ts";
import { requiredText, requireUuid } from "./validate.ts";

const HIGH_RISK = new Set(["approve", "export", "publish", "decrypt"]);

type RequestRow = {
  id: string;
  kind: string;
  status: string;
  requester_label: string;
  requester_user_id: string | null;
  requester_dept: string | null;
  payload_json: string;
  reason: string;
  decision_note: string | null;
  decided_by_label: string | null;
  decided_at: string | null;
  created_at: string;
};

export type QueueView = {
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

export function listSubjects(db: DatabaseSync): { subjects: Array<{ username: string; displayName: string; principalClass: string }> } {
  const subjects = all<{ username: string; display_name: string; principal_class: string }>(
    db,
    "SELECT username, display_name, principal_class FROM internal_users WHERE status = 'active' AND username != 'kernel-bridge' ORDER BY username",
  ).map((row) => ({ username: row.username, displayName: row.display_name, principalClass: row.principal_class }));
  return { subjects };
}

export function listQueue(db: DatabaseSync, actor: Actor): QueueView {
  assertHuman(actor);
  const canDecide = actor.principalClass === "super_admin" && !actor.agentId;
  const rows = all<RequestRow>(
    db,
    `SELECT id, kind, status, requester_label, requester_user_id, requester_dept, payload_json, reason,
            decision_note, decided_by_label, decided_at, created_at
     FROM approval_requests
     ORDER BY created_at DESC
     LIMIT 80`,
  ).filter((row) => canDecide || row.requester_user_id === actor.userId);
  return {
    canDecide,
    canAdmin: canDecide,
    requests: rows.map((row) => ({ ...present(row), actionable: canDecide && row.status === "pending" })),
  };
}

export function listQueueForKernel(db: DatabaseSync, owner: boolean, label: string, dept: string): QueueView {
  const rows = all<RequestRow>(
    db,
    `SELECT id, kind, status, requester_label, requester_user_id, requester_dept, payload_json, reason,
            decision_note, decided_by_label, decided_at, created_at
     FROM approval_requests
     ORDER BY created_at DESC
     LIMIT 80`,
  ).filter((row) => {
    if (row.kind !== "permission_grant") return owner;
    if (owner) return false;
    const receiver = receiverFor(row.requester_dept || "");
    const mine = row.requester_label === label && row.requester_dept === dept;
    const incoming = receiver.dept === dept && row.requester_dept !== dept;
    return mine || incoming;
  });
  const requests = rows.map((row) => {
    const receiver = receiverFor(row.requester_dept || "");
    return {
      ...present(row),
      receiver: receiver.name,
      actionable: row.kind === "permission_grant" && row.status === "pending" && receiver.dept === dept && row.requester_dept !== dept,
    };
  });
  return { canDecide: requests.some((row) => row.actionable), canAdmin: owner, requests };
}

export function submitGrantRequest(
  db: DatabaseSync,
  actor: Actor,
  body: Record<string, unknown>,
): { id: string; status: "pending" | "granted" } {
  assertHuman(actor);
  const draft = parseGrant(db, body);
  if (actor.principalClass === "super_admin" && !actor.agentId && (draft.effect === "deny" || !HIGH_RISK.has(draft.action))) {
    const id = insertGrant(db, actor.userId, actor.username, draft);
    return { id, status: "granted" };
  }
  const id = queue(db, {
    kind: "permission_grant",
    requesterLabel: actor.username,
    requesterUserId: actor.userId,
    requesterDept: null,
    reason: draft.reason,
    payload: draft,
  });
  return { id, status: "pending" };
}

export function submitKernelGrantRequest(db: DatabaseSync, label: string, dept: string, body: Record<string, unknown>): { id: string; status: "pending"; receiver: string } {
  const wish = wishOf(body.wish);
  const receiver = receiverFor(dept);
  if (!receiver.dept) throw new AppError(400, "invalid_field", "这个部门还不能代你申请。");
  const draft = parseGrant(db, wish ? { ...wish, subjectUsername: subjectForDepartment(db, dept), reason: body.reason } : body);
  const id = queue(db, {
    kind: "permission_grant",
    requesterLabel: label,
    requesterUserId: null,
    requesterDept: dept,
    reason: draft.reason,
    payload: { ...draft, label: wish?.label, receiverDept: receiver.dept, receiverName: receiver.name },
  });
  return { id, status: "pending", receiver: receiver.name };
}

export function submitCompanyIndex(db: DatabaseSync, actor: Actor, memoryId: string, reason: string): { id: string } {
  assertHuman(actor);
  assertOwnMemory(db, memoryId, memberships(db, actor.userId));
  const id = queue(db, {
    kind: "company_index",
    requesterLabel: actor.username,
    requesterUserId: actor.userId,
    requesterDept: null,
    reason,
    payload: { memoryId },
  });
  return { id };
}

export function submitKernelCompanyIndex(db: DatabaseSync, label: string, dept: string, departmentId: string, memoryId: string, reason: string): { id: string } {
  assertOwnMemory(db, memoryId, [departmentId]);
  const id = queue(db, {
    kind: "company_index",
    requesterLabel: label,
    requesterUserId: null,
    requesterDept: dept,
    reason,
    payload: { memoryId },
  });
  return { id };
}

export function queueToolCall(
  db: DatabaseSync,
  actor: Actor,
  payload: { toolId: string; toolCode: string; args: Record<string, unknown>; taskId: string | null; actorUserId: string },
  reason: string,
): string {
  return queue(db, {
    kind: "tool_call",
    requesterLabel: actor.username,
    requesterUserId: actor.userId,
    requesterDept: null,
    reason,
    payload,
  });
}

export function decideRequest(
  db: DatabaseSync,
  actor: Actor,
  requestId: string,
  decision: "approve" | "reject",
  note: string,
): { id: string; status: string; tool: { userId: string; code: string; args: Record<string, unknown> } | null } {
  if (actor.principalClass !== "super_admin" || actor.agentId) {
    throw new AppError(403, "approval_admin_only", "只有管理员能批准或拒绝。子管理员、管理 Agent 和业务 Agent 不能接手。");
  }
  return applyDecision(db, requestId, decision, note, actor.userId, actor.username);
}

export function decideKernelRequest(
  db: DatabaseSync,
  requestId: string,
  decision: "approve" | "reject",
  note: string,
  label: string,
  dept: string,
  owner: boolean,
): { id: string; status: string; tool: { userId: string; code: string; args: Record<string, unknown> } | null } {
  const row = get<RequestRow>(
    db,
    `SELECT id, kind, status, requester_label, requester_user_id, requester_dept, payload_json, reason,
            decision_note, decided_by_label, decided_at, created_at
     FROM approval_requests WHERE id = ?`,
    requestId,
  );
  if (!row || row.status !== "pending") throw new AppError(409, "approval_closed", "这条申请已经处理过。");
  if (row.kind === "permission_grant") {
    const receiver = receiverFor(row.requester_dept || "");
    if (owner || !dept || dept === row.requester_dept || dept !== receiver.dept) {
      throw new AppError(403, "approval_department", `这条申请交给${receiver.name}。`);
    }
    const deciderUserId = userIdForDepartment(db, dept);
    return applyDecision(db, requestId, decision, note, deciderUserId, label);
  }
  if (!owner) throw new AppError(403, "approval_admin_only", "只有管理员能批准或拒绝。");
  return applyDecision(db, requestId, decision, note, USER.super, label);
}

export function listGrants(db: DatabaseSync, actor: Actor): { grants: Array<Record<string, string | null>> } {
  assertCan(db, actor, { action: "read", resourceType: "permission_grant", resourceId: null });
  return { grants: grantRows(db) };
}

export function listGrantsForAdmin(db: DatabaseSync): { grants: Array<Record<string, string | null>> } {
  return { grants: grantRows(db) };
}

export function revokeGrant(db: DatabaseSync, actor: Actor, grantId: string, reason: string): { id: string } {
  assertCan(db, actor, { action: "update", resourceType: "permission_grant", resourceId: null });
  return revoke(db, grantId, actor.userId, actor.username, reason);
}

export function revokeGrantForAdmin(db: DatabaseSync, grantId: string, deciderUserId: string, label: string, reason: string): { id: string } {
  return revoke(db, grantId, deciderUserId, label, reason);
}

function applyDecision(
  db: DatabaseSync,
  requestId: string,
  decision: "approve" | "reject",
  note: string,
  deciderUserId: string,
  label: string,
): { id: string; status: string; tool: { userId: string; code: string; args: Record<string, unknown> } | null } {
  const cleanNote = note.trim().slice(0, 200);
  if (cleanNote.length < 2) throw new AppError(400, "invalid_field", "请写批准或拒绝的原因。");
  const row = get<RequestRow>(
    db,
    `SELECT id, kind, status, requester_label, requester_user_id, requester_dept, payload_json, reason,
            decision_note, decided_by_label, decided_at, created_at
     FROM approval_requests WHERE id = ?`,
    requestId,
  );
  if (!row || row.status !== "pending") throw new AppError(409, "approval_closed", "这条申请已经处理过。");
  const payload = JSON.parse(row.payload_json) as Record<string, unknown>;
  let tool: { userId: string; code: string; args: Record<string, unknown> } | null = null;
  if (decision === "approve" && row.kind === "permission_grant") {
    insertGrant(db, deciderUserId, label, payload as GrantDraft);
  }
  if (decision === "approve" && row.kind === "company_index") {
    publishCompanyMemory(db, requireUuid(payload.memoryId, "记忆"));
  }
  if (decision === "approve" && row.kind === "tool_call") {
    const userId = typeof payload.actorUserId === "string" ? payload.actorUserId : row.requester_user_id;
    const code = typeof payload.toolCode === "string" ? payload.toolCode : "";
    const args = payload.args && typeof payload.args === "object" && !Array.isArray(payload.args) ? payload.args as Record<string, unknown> : {};
    if (!userId || !code) throw new AppError(409, "approval_closed", "工具申请缺少调用人。");
    tool = { userId, code, args };
  }
  const status = decision === "approve" ? "approved" : "rejected";
  run(
    db,
    `UPDATE approval_requests
     SET status = ?, decision_note = ?, decided_by_label = ?, decided_at = ?
     WHERE id = ?`,
    status,
    cleanNote,
    label,
    isoNow(),
    row.id,
  );
  recordAudit(db, {
    actorType: "user",
    actorUserId: deciderUserId,
    action: decision === "approve" ? "permission.approved" : "permission.rejected",
    resourceType: "permission_grant",
    resourceId: row.id,
    decision: decision === "approve" ? "completed" : "denied",
    metadata: { kind: row.kind, requestId: row.id },
  });
  return { id: row.id, status, tool };
}

type GrantDraft = {
  subjectUsername: string;
  resourceType: string;
  resourceId: string | null;
  action: string;
  effect: "allow" | "deny";
  reason: string;
};

const NEXT_DEPT: Record<string, { dept: string; name: string }> = {
  cs: { dept: "tech", name: "孙工 · 技术" },
  tech: { dept: "procurement", name: "赵岩 · 采购" },
  rd: { dept: "procurement", name: "赵岩 · 采购" },
  procurement: { dept: "finance", name: "王敏 · 财务" },
  finance: { dept: "warehouse", name: "钱进 · 仓储" },
  warehouse: { dept: "manufacturing", name: "陈立 · 制造" },
  manufacturing: { dept: "delivery", name: "周航 · 交付" },
  delivery: { dept: "cs", name: "李倩 · 客服" },
};

function receiverFor(dept: string): { dept: string; name: string } {
  return NEXT_DEPT[dept] ?? { dept: "", name: "下一部门" };
}

function userIdForDepartment(db: DatabaseSync, dept: string): string {
  const departmentId = kernelDepartmentId(dept);
  if (!departmentId) throw new AppError(403, "approval_department", "这个部门还不能处理申请。");
  const row = get<{ id: string }>(
    db,
    `SELECT u.id
     FROM department_memberships m
     JOIN internal_users u ON u.id = m.user_id
     WHERE m.department_id = ? AND u.status = 'active' AND u.principal_class = 'employee'
     ORDER BY u.username
     LIMIT 1`,
    departmentId,
  );
  if (!row) throw new AppError(403, "approval_department", "这个部门还没有可签字的账号。");
  return row.id;
}

const WISHES = {
  look: { resourceType: "knowledge_document", action: "read", effect: "allow", label: "想看本部门的资料" },
  change: { resourceType: "file_asset", action: "update", effect: "allow", label: "想改本部门的文件" },
  tool: { resourceType: "tool", action: "execute", effect: "allow", label: "想使用登记过的工具" },
} as const;

function wishOf(value: unknown): (typeof WISHES)[keyof typeof WISHES] | null {
  if (value === "look" || value === "change" || value === "tool") return WISHES[value];
  return null;
}

function subjectForDepartment(db: DatabaseSync, dept: string): string {
  const departmentId = kernelDepartmentId(dept);
  if (!departmentId) throw new AppError(400, "invalid_field", "这个部门还不能代你申请。");
  const row = get<{ username: string }>(
    db,
    `SELECT u.username
     FROM department_memberships m
     JOIN internal_users u ON u.id = m.user_id
     WHERE m.department_id = ? AND u.status = 'active' AND u.principal_class = 'employee'
     ORDER BY u.username
     LIMIT 1`,
    departmentId,
  );
  if (!row) throw new AppError(400, "invalid_field", "这个部门还没有可挂权限的账号，把要做的事直接告诉管理员。");
  return row.username;
}

function grantPhrase(payload: Record<string, unknown>): string {
  const matched = Object.values(WISHES).find((wish) => wish.resourceType === payload.resourceType && wish.action === payload.action && wish.effect === payload.effect);
  if (matched) return matched.label;
  return `${String(payload.subjectUsername ?? "")} ${String(payload.effect ?? "")} ${String(payload.action ?? "")} ${String(payload.resourceType ?? "")}`.trim();
}

function parseGrant(db: DatabaseSync, body: Record<string, unknown>): GrantDraft {
  const action = String(body.action ?? "");
  if (!isAction(action)) throw new AppError(400, "invalid_action", "动作无效");
  const resourceType = requiredText(body.resourceType, "资源类型", 80);
  if (!/^[a-z_]{1,80}$/.test(resourceType)) throw new AppError(400, "invalid_field", "资源类型无效");
  const subjectUsername = requiredText(body.subjectUsername, "用户名", 100);
  const subject = get<{ id: string }>(db, "SELECT id FROM internal_users WHERE username = ? AND status = 'active'", subjectUsername);
  if (!subject) throw new AppError(400, "invalid_field", "用户名无效");
  return {
    subjectUsername,
    resourceType,
    resourceId: body.resourceId ? requireUuid(body.resourceId, "资源") : null,
    action,
    effect: body.effect === "deny" ? "deny" : "allow",
    reason: requiredText(body.reason, "原因", 200),
  };
}

function insertGrant(db: DatabaseSync, grantedBy: string, label: string, draft: GrantDraft): string {
  const subject = get<{ id: string }>(db, "SELECT id FROM internal_users WHERE username = ? AND status = 'active'", draft.subjectUsername);
  if (!subject) throw new AppError(400, "invalid_field", "用户名无效");
  const grantId = randomUUID();
  run(
    db,
    `INSERT INTO permission_grants (id, subject_type, subject_id, resource_type, resource_id, action, effect, valid_from, granted_by, reason)
     VALUES (?, 'user', ?, ?, ?, ?, ?, ?, ?, ?)`,
    grantId,
    subject.id,
    draft.resourceType,
    draft.resourceId,
    draft.action,
    draft.effect,
    isoNow(),
    grantedBy,
    draft.reason,
  );
  recordAudit(db, {
    actorType: "user",
    actorUserId: grantedBy,
    action: "permission.granted",
    resourceType: "permission_grant",
    resourceId: grantId,
    decision: "completed",
    metadata: { action: draft.action, effect: draft.effect, by: label },
  });
  return grantId;
}

function queue(
  db: DatabaseSync,
  input: { kind: string; requesterLabel: string; requesterUserId: string | null; requesterDept: string | null; reason: string; payload: unknown },
): string {
  const id = randomUUID();
  run(
    db,
    `INSERT INTO approval_requests (id, kind, status, requester_label, requester_user_id, requester_dept, payload_json, reason)
     VALUES (?, ?, 'pending', ?, ?, ?, ?, ?)`,
    id,
    input.kind,
    input.requesterLabel.slice(0, 80),
    input.requesterUserId,
    input.requesterDept,
    JSON.stringify(input.payload),
    input.reason,
  );
  recordAudit(db, {
    actorType: "user",
    actorUserId: input.requesterUserId ?? KERNEL_BRIDGE,
    action: "permission.requested",
    resourceType: "permission_grant",
    resourceId: id,
    decision: "approval_required",
    metadata: { kind: input.kind },
  });
  return id;
}

function grantRows(db: DatabaseSync): Array<Record<string, string | null>> {
  return all<{
    id: string;
    username: string;
    resource_type: string;
    resource_id: string | null;
    action: string;
    effect: string;
    reason: string;
    valid_from: string;
    revoked_at: string | null;
  }>(
    db,
    `SELECT g.id, u.username, g.resource_type, g.resource_id, g.action, g.effect, g.reason, g.valid_from, g.revoked_at
     FROM permission_grants g
     JOIN internal_users u ON u.id = g.subject_id AND g.subject_type = 'user'
     ORDER BY g.created_at DESC
     LIMIT 80`,
  ).map((row) => ({
    id: row.id,
    username: row.username,
    resourceType: row.resource_type,
    resourceId: row.resource_id,
    action: row.action,
    effect: row.effect,
    reason: row.reason,
    validFrom: row.valid_from,
    revokedAt: row.revoked_at,
  }));
}

function revoke(db: DatabaseSync, grantId: string, userId: string, label: string, reason: string): { id: string } {
  const clean = requiredText(reason, "原因", 200);
  const row = get<{ id: string; revoked_at: string | null }>(db, "SELECT id, revoked_at FROM permission_grants WHERE id = ?", grantId);
  if (!row || row.revoked_at) throw new AppError(404, "grant_missing", "没有这条仍有效的授权。");
  run(db, "UPDATE permission_grants SET revoked_at = ?, revoked_by = ? WHERE id = ?", isoNow(), userId, grantId);
  recordAudit(db, {
    actorType: "user",
    actorUserId: userId,
    action: "permission.revoked",
    resourceType: "permission_grant",
    resourceId: grantId,
    decision: "completed",
    metadata: { by: label, reason: clean },
  });
  return { id: grantId };
}

function assertHuman(actor: Actor): void {
  if (actor.agentId || actor.principalClass === "sub_admin" || actor.principalClass === "management_agent" || actor.principalClass === "business_agent") {
    throw new AppError(403, "readonly_class", "只读身份和 Agent 不能申请或批准权限。");
  }
}

function assertOwnMemory(db: DatabaseSync, memoryId: string, departments: string[]): void {
  const row = get<{ owner_department_id: string; status: string }>(
    db,
    "SELECT owner_department_id, status FROM agent_memory_entries WHERE id = ?",
    memoryId,
  );
  if (!row || row.status !== "active" || !departments.includes(row.owner_department_id)) {
    throw new AppError(404, "memory_missing", "只能把本部门当前记忆提交给管理员。");
  }
}

function memberships(db: DatabaseSync, userId: string): string[] {
  return all<{ department_id: string }>(
    db,
    "SELECT department_id FROM department_memberships WHERE user_id = ? AND (valid_until IS NULL OR valid_until > strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))",
    userId,
  ).map((row) => row.department_id);
}

function present(row: RequestRow): QueueView["requests"][number] {
  let summary = row.kind;
  try {
    const payload = JSON.parse(row.payload_json) as Record<string, unknown>;
    if (row.kind === "permission_grant") summary = typeof payload.label === "string" && payload.label ? payload.label : grantPhrase(payload);
    if (row.kind === "tool_call") summary = `工具 ${String(payload.toolCode ?? "")}`;
    if (row.kind === "company_index") summary = "把一条部门记忆交给管理员，决定是否进入公司索引";
  } catch {
    summary = row.kind;
  }
  return {
    id: row.id,
    kind: row.kind,
    status: row.status,
    requester: row.requester_label,
    reason: row.reason,
    note: row.decision_note,
    decidedBy: row.decided_by_label,
    createdAt: row.created_at,
    summary,
    receiver: receiverFor(row.requester_dept || "").name,
    actionable: false,
  };
}

import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { queueToolCall } from "./access.ts";
import { recordAudit } from "./audit.ts";
import type { Actor } from "./authz.ts";
import { authorize } from "./authz.ts";
import { isoNow, sha256 } from "./crypto.ts";
import { all, get, run } from "./db.ts";
import { AppError } from "./errors.ts";
import { renderCostWorkbook } from "./excel.ts";
import { parseMoney } from "./money.ts";
import { runPresetQuery } from "./preset-sql.ts";
import { queryForActor } from "./retrieval.ts";
import { findRepoRoot } from "./root.ts";

const SECRET_KEY = /password|secret|token|api[-_]?key|authorization/i;
const SECRET_TEXT = /sk-[a-z0-9]|bearer\s+\S+/i;
const EXECUTABLE = /<\s*script|#!\/|eval\s*\(|child_process|process\.env/i;

export type RouteKind = "tool" | "mcp" | "skill" | "rule" | "plugin";

export type RouteResult = {
  ok: boolean;
  kind: RouteKind;
  code: string;
  stage: "discover" | "authorize" | "switch" | "validate" | "approval" | "execute" | "record";
  status: "succeeded" | "failed" | "denied" | "approval_required";
  message: string;
  summary: string;
};

type ToolRow = {
  id: string;
  code: string;
  version: string;
  name: string;
  status: string;
  approval_mode: string;
  risk_level: string;
  timeout_ms: number;
  rate_per_minute: number;
  idempotent: number;
};

export function redactRecord(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactRecord);
  if (value && typeof value === "object") {
    const output: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      if (SECRET_KEY.test(key)) continue;
      output[key] = redactRecord(entry);
    }
    return output;
  }
  if (typeof value === "string" && SECRET_TEXT.test(value)) return "[redacted]";
  return value;
}

export function routeCall(
  db: DatabaseSync,
  actor: Actor,
  input: { kind?: string; name?: string; args?: unknown; taskId?: string | null; approvalToken?: string },
  dataRoot = findRepoRoot(),
): RouteResult {
  const kind = normalizeKind(input.kind);
  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (!name || name.length > 80) throw new AppError(400, "invalid_field", "名称无效");
  const args = normalizeArgs(input.args);
  const packed = JSON.stringify(redactRecord(args));
  if (EXECUTABLE.test(name) || EXECUTABLE.test(packed)) {
    return refuse(db, actor, kind, name, "validate", "skill_payload_rejected", "技能和规则不能携带可执行内容。");
  }
  if (kind === "skill") {
    const skill = get<{ name: string }>(db, "SELECT name FROM skills WHERE name = ? AND status = 'enabled' LIMIT 1", name);
    const message = skill
      ? "已保存的 Skill 只是工作指引，不授予权限，也不执行。"
      : "Skill 只是工作指引，不授予权限，也不执行。";
    return refuse(db, actor, kind, name, "authorize", "skill_does_not_grant", message);
  }
  if (kind === "rule") {
    if (actor.principalClass !== "super_admin") {
      return refuse(db, actor, kind, name, "authorize", "rule_admin_only", "Rule 由管理员治理。员工、只读子管理员和管理 Agent 不能改。");
    }
    return {
      ok: true,
      kind,
      code: "rule",
      stage: "record",
      status: "succeeded",
      message: "公司规则高于部门提示词、Skill 和工具结果。这里不能改规则，也不能靠规则扩大权限。",
      summary: "未修改规则。",
    };
  }
  if (kind === "plugin") return routePlugin(db, actor, name);
  return routeTool(db, actor, kind, name, args, input.taskId ?? null, dataRoot, input.approvalToken);
}

export function listGatewayForDepartment(db: DatabaseSync, departmentId: string | null): { tools: Array<Record<string, string | number | boolean | null>>; note: string } {
  if (!departmentId) return { tools: [], note: "当前账号没有部门工具绑定。" };
  const rows = all<ToolRow & { enabled: number; visible: number }>(
    db,
    `SELECT t.id, t.code, t.version, t.name, t.status, t.approval_mode, t.risk_level, t.timeout_ms, t.rate_per_minute, t.idempotent,
            b.enabled, b.visible
     FROM tools t
     JOIN department_tool_bindings b ON b.tool_id = t.id
     WHERE b.department_id = ? AND t.status != 'retired'
     ORDER BY t.code`,
    departmentId,
  );
  return {
    note: "看见不等于可以调用。执行仍要单独授权，高风险调用要管理员批准。",
    tools: rows.filter((tool) => tool.visible === 1).map((tool) => ({
      code: tool.code,
      name: tool.name,
      version: tool.version,
      risk: tool.risk_level,
      approval: tool.approval_mode,
      timeoutMs: tool.timeout_ms,
      ratePerMinute: tool.rate_per_minute,
      idempotent: tool.idempotent === 1,
      enabled: tool.enabled === 1 && tool.status === "enabled",
      callable: false,
    })),
  };
}

export function listGateway(db: DatabaseSync, actor: Actor): { tools: Array<Record<string, string | number | boolean | null>> } {
  const rows = all<ToolRow & { enabled: number }>(
    db,
    `SELECT t.id, t.code, t.version, t.name, t.status, t.approval_mode, t.risk_level, t.timeout_ms, t.rate_per_minute, t.idempotent,
            COALESCE(MAX(b.enabled), 0) AS enabled
     FROM tools t
     LEFT JOIN department_tool_bindings b ON b.tool_id = t.id
     WHERE t.status != 'retired'
     GROUP BY t.id
     ORDER BY t.code`,
  );
  return {
    tools: rows.filter((tool) => actor.principalClass === "super_admin" || switchOn(db, actor, tool.id) || visibleTo(db, actor, tool.id)).map((tool) => ({
      code: tool.code,
      name: tool.name,
      version: tool.version,
      risk: tool.risk_level,
      approval: tool.approval_mode,
      timeoutMs: tool.timeout_ms,
      ratePerMinute: tool.rate_per_minute,
      idempotent: tool.idempotent === 1,
      enabled: tool.enabled === 1 && tool.status === "enabled",
      callable: tool.enabled === 1 && tool.status === "enabled" && authorize(db, actor, { action: "execute", resourceType: "tool", resourceId: tool.id }, { audit: false }).allowed,
    })),
  };
}

export function listAdminInvocations(db: DatabaseSync, actor: Actor): { invocations: Array<Record<string, string | null>> } {
  requireDeveloper(actor);
  const rows = all<{
    id: string;
    code: string;
    version: string;
    permission_decision: string;
    status: string;
    tool_purpose_snapshot: string;
    request_summary_redacted: string | null;
    result_summary_redacted: string | null;
    started_at: string;
    completed_at: string | null;
    user_id: string | null;
    task_id: string | null;
  }>(
    db,
    `SELECT i.id, t.code, t.version, i.permission_decision, i.status, i.tool_purpose_snapshot,
            i.request_summary_redacted, i.result_summary_redacted, i.started_at, i.completed_at, i.user_id, i.task_id
     FROM tool_invocations i
     JOIN tools t ON t.id = i.tool_id
     ORDER BY i.started_at`,
  );
  return {
    invocations: rows.map((row) => ({
      id: row.id,
      code: row.code,
      version: row.version,
      decision: row.permission_decision,
      status: row.status,
      purpose: row.tool_purpose_snapshot,
      requestSummary: row.request_summary_redacted,
      resultSummary: row.result_summary_redacted,
      startedAt: row.started_at,
      completedAt: row.completed_at,
      userId: row.user_id,
      taskId: row.task_id,
    })),
  };
}

function routeTool(
  db: DatabaseSync,
  actor: Actor,
  kind: "tool" | "mcp",
  name: string,
  args: Record<string, unknown>,
  taskId: string | null,
  dataRoot: string,
  approvalToken?: string,
): RouteResult {
  const connector = kind === "mcp"
    ? get<{ status: string }>(db, "SELECT status FROM mcp_connectors WHERE code = ? ORDER BY version DESC LIMIT 1", name)
    : undefined;
  if (kind === "mcp" && connector && connector.status !== "enabled") {
    return refuse(db, actor, kind, name, "switch", "mcp_not_registered", "MCP 连接器没有启用。网关不会向外连接。");
  }
  const tool = get<ToolRow & { input_schema: string }>(
    db,
    `SELECT id, code, version, name, status, approval_mode, risk_level, timeout_ms, rate_per_minute, idempotent, input_schema
     FROM tools WHERE code = ? AND status != 'retired' ORDER BY version DESC LIMIT 1`,
    name,
  );
  if (!tool) {
    if (kind === "mcp" && connector?.status === "enabled") {
      return refuse(db, actor, kind, name, "discover", "mcp_unbound", "连接器已登记。外联只走 IT 登记的地址，模型不能改地址，部门网关不代为拨出。");
    }
    const code = kind === "mcp" ? "mcp_not_registered" : "unknown_tool";
    return refuse(db, actor, kind, name, "discover", code, kind === "mcp" ? "没有启用的 MCP 连接器，也没有同名工具。网关不会向外连接。" : "没有这个工具。");
  }
  if (tool.timeout_ms < 100 || tool.timeout_ms > 30000) {
    return refuse(db, actor, kind, name, "validate", "tool_timeout_invalid", "工具超时必须在 100 到 30000 毫秒之间。");
  }
  const approved = approvalToken ? consumeApproval(db, actor, tool, approvalToken) : false;
  const decision = authorize(db, actor, { action: "execute", resourceType: "tool", resourceId: tool.id, operation: kind === "mcp" ? "mcp.call" : "tool.call" });
  if (!decision.allowed) {
    recordInvocation(db, actor, tool, taskId, "denied", "denied", `${kind}:${tool.name}`, args, decision.reasonCode);
    throw new AppError(403, decision.reasonCode, "拒绝访问");
  }
  if (!switchOn(db, actor, tool.id) || tool.status !== "enabled") {
    recordInvocation(db, actor, tool, taskId, "denied", "denied", `${kind}:${tool.name}`, args, "tool_disabled");
    throw new AppError(403, "tool_disabled", "这个工具的开关是关的。看见不等于可以调用。");
  }
  const replayKey = typeof args.idempotencyKey === "string" ? args.idempotencyKey : "";
  const callArgs = { ...args };
  delete callArgs.idempotencyKey;
  checkSchema(tool.input_schema, redactRecord(callArgs) as Record<string, unknown>);
  if (tool.idempotent === 1 && /^[A-Za-z0-9._:-]{8,80}$/.test(replayKey)) {
    const cached = readReplay(`${actor.userId}:${tool.id}:${replayKey}`, db);
    if (cached) return { ...cached, message: "同一幂等键，没有再次执行。" };
  }
  const cutoff = isoNow(new Date(Date.now() - 60_000));
  const recent = get<{ n: number }>(
    db,
    "SELECT COUNT(*) AS n FROM tool_invocations WHERE tool_id = ? AND user_id = ? AND started_at >= ?",
    tool.id,
    actor.userId,
    cutoff,
  );
  if (Number(recent?.n ?? 0) >= tool.rate_per_minute) {
    recordInvocation(db, actor, tool, taskId, "denied", "denied", `${kind}:${tool.name}`, args, "rate_limited");
    throw new AppError(429, "rate_limited", "这个工具一分钟内的调用次数已经到上限。");
  }
  if (!approved && (tool.approval_mode !== "none" || tool.risk_level === "high_impact" || tool.risk_level === "controlled_write")) {
    const requestId = queueToolCall(db, actor, {
      toolId: tool.id,
      toolCode: tool.code,
      args: redactRecord(callArgs) as Record<string, unknown>,
      taskId,
      actorUserId: actor.userId,
    }, "这一步要管理员批准后才能执行。");
    recordInvocation(db, actor, tool, taskId, "approval_required", "denied", `${kind}:${tool.name}`, args, "需要人工批准后才能执行。");
    return {
      ok: false,
      kind,
      code: tool.code,
      stage: "approval",
      status: "approval_required",
      message: "这一步要管理员批准，网关没有执行。",
      summary: requestId,
    };
  }
  const started = Date.now();
  let summary = "工具已登记，但没有接到受控执行。";
  let status: RouteResult["status"] = "failed";
  try {
    const handled = runHandler(db, actor, tool.code, callArgs, dataRoot);
    if (handled !== null) {
      summary = handled;
      status = "succeeded";
    }
  } catch (error) {
    if (error instanceof AppError) {
      recordInvocation(db, actor, tool, taskId, "allowed", "failed", `${kind}:${tool.name}`, args, error.message);
      throw error;
    }
    summary = "执行失败。";
    status = "failed";
  }
  if (Date.now() - started > tool.timeout_ms) {
    status = "failed";
    summary = `超过 ${tool.timeout_ms} 毫秒，结果作废。`;
  }
  summary = clip(String(redactRecord(summary) ?? summary));
  recordInvocation(db, actor, tool, taskId, "allowed", status === "succeeded" ? "succeeded" : "failed", `${kind}:${tool.name}`, args, summary);
  const result: RouteResult = { ok: status === "succeeded", kind, code: tool.code, stage: "record", status, message: summary, summary };
  if (tool.idempotent === 1 && /^[A-Za-z0-9._:-]{8,80}$/.test(replayKey) && status === "succeeded") {
    run(db, "INSERT OR REPLACE INTO tool_gateway_replays (replay_key, result_json) VALUES (?, ?)", `${actor.userId}:${tool.id}:${replayKey}`, JSON.stringify(result));
  }
  return result;
}

function runHandler(db: DatabaseSync, actor: Actor, code: string, args: Record<string, unknown>, dataRoot: string): string | null {
  if (code === "preset_cost_query") {
    const intakeId = typeof args.intakeId === "string" ? args.intakeId : "";
    if (!intakeId) throw new AppError(400, "invalid_preset_params", "预置查询参数不匹配");
    const query = runPresetQuery(db, actor, "intake_status", { intakeId }, { audit: false });
    return `预置查询 ${query.name}，${query.count} 行。未接受任意 SQL。`;
  }
  if (code === "fixed_cost_template") {
    const material = typeof args.material === "string" ? args.material : "";
    const labor = typeof args.labor === "string" ? args.labor : "";
    const overhead = typeof args.overhead === "string" ? args.overhead : "";
    if (!material || !labor || !overhead) return "固定成本模板没有收到材料、人工、制造费用三行，没有生成合计，也没有写成已确认报价。";
    parseMoney(material);
    parseMoney(labor);
    parseMoney(overhead);
    renderCostWorkbook({ material, labor, overhead });
    return "固定三行模板已由服务端相加。这是调用方填入的演示合计，不是已确认报价。";
  }
  if (code === "retrieval_query") {
    const question = typeof args.question === "string" ? args.question : "";
    const found = queryForActor(db, dataRoot, actor, question);
    return `授权范围内 ${found.hits.length} 条摘录。没有生成新的参数、成本或报价。`;
  }
  return null;
}

function checkSchema(schemaText: string, args: Record<string, unknown>): void {
  let schema: { type?: string; properties?: Record<string, { type?: string }>; additionalProperties?: boolean; required?: string[] } = {};
  try {
    schema = JSON.parse(schemaText) as typeof schema;
  } catch {
    throw new AppError(500, "tool_schema_invalid", "工具入参格式损坏。");
  }
  if (schema.type && schema.type !== "object") throw new AppError(400, "invalid_field", "参数必须是对象。");
  const properties = schema.properties ?? {};
  for (const key of schema.required ?? []) {
    if (typeof args[key] !== "string" || !String(args[key]).trim()) throw new AppError(400, "invalid_field", "参数不完整。");
  }
  if (schema.additionalProperties === false) {
    for (const key of Object.keys(args)) {
      if (!properties[key]) throw new AppError(400, "invalid_field", "参数里有未登记的字段。");
    }
  }
  for (const [key, spec] of Object.entries(properties)) {
    if (args[key] === undefined) continue;
    if (spec.type === "string" && typeof args[key] !== "string") throw new AppError(400, "invalid_field", "参数类型不对。");
    if (typeof args[key] === "string" && String(args[key]).length > 2000) throw new AppError(400, "invalid_field", "参数过长。");
  }
}

function readReplay(key: string, db: DatabaseSync): RouteResult | null {
  const row = get<{ result_json: string }>(db, "SELECT result_json FROM tool_gateway_replays WHERE replay_key = ?", key);
  if (!row) return null;
  try {
    return JSON.parse(row.result_json) as RouteResult;
  } catch {
    return null;
  }
}

function consumeApproval(db: DatabaseSync, actor: Actor, tool: ToolRow, token: string): boolean {
  const row = get<{ status: string; kind: string; payload_json: string; requester_user_id: string | null }>(
    db,
    "SELECT status, kind, payload_json, requester_user_id FROM approval_requests WHERE id = ?",
    token,
  );
  if (!row || row.status !== "approved" || row.kind !== "tool_call" || row.requester_user_id !== actor.userId) {
    throw new AppError(403, "approval_closed", "没有可用的管理员批准。");
  }
  const payload = JSON.parse(row.payload_json) as { toolCode?: string };
  if (payload.toolCode !== tool.code) throw new AppError(403, "approval_closed", "批准的工具和这次调用不一致。");
  return true;
}

function visibleTo(db: DatabaseSync, actor: Actor, toolId: string): boolean {
  const row = get<{ n: number }>(
    db,
    `SELECT COUNT(*) AS n
     FROM department_tool_bindings b
     JOIN department_memberships m ON m.department_id = b.department_id
     WHERE b.tool_id = ? AND b.visible = 1 AND m.user_id = ?`,
    toolId,
    actor.userId,
  );
  return Number(row?.n ?? 0) > 0;
}

function routePlugin(db: DatabaseSync, actor: Actor, name: string): RouteResult {
  const row = get<{ plugin_key: string; approved_version: string; enabled: number }>(
    db,
    "SELECT plugin_key, approved_version, enabled FROM fixed_plugin_settings WHERE plugin_key = ?",
    name,
  );
  if (!row) return refuse(db, actor, "plugin", name, "discover", "plugin_list_absent", "不在既有固定插件清单里。不能补造，也不能运行。");
  if (row.enabled !== 1) return refuse(db, actor, "plugin", name, "switch", "plugin_disabled", "这个固定插件的开关是关的。");
  recordAudit(db, {
    actorType: actor.agentId ? "agent" : "user",
    actorUserId: actor.agentId ? null : actor.userId,
    actorAgentId: actor.agentId ?? null,
    action: "plugin.noted",
    resourceType: "fixed_plugin",
    decision: "completed",
    metadata: { key: row.plugin_key, version: row.approved_version },
  });
  return {
    ok: false,
    kind: "plugin",
    code: row.plugin_key,
    stage: "record",
    status: "failed",
    message: "固定插件已启用，只在任务沙箱里使用。网关没有在主机上运行。",
    summary: `版本 ${row.approved_version}`,
  };
}

function switchOn(db: DatabaseSync, actor: Actor, toolId: string): boolean {
  if (actor.principalClass === "super_admin") {
    const row = get<{ n: number }>(db, "SELECT COUNT(*) AS n FROM department_tool_bindings WHERE tool_id = ? AND enabled = 1", toolId);
    return Number(row?.n ?? 0) > 0;
  }
  const row = get<{ n: number }>(
    db,
    `SELECT COUNT(*) AS n
     FROM department_tool_bindings b
     JOIN department_memberships m ON m.department_id = b.department_id
     WHERE b.tool_id = ? AND b.enabled = 1 AND m.user_id = ?`,
    toolId,
    actor.userId,
  );
  return Number(row?.n ?? 0) > 0;
}

function recordInvocation(
  db: DatabaseSync,
  actor: Actor,
  tool: ToolRow,
  taskId: string | null,
  permission: "allowed" | "denied" | "approval_required",
  status: "succeeded" | "failed" | "denied",
  purpose: string,
  args: Record<string, unknown>,
  summary: string,
): void {
  const redacted = clip(JSON.stringify(redactRecord(args)));
  const result = clip(summary);
  run(
    db,
    `INSERT INTO tool_invocations (
      id, tool_id, user_id, task_id, permission_decision, tool_purpose_snapshot,
      request_summary_redacted, request_digest, result_summary_redacted, result_digest, status, completed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`,
    randomUUID(),
    tool.id,
    actor.agentId ? null : actor.userId,
    taskId,
    permission,
    purpose,
    redacted,
    sha256(redacted),
    result,
    sha256(result),
    status,
  );
}

function refuse(db: DatabaseSync, actor: Actor, kind: RouteKind, name: string, stage: RouteResult["stage"], code: string, message: string): never {
  recordAudit(db, {
    actorType: actor.agentId ? "agent" : "user",
    actorUserId: actor.agentId ? null : actor.userId,
    actorAgentId: actor.agentId ?? null,
    action: `${kind}.refused`,
    resourceType: "tool",
    decision: "denied",
    metadata: { code, name: clip(name), stage },
  });
  throw new AppError(403, code, message);
}

function requireDeveloper(actor: Actor): void {
  if (actor.principalClass !== "super_admin") throw new AppError(403, "cli_forbidden", "详细运行记录只给授权管理员。");
}

function normalizeKind(value: string | undefined): RouteKind {
  if (value === "mcp" || value === "skill" || value === "rule" || value === "plugin" || value === "tool") return value;
  throw new AppError(400, "invalid_field", "种类只能是 tool、mcp、skill、rule 或 plugin。");
}

function normalizeArgs(value: unknown): Record<string, unknown> {
  if (value === undefined) return {};
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new AppError(400, "invalid_field", "参数必须是对象。");
  if ("sql" in value || "statement" in value) throw new AppError(400, "raw_sql_rejected", "不接受任意 SQL");
  return value as Record<string, unknown>;
}

function clip(value: string): string {
  return value.length > 240 ? `${value.slice(0, 240)}…` : value;
}

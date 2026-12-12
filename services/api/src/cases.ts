import { randomBytes, randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { recordAudit } from "./audit.ts";
import type { Actor } from "./authz.ts";
import { assertCan, authorize } from "./authz.ts";
import { isoNow, sha256 } from "./crypto.ts";
import { all, get, run, withTransaction } from "./db.ts";
import { AppError } from "./errors.ts";
import { renderCostWorkbook } from "./excel.ts";
import { storeNewSource } from "./files.ts";
import { DEPT } from "./fixtures.ts";
import { addMoney } from "./money.ts";
import { parseMoney } from "./money.ts";
import { runPresetQuery } from "./preset-sql.ts";
import { USER } from "./fixtures.ts";
import { requiredText, requireUuid } from "./validate.ts";

const AGENT_DRAFTS = new Set([
  "structure_requirement",
  "open_opportunity",
  "draft_proposal",
  "draft_quote",
  "revise_quote",
  "open_project",
  "draft_tech_files",
  "draft_delivery",
]);

const SUMMARY_KEYS = new Set([
  "synthetic", "kind", "customerLabel", "requirementText", "facts", "gaps", "unknowns",
  "title", "summary", "assumptions", "risks", "totalAmount", "currency", "material", "labor",
  "overhead", "total", "note", "files", "orderId", "presetQuery", "queryRowCount", "accountName",
]);

type StepRow = {
  task_id: string;
  status: string;
  code: string;
  name: string;
  step_order: number;
  department_id: string;
  department_name: string;
  run_id: string;
  template_id: string;
  subject_id: string;
  run_status: string;
};

type HandoffRow = {
  id: string;
  task_id: string;
  delivery_version: number;
  deliverable_type: string;
  review_status: string;
  structured_payload_text: string | null;
  file_asset_id: string | null;
  file_version_id: string | null;
  step_code: string;
};

export type UiAction = { code: string; label: string; deliverableId?: string };

export type CaseView = {
  runId: string;
  status: string;
  intakeId: string;
  templateId: string;
  customerLabel: string;
  shellOnly: boolean;
  steps: Array<{
    order: number;
    code: string;
    name: string;
    status: string;
    departmentName: string;
    handoffs: Array<{ id: string; deliverableType: string; deliveryVersion: number; reviewStatus: string; summary?: Record<string, unknown> }>;
  }>;
  actions: UiAction[];
  waitingFor: string | null;
};

function humansOnly(actor: Actor): void {
  if (actor.agentId) throw new AppError(403, "agent_cannot_finalize", "拒绝访问");
}

function acted(actor: Actor): { actorType: "user" | "agent"; actorUserId: string | null; actorAgentId: string | null } {
  return actor.agentId
    ? { actorType: "agent", actorUserId: null, actorAgentId: actor.agentId }
    : { actorType: "user", actorUserId: actor.userId, actorAgentId: null };
}

function requirePending<T extends { review_status: string }>(row: T | undefined, message: string): asserts row is T {
  if (!row || row.review_status !== "pending") throw new AppError(409, "step_not_ready", message);
}

function setReview(db: DatabaseSync, id: string, reviewStatus: string, userId: string): void {
  run(db, "UPDATE handoff_deliverables SET review_status = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?", reviewStatus, userId, isoNow(), id);
}

function serial(prefix: string): string {
  return `${prefix}-${isoNow().replace(/\D/g, "").slice(0, 14)}-${randomBytes(2).toString("hex")}`;
}

function probe(db: DatabaseSync, actor: Actor, action: "read" | "create" | "update" | "approve", resourceType: string, resourceId: string): boolean {
  const behalf: Actor = actor.principalClass === "business_agent"
    ? { userId: actor.userId, username: actor.username, principalClass: "employee" }
    : actor;
  return authorize(db, behalf, { action, resourceType, resourceId }, { audit: false }).allowed;
}

function loadSteps(db: DatabaseSync, runId: string): StepRow[] {
  return all<StepRow>(
    db,
    `SELECT t.id AS task_id, t.status, s.code, s.name, s.step_order, s.owner_department_id AS department_id,
            d.name AS department_name, r.id AS run_id, r.template_id, r.subject_id, r.status AS run_status
     FROM workflow_runs r
     JOIN workflow_tasks t ON t.run_id = r.id
     JOIN workflow_steps s ON s.id = t.step_id
     JOIN departments d ON d.id = s.owner_department_id
     WHERE r.id = ?
     ORDER BY s.step_order`,
    runId,
  );
}

function loadHandoffs(db: DatabaseSync, runId: string): HandoffRow[] {
  return all<HandoffRow>(
    db,
    `SELECT h.id, h.task_id, h.delivery_version, h.deliverable_type, h.review_status, h.structured_payload_text,
            h.file_asset_id, h.file_version_id, s.code AS step_code
     FROM handoff_deliverables h
     JOIN workflow_tasks t ON t.id = h.task_id
     JOIN workflow_steps s ON s.id = t.step_id
     WHERE t.run_id = ?
     ORDER BY s.step_order, h.delivery_version`,
    runId,
  );
}

function canSee(db: DatabaseSync, actor: Actor, steps: StepRow[]): boolean {
  if (actor.principalClass === "super_admin" || actor.principalClass === "management_agent") {
    return authorize(db, actor, { action: "read", resourceType: "platform_admin", resourceId: null }, { audit: false }).allowed;
  }
  return steps.some((step, index) => {
    if (!probe(db, actor, "read", "department_work", step.department_id)) return false;
    if (step.status === "accepted" || step.step_order === 1) return true;
    return steps[index - 1]?.status === "accepted";
  });
}

function payloadOf(row: HandoffRow): Record<string, unknown> {
  if (!row.structured_payload_text) return {};
  return JSON.parse(row.structured_payload_text) as Record<string, unknown>;
}

function publicSummary(payload: Record<string, unknown>): Record<string, unknown> {
  const summary: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload)) {
    if (!SUMMARY_KEYS.has(key)) continue;
    if (key === "files" && Array.isArray(value)) {
      summary.files = value.map((file) => {
        const row = file as Record<string, unknown>;
        return { kind: row.kind, name: row.name, assetId: row.assetId, versionId: row.versionId };
      });
      continue;
    }
    summary[key] = value;
  }
  return summary;
}

function latest(handoffs: HandoffRow[], stepCode: string, type: string): HandoffRow | undefined {
  return handoffs.filter((row) => row.step_code === stepCode && row.deliverable_type === type).at(-1);
}

function stepBy(steps: StepRow[], code: string): StepRow {
  const step = steps.find((row) => row.code === code);
  if (!step) throw new AppError(500, "step_missing", "工作流节点缺失");
  return step;
}

function insertHandoff(db: DatabaseSync, input: {
  taskId: string;
  type: string;
  actor: Actor;
  payload: Record<string, unknown>;
  reviewStatus: "pending" | "accepted" | "rejected";
  fileAssetId?: string | null;
  fileVersionId?: string | null;
}): string {
  const current = get<{ n: number }>(db, "SELECT COALESCE(MAX(delivery_version), 0) AS n FROM handoff_deliverables WHERE task_id = ?", input.taskId);
  const id = randomUUID();
  const now = isoNow();
  run(
    db,
    `INSERT INTO handoff_deliverables (
      id, task_id, delivery_version, deliverable_type, file_asset_id, file_version_id, submitted_by_type,
      submitted_by, submitted_by_agent_id, structured_payload_text, review_status, reviewed_by, reviewed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    input.taskId,
    Number(current?.n ?? 0) + 1,
    input.type,
    input.fileAssetId ?? null,
    input.fileVersionId ?? null,
    input.actor.agentId ? "agent" : "user",
    input.actor.agentId ? null : input.actor.userId,
    input.actor.agentId ?? null,
    JSON.stringify({ ...input.payload, synthetic: true }),
    input.reviewStatus,
    input.reviewStatus === "pending" ? null : input.actor.userId,
    input.reviewStatus === "pending" ? null : now,
  );
  return id;
}

function setTask(db: DatabaseSync, taskId: string, status: string): void {
  if (status === "accepted") {
    run(db, "UPDATE workflow_tasks SET status = 'accepted', accepted_at = ? WHERE id = ?", isoNow(), taskId);
    return;
  }
  run(db, "UPDATE workflow_tasks SET status = ?, accepted_at = NULL WHERE id = ?", status, taskId);
}

function insertTaskScope(db: DatabaseSync, taskId: string, departmentId: string): void {
  withTransaction(db, () => {
    for (const action of ["read", "create", "update"] as const) {
      const id = randomUUID();
      run(
        db,
        `INSERT INTO permission_grants (
          id, subject_type, subject_id, resource_type, resource_id, action, effect, valid_from, granted_by, reason
        ) VALUES (?, 'task', ?, 'department_work', ?, ?, 'allow', ?, ?, 'workflow:current-step-scope')`,
        id,
        taskId,
        departmentId,
        action,
        isoNow(),
        USER.super,
      );
      recordAudit(db, { actorType: "system", action: "permission.granted", resourceType: "permission_grant", resourceId: id, decision: "completed", taskId, metadata: { reasonCode: "workflow:current-step-scope", action } });
    }
  });
}

function clearTaskScope(db: DatabaseSync, taskId: string): void {
  const rows = all<{ id: string }>(
    db,
    `SELECT id FROM permission_grants
     WHERE subject_type = 'task' AND subject_id = ? AND revoked_at IS NULL AND reason = 'workflow:current-step-scope'`,
    taskId,
  );
  if (rows.length === 0) return;
  withTransaction(db, () => {
    for (const row of rows) {
      run(db, "UPDATE permission_grants SET revoked_at = ?, revoked_by = ? WHERE id = ?", isoNow(), USER.super, row.id);
      recordAudit(db, { actorType: "system", action: "permission.revoked", resourceType: "permission_grant", resourceId: row.id, decision: "completed", taskId, metadata: { reasonCode: "workflow:current-step-scope" } });
    }
  });
}

function withAgent<T>(db: DatabaseSync, actor: Actor, taskId: string, departmentId: string, fn: (actor: Actor) => T): T {
  if (actor.principalClass !== "business_agent" || !actor.agentId) return fn(actor);
  const agent = get<{ owner_department_id: string | null }>(db, "SELECT owner_department_id FROM agents WHERE id = ?", actor.agentId);
  if (!agent || agent.owner_department_id !== departmentId) throw new AppError(403, "agent_department_mismatch", "拒绝访问");
  insertTaskScope(db, taskId, departmentId);
  try {
    return fn({ ...actor, taskId });
  } finally {
    clearTaskScope(db, taskId);
  }
}

function requireOpen(steps: StepRow[]): void {
  if (steps[0]?.run_status === "completed") throw new AppError(409, "case_closed", "这个案例已经结束");
}

function confirmationExists(db: DatabaseSync, deliverableId: string): boolean {
  return Boolean(get(
    db,
    `SELECT id FROM audit_events
     WHERE action = 'quote.customer_confirmed' AND resource_type = 'handoff_deliverable'
       AND resource_id = ? AND decision = 'completed' LIMIT 1`,
    deliverableId,
  ));
}

export function canCreateIntake(db: DatabaseSync, actor: Actor): boolean {
  return probe(db, actor, "create", "department_work", DEPT.customer_service);
}

export function createIntake(db: DatabaseSync, actor: Actor, input: { customerLabel?: unknown; requirementText?: unknown }): { intakeId: string; runId: string } {
  humansOnly(actor);
  const customerLabel = requiredText(input.customerLabel, "客户展示名", 80);
  const requirementText = requiredText(input.requirementText, "需求文本");
  assertCan(db, actor, { action: "create", resourceType: "department_work", resourceId: DEPT.customer_service });
  const template = get<{ id: string }>(
    db,
    `SELECT id FROM workflow_templates
     WHERE code = 'exhaust-aftertreatment' AND status = 'published'
     ORDER BY version DESC LIMIT 1`,
  );
  if (!template) throw new AppError(500, "template_missing", "没有已发布的演示工作流");
  const steps = all<{ id: string; owner_department_id: string; step_order: number }>(
    db,
    "SELECT id, owner_department_id, step_order FROM workflow_steps WHERE template_id = ? ORDER BY step_order",
    template.id,
  );
  if (steps.length !== 13) throw new AppError(500, "template_invalid", "演示工作流必须是 13 个节点");
  const intakeId = randomUUID();
  const runId = randomUUID();
  withTransaction(db, () => {
    run(
      db,
      `INSERT INTO customer_requirement_intakes (id, intake_number, customer_label, requirement_text, source_type, status, submitted_by_user_id)
       VALUES (?, ?, ?, ?, 'demo_form', 'submitted', ?)`,
      intakeId,
      serial("SYN-IN"),
      customerLabel,
      requirementText,
      actor.userId,
    );
    run(
      db,
      `INSERT INTO workflow_runs (id, template_id, subject_type, subject_id, status, started_by)
       VALUES (?, ?, 'customer_requirement_intake', ?, 'active', ?)`,
      runId,
      template.id,
      intakeId,
      actor.userId,
    );
    for (const step of steps) {
      const taskId = randomUUID();
      run(
        db,
        `INSERT INTO workflow_tasks (id, run_id, step_id, owner_department_id, project_group_id, status)
         VALUES (?, ?, ?, ?, '40000000-0000-4000-8000-000000000001', 'queued')`,
        taskId,
        runId,
        step.id,
        step.owner_department_id,
      );
      if (step.step_order === 1) {
        insertHandoff(db, {
          taskId,
          type: "intake_record",
          actor,
          reviewStatus: "accepted",
          payload: { kind: "intake", customerLabel, requirementText, note: "内部人员代录的合成需求" },
        });
        setTask(db, taskId, "accepted");
      }
    }
    recordAudit(db, { actorType: "user", actorUserId: actor.userId, action: "intake.created", resourceType: "customer_requirement_intake", resourceId: intakeId, decision: "completed", metadata: { runId, synthetic: true } });
  });
  return { intakeId, runId };
}

export function listCases(db: DatabaseSync, actor: Actor): Array<{ runId: string; status: string; customerLabel: string; currentStep: string | null }> {
  const runs = all<{ id: string }>(db, "SELECT id FROM workflow_runs ORDER BY started_at");
  const visible = [];
  for (const run of runs) {
    const steps = loadSteps(db, run.id);
    if (!canSee(db, actor, steps)) continue;
    const intake = get<{ customer_label: string }>(db, "SELECT customer_label FROM customer_requirement_intakes WHERE id = ?", steps[0]?.subject_id ?? "");
    const current = steps.find((step) => step.status !== "accepted");
    const shell = actor.principalClass === "super_admin" || actor.principalClass === "management_agent";
    visible.push({
      runId: run.id,
      status: steps[0]?.run_status ?? "active",
      customerLabel: shell ? "合成案例" : intake?.customer_label ?? "合成案例",
      currentStep: current?.name ?? "已完成",
    });
  }
  return visible;
}

export function getCase(db: DatabaseSync, actor: Actor, runId: string): CaseView {
  const steps = loadSteps(db, runId);
  if (steps.length === 0 || !canSee(db, actor, steps)) throw new AppError(403, "no_matching_allow", "拒绝访问");
  const shellOnly = actor.principalClass === "super_admin" || actor.principalClass === "management_agent";
  const handoffs = loadHandoffs(db, runId);
  const intake = get<{ customer_label: string }>(db, "SELECT customer_label FROM customer_requirement_intakes WHERE id = ?", steps[0]?.subject_id ?? "");
  const current = steps.find((step) => step.status !== "accepted");
  const actions = shellOnly ? [] : availableActions(db, actor, steps, handoffs);
  const viewSteps = steps.map((step, index) => {
    const previousAccepted = steps[index - 1]?.status === "accepted";
    const own = probe(db, actor, "read", "department_work", step.department_id);
    const inputToMine = Boolean(current && steps[index + 1]?.task_id === current.task_id && previousAccepted && probe(db, actor, "read", "department_work", current.department_id));
    return {
      order: step.step_order,
      code: step.code,
      name: step.name,
      status: step.status,
      departmentName: step.department_name,
      handoffs: handoffs.filter((row) => row.task_id === step.task_id).map((row) => {
        const special = (row.deliverable_type === "quote" && row.review_status === "accepted" && probe(db, actor, "create", "quote_confirmation", DEPT.customer_service))
          || (row.deliverable_type === "delivery_pack" && probe(db, actor, "approve", "acceptance_record", DEPT.customer_service));
        const show = !shellOnly && (own || inputToMine || special);
        return {
          id: row.id,
          deliverableType: row.deliverable_type,
          deliveryVersion: row.delivery_version,
          reviewStatus: row.review_status,
          ...(show ? { summary: publicSummary(payloadOf(row)) } : {}),
        };
      }),
    };
  });
  return {
    runId,
    status: steps[0]?.run_status ?? "active",
    intakeId: steps[0]?.subject_id ?? "",
    templateId: steps[0]?.template_id ?? "",
    customerLabel: shellOnly ? "" : intake?.customer_label ?? "",
    shellOnly,
    steps: viewSteps,
    actions,
    waitingFor: actions.length === 0 && current ? (current.status === "review" ? "授权人员" : current.department_name) : null,
  };
}

function availableActions(db: DatabaseSync, actor: Actor, steps: StepRow[], handoffs: HandoffRow[]): UiAction[] {
  const current = steps.find((step) => step.status !== "accepted");
  if (!current || steps[0]?.run_status === "completed") return [];
  const actions: UiAction[] = [];
  const canUpdate = probe(db, actor, "update", "department_work", current.department_id);
  if (current.code === "cs_structure" && canUpdate) actions.push({ code: "structure_requirement", label: "提交整理结果" });
  if (current.code === "sales_opportunity" && canUpdate) actions.push({ code: "open_opportunity", label: "建立客户档案和商机" });
  if (current.code === "tech_proposal") {
    const proposal = latest(handoffs, "tech_proposal", "technical_proposal");
    if (canUpdate && (!proposal || proposal.review_status === "rejected")) actions.push({ code: "draft_proposal", label: "提交方案草稿" });
    if (proposal?.review_status === "pending" && probe(db, actor, "approve", "tech_review", DEPT.technology)) {
      actions.push({ code: "confirm_proposal", label: "确认技术方案", deliverableId: proposal.id });
    }
  }
  if (current.code === "sales_quote" && canUpdate) actions.push({ code: "draft_quote", label: "保存报价版本" });
  if (current.code === "finance_cost" && canUpdate) actions.push({ code: "cost_assist", label: "处理固定成本模板" });
  if (current.code === "quote_approval") {
    const quote = latest(handoffs, "sales_quote", "quote");
    if (quote?.review_status === "rejected" && probe(db, actor, "update", "department_work", DEPT.sales)) {
      actions.push({ code: "revise_quote", label: "提交新的报价版本" });
    }
    if (quote?.review_status === "pending" && probe(db, actor, "approve", "quote_review", DEPT.sales)) {
      actions.push({ code: "approve_quote", label: "批准报价", deliverableId: quote.id });
      actions.push({ code: "reject_quote", label: "退回报价", deliverableId: quote.id });
    }
  }
  if (current.code === "order_record") {
    const quote = latest(handoffs, "sales_quote", "quote");
    if (quote?.review_status === "accepted" && !confirmationExists(db, quote.id) && probe(db, actor, "create", "quote_confirmation", DEPT.customer_service)) {
      actions.push({ code: "record_quote_confirmation", label: "记录客户报价确认", deliverableId: quote.id });
    }
    if (quote?.review_status === "accepted" && confirmationExists(db, quote.id) && probe(db, actor, "approve", "order_confirm", DEPT.sales)) {
      actions.push({ code: "create_order", label: "创建订单", deliverableId: quote.id });
    }
  }
  if (current.code === "tech_project" && canUpdate) actions.push({ code: "open_project", label: "建立项目任务" });
  if (current.code === "tech_documents" && canUpdate) actions.push({ code: "draft_tech_files", label: "提交技术文件草稿" });
  if (current.code === "tech_review") {
    const pack = latest(handoffs, "tech_documents", "tech_package");
    if (pack?.review_status === "pending" && probe(db, actor, "approve", "tech_review", DEPT.technology)) {
      actions.push({ code: "review_tech_accept", label: "通过技术成果", deliverableId: pack.id });
      actions.push({ code: "review_tech_reject", label: "驳回技术成果", deliverableId: pack.id });
    }
  }
  if (current.code === "delivery_pack") {
    const pack = latest(handoffs, "delivery_pack", "delivery_pack");
    if (canUpdate && (!pack || pack.review_status === "rejected")) actions.push({ code: "draft_delivery", label: "生成交付包草稿" });
    if (pack?.review_status === "pending" && probe(db, actor, "approve", "tech_review", DEPT.technology)) {
      actions.push({ code: "confirm_delivery", label: "确认交付包", deliverableId: pack.id });
    }
  }
  if (current.code === "acceptance") {
    const pack = latest(handoffs, "delivery_pack", "delivery_pack");
    if (pack?.review_status === "accepted" && probe(db, actor, "approve", "acceptance_record", DEPT.customer_service)) {
      actions.push({ code: "record_acceptance", label: "记录客户验收", deliverableId: pack.id });
    }
  }
  return actions;
}

export function applyCaseAction(db: DatabaseSync, dataRoot: string, actor: Actor, runId: string, body: Record<string, unknown>): CaseView {
  const code = String(body.action ?? "");
  if (actor.principalClass === "business_agent" && !AGENT_DRAFTS.has(code)) {
    throw new AppError(403, "agent_cannot_finalize", "拒绝访问");
  }
  const steps = loadSteps(db, runId);
  if (steps.length === 0) throw new AppError(403, "no_matching_allow", "拒绝访问");
  requireOpen(steps);
  if (code === "structure_requirement") structure(db, actor, steps, body);
  else if (code === "open_opportunity") openOpportunity(db, actor, steps, body);
  else if (code === "draft_proposal") draftProposal(db, actor, steps, body);
  else if (code === "confirm_proposal") confirmProposal(db, actor, steps, body);
  else if (code === "draft_quote") draftQuote(db, actor, steps, body, false);
  else if (code === "revise_quote") draftQuote(db, actor, steps, body, true);
  else if (code === "cost_assist") costAssist(db, dataRoot, actor, steps, body);
  else if (code === "approve_quote" || code === "reject_quote") decideQuote(db, actor, steps, body, code === "approve_quote" ? "accepted" : "rejected");
  else if (code === "record_quote_confirmation") recordConfirmation(db, actor, steps, body);
  else if (code === "create_order") createOrder(db, actor, steps, body);
  else if (code === "open_project") openProject(db, actor, steps);
  else if (code === "draft_tech_files") draftTechFiles(db, dataRoot, actor, steps, body);
  else if (code === "review_tech_accept" || code === "review_tech_reject") reviewTech(db, actor, steps, body, code === "review_tech_accept" ? "accepted" : "rejected");
  else if (code === "draft_delivery") draftDelivery(db, dataRoot, actor, steps);
  else if (code === "confirm_delivery") confirmDelivery(db, actor, steps, body);
  else if (code === "record_acceptance") recordAcceptance(db, actor, steps, body);
  else throw new AppError(400, "unknown_action", "没有这个动作");
  return getCase(db, actor.principalClass === "business_agent"
    ? { userId: actor.userId, username: actor.username, principalClass: "employee" }
    : actor, runId);
}

function structure(db: DatabaseSync, actor: Actor, steps: StepRow[], body: Record<string, unknown>): void {
  const step = stepBy(steps, "cs_structure");
  withAgent(db, actor, step.task_id, step.department_id, (scoped) => {
    assertCan(db, scoped, { action: "update", resourceType: "department_work", resourceId: step.department_id });
    const facts = requiredText(body.facts, "事实");
    const gaps = requiredText(body.gaps, "缺项");
    const unknowns = requiredText(body.unknowns, "待确认");
    withTransaction(db, () => {
      if (step.status === "accepted") throw new AppError(409, "step_not_ready", "这个节点已经完成");
      insertHandoff(db, { taskId: step.task_id, type: "structured_requirement", actor: scoped, reviewStatus: "accepted", payload: { kind: "structured_requirement", facts, gaps, unknowns } });
      setTask(db, step.task_id, "accepted");
      run(db, "UPDATE customer_requirement_intakes SET status = 'triaged', updated_at = ? WHERE id = ?", isoNow(), step.subject_id);
      recordAudit(db, { ...acted(scoped), action: "requirement.structured", resourceType: "customer_requirement_intake", resourceId: step.subject_id, decision: "completed", taskId: step.task_id, metadata: { behalfUserId: scoped.userId } });
    });
  });
}

function openOpportunity(db: DatabaseSync, actor: Actor, steps: StepRow[], body: Record<string, unknown>): void {
  const step = stepBy(steps, "sales_opportunity");
  withAgent(db, actor, step.task_id, step.department_id, (scoped) => {
    assertCan(db, scoped, { action: "create", resourceType: "department_work", resourceId: step.department_id });
    const accountName = requiredText(body.accountName, "客户档案名", 80);
    const title = requiredText(body.title, "商机标题", 120);
    const summary = requiredText(body.summary, "需求摘要");
    withTransaction(db, () => {
      const intake = get<{ id: string }>(db, "SELECT id FROM customer_requirement_intakes WHERE id = ?", step.subject_id);
      if (!intake) throw new AppError(409, "step_not_ready", "找不到需求");
      const accountId = randomUUID();
      const opportunityId = randomUUID();
      run(db, `INSERT INTO business_accounts (id, account_code, legal_name, status, classification, created_by) VALUES (?, ?, ?, 'prospect', 'internal', ?)`, accountId, serial("SYN-AC"), accountName, scoped.userId);
      run(db, `INSERT INTO business_account_roles (account_id, role_code, valid_from) VALUES (?, 'customer', ?)`, accountId, isoNow());
      run(
        db,
        `INSERT INTO sales_opportunities (id, opportunity_number, source_intake_id, customer_account_id, title, requirement_summary, status, owner_department_id, owner_user_id, created_by)
         VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?, ?)`,
        opportunityId,
        serial("SYN-OP"),
        intake.id,
        accountId,
        title,
        summary,
        DEPT.sales,
        scoped.userId,
        scoped.userId,
      );
      run(db, "UPDATE customer_requirement_intakes SET status = 'linked', customer_account_id = ?, updated_at = ? WHERE id = ?", accountId, isoNow(), intake.id);
      insertHandoff(db, { taskId: step.task_id, type: "opportunity", actor: scoped, reviewStatus: "accepted", payload: { kind: "opportunity", accountName, title, summary } });
      setTask(db, step.task_id, "accepted");
      recordAudit(db, { ...acted(scoped), action: "opportunity.opened", resourceType: "sales_opportunity", resourceId: opportunityId, decision: "completed", taskId: step.task_id, metadata: { accountId } });
    });
  });
}

function draftProposal(db: DatabaseSync, actor: Actor, steps: StepRow[], body: Record<string, unknown>): void {
  const step = stepBy(steps, "tech_proposal");
  withAgent(db, actor, step.task_id, step.department_id, (scoped) => {
    assertCan(db, scoped, { action: "update", resourceType: "department_work", resourceId: step.department_id });
    const summary = requiredText(body.summary, "方案摘要");
    const assumptions = requiredText(body.assumptions, "假设");
    const risks = requiredText(body.risks, "风险");
    withTransaction(db, () => {
      insertHandoff(db, {
        taskId: step.task_id,
        type: "technical_proposal",
        actor: scoped,
        reviewStatus: "pending",
        payload: { kind: "technical_proposal", summary, assumptions, risks, note: "未确认参数不得当作已验证事实。" },
      });
      setTask(db, step.task_id, "review");
      recordAudit(db, { ...acted(scoped), action: "proposal.drafted", resourceType: "handoff_deliverable", decision: "completed", taskId: step.task_id });
    });
  });
}

function confirmProposal(db: DatabaseSync, actor: Actor, steps: StepRow[], body: Record<string, unknown>): void {
  const step = stepBy(steps, "tech_proposal");
  const deliverableId = requireUuid(body.deliverableId, "交付物");
  assertCan(db, actor, { action: "approve", resourceType: "tech_review", resourceId: DEPT.technology });
  withTransaction(db, () => {
    const row = get<{ id: string; review_status: string }>(db, "SELECT id, review_status FROM handoff_deliverables WHERE id = ? AND task_id = ? AND deliverable_type = 'technical_proposal'", deliverableId, step.task_id);
    requirePending(row, "没有待确认的方案");
    setReview(db, row.id, "accepted", actor.userId);
    setTask(db, step.task_id, "accepted");
    recordAudit(db, { actorType: "user", actorUserId: actor.userId, action: "proposal.confirmed", resourceType: "handoff_deliverable", resourceId: row.id, decision: "completed", taskId: step.task_id });
  });
}

function draftQuote(db: DatabaseSync, actor: Actor, steps: StepRow[], body: Record<string, unknown>, revision: boolean): void {
  const step = stepBy(steps, revision ? "quote_approval" : "sales_quote");
  const quoteStep = stepBy(steps, "sales_quote");
  withAgent(db, actor, quoteStep.task_id, DEPT.sales, (scoped) => {
    assertCan(db, scoped, { action: "update", resourceType: "department_work", resourceId: DEPT.sales });
    const totalAmount = requiredText(body.totalAmount, "报价金额", 20);
    parseMoney(totalAmount);
    withTransaction(db, () => {
      const proposal = get(db, "SELECT t.status FROM workflow_tasks t JOIN workflow_steps s ON s.id = t.step_id WHERE t.run_id = ? AND s.code = 'tech_proposal'", steps[0]?.run_id);
      if (!proposal || (proposal as { status: string }).status !== "accepted") throw new AppError(409, "step_not_ready", "技术方案尚未确认");
      if (revision) {
        const latestQuote = get<{ review_status: string }>(db, `SELECT h.review_status FROM handoff_deliverables h WHERE h.task_id = ? AND h.deliverable_type = 'quote' ORDER BY h.delivery_version DESC LIMIT 1`, quoteStep.task_id);
        if (latestQuote?.review_status !== "rejected") throw new AppError(409, "step_not_ready", "当前报价不是退回状态");
      }
      const opportunity = get<{ id: string; customer_account_id: string }>(db, "SELECT id, customer_account_id FROM sales_opportunities WHERE source_intake_id = ?", steps[0]?.subject_id ?? "");
      if (!opportunity) throw new AppError(409, "step_not_ready", "还没有商机");
      insertHandoff(db, {
        taskId: quoteStep.task_id,
        type: "quote",
        actor: scoped,
        reviewStatus: "pending",
        payload: { kind: "quote", totalAmount, currency: "CNY", customerAccountId: opportunity.customer_account_id, opportunityId: opportunity.id, note: "合成演示数字，不是真实报价" },
      });
      setTask(db, quoteStep.task_id, "accepted");
      setTask(db, stepBy(steps, "quote_approval").task_id, "review");
      recordAudit(db, { ...acted(scoped), action: revision ? "quote.revised" : "quote.drafted", resourceType: "handoff_deliverable", decision: "completed", taskId: quoteStep.task_id, metadata: { synthetic: true } });
    });
  });
  void step;
}

function costAssist(db: DatabaseSync, dataRoot: string, actor: Actor, steps: StepRow[], body: Record<string, unknown>): void {
  humansOnly(actor);
  const step = stepBy(steps, "finance_cost");
  assertCan(db, actor, { action: "update", resourceType: "department_work", resourceId: DEPT.finance });
  if (stepBy(steps, "sales_quote").status !== "accepted") throw new AppError(409, "step_not_ready", "报价版本尚未保存");
  const material = requiredText(body.material, "材料", 20);
  const labor = requiredText(body.labor, "人工", 20);
  const overhead = requiredText(body.overhead, "制造费用", 20);
  const workbook = renderCostWorkbook({ material, labor, overhead });
  const total = addMoney(addMoney(material, labor), overhead);
  const query = runPresetQuery(db, actor, "intake_status", { intakeId: steps[0]?.subject_id ?? "" });
  withTransaction(db, () => {
    const stored = storeNewSource(db, dataRoot, { name: "合成成本表.xml", bytes: Buffer.from(workbook), mediaType: "application/xml", actor, summary: "固定成本模板输出" });
    insertHandoff(db, {
      taskId: step.task_id,
      type: "cost_summary",
      actor,
      reviewStatus: "accepted",
      fileAssetId: stored.assetId,
      fileVersionId: stored.versionId,
      payload: { kind: "cost_summary", material, labor, overhead, total, presetQuery: query.name, queryRowCount: query.count, note: "合成演示成本，不是真实成本。未执行宏，未接受任意 SQL。" },
    });
    const digest = sha256(JSON.stringify({ material, labor, overhead }));
    run(
      db,
      `INSERT INTO tool_invocations (
        id, tool_id, user_id, task_id, permission_decision, tool_purpose_snapshot, request_summary_redacted, request_digest, result_summary_redacted, status
      ) VALUES (?, '80000000-0000-4000-8000-000000000001', ?, ?, 'allowed', '固定模板成本辅助', 'preset intake_status', ?, ?, 'succeeded')`,
      randomUUID(),
      actor.userId,
      step.task_id,
      digest,
      `rows:${query.count}`,
    );
    setTask(db, step.task_id, "accepted");
    recordAudit(db, { actorType: "user", actorUserId: actor.userId, action: "cost.processed", resourceType: "handoff_deliverable", decision: "completed", taskId: step.task_id, metadata: { query: "intake_status", queryRowCount: query.count, synthetic: true } });
  });
}

function decideQuote(db: DatabaseSync, actor: Actor, steps: StepRow[], body: Record<string, unknown>, reviewStatus: "accepted" | "rejected"): void {
  const step = stepBy(steps, "quote_approval");
  const deliverableId = requireUuid(body.deliverableId, "报价");
  const cost = stepBy(steps, "finance_cost");
  const proposal = stepBy(steps, "tech_proposal");
  assertCan(db, actor, {
    action: "approve",
    resourceType: "quote_review",
    resourceId: DEPT.sales,
    operation: "quote.approve",
    workflowPrerequisiteSatisfied: cost.status === "accepted" && proposal.status === "accepted",
  });
  withTransaction(db, () => {
    const row = get<{ id: string; review_status: string }>(db, "SELECT id, review_status FROM handoff_deliverables WHERE id = ? AND deliverable_type = 'quote'", deliverableId);
    requirePending(row, "没有待审批的报价版本");
    setReview(db, row.id, reviewStatus, actor.userId);
    setTask(db, step.task_id, reviewStatus === "accepted" ? "accepted" : "rejected");
    recordAudit(db, { actorType: "user", actorUserId: actor.userId, action: reviewStatus === "accepted" ? "quote.approved" : "quote.rejected", resourceType: "handoff_deliverable", resourceId: row.id, decision: "completed", taskId: step.task_id });
  });
}

function recordConfirmation(db: DatabaseSync, actor: Actor, steps: StepRow[], body: Record<string, unknown>): void {
  humansOnly(actor);
  const deliverableId = requireUuid(body.deliverableId, "报价");
  assertCan(db, actor, { action: "create", resourceType: "quote_confirmation", resourceId: DEPT.customer_service });
  const row = get<{ review_status: string }>(db, "SELECT review_status FROM handoff_deliverables WHERE id = ? AND deliverable_type = 'quote'", deliverableId);
  if (!row || row.review_status !== "accepted") throw new AppError(409, "step_not_ready", "只能确认已批准的报价");
  if (confirmationExists(db, deliverableId)) throw new AppError(409, "already_recorded", "报价确认已经记录");
  recordAudit(db, { actorType: "user", actorUserId: actor.userId, action: "quote.customer_confirmed", resourceType: "handoff_deliverable", resourceId: deliverableId, decision: "completed", taskId: stepBy(steps, "order_record").task_id, metadata: { synthetic: true, source: "internal_demo" } });
}

function createOrder(db: DatabaseSync, actor: Actor, steps: StepRow[], body: Record<string, unknown>): void {
  humansOnly(actor);
  const deliverableId = requireUuid(body.deliverableId, "报价");
  const confirmed = confirmationExists(db, deliverableId);
  assertCan(db, actor, {
    action: "approve",
    resourceType: "order_confirm",
    resourceId: DEPT.sales,
    operation: "order.confirm",
    workflowPrerequisiteSatisfied: confirmed,
  });
  withTransaction(db, () => {
    const quote = get<{ id: string; review_status: string; structured_payload_text: string }>(
      db,
      "SELECT id, review_status, structured_payload_text FROM handoff_deliverables WHERE id = ? AND deliverable_type = 'quote'",
      deliverableId,
    );
    if (!quote || quote.review_status !== "accepted") throw new AppError(409, "step_not_ready", "订单必须引用已批准的报价版本");
    const payload = JSON.parse(quote.structured_payload_text) as { customerAccountId?: string; opportunityId?: string; totalAmount?: string; currency?: string };
    const opportunity = get<{ id: string; customer_account_id: string }>(db, "SELECT id, customer_account_id FROM sales_opportunities WHERE source_intake_id = ?", steps[0]?.subject_id ?? "");
    if (!opportunity || payload.opportunityId !== opportunity.id || payload.customerAccountId !== opportunity.customer_account_id || payload.currency !== "CNY" || !payload.totalAmount) {
      throw new AppError(409, "quote_mismatch", "报价版本与客户或商机不一致");
    }
    parseMoney(payload.totalAmount);
    const orderId = randomUUID();
    run(
      db,
      `INSERT INTO sales_orders (
        id, order_number, customer_account_id, opportunity_id, approved_quote_deliverable_id, status, currency, total_amount, owner_department_id, created_by, confirmed_at
      ) VALUES (?, ?, ?, ?, ?, 'confirmed', 'CNY', ?, ?, ?, ?)`,
      orderId,
      serial("SYN-SO"),
      opportunity.customer_account_id,
      opportunity.id,
      quote.id,
      payload.totalAmount,
      DEPT.sales,
      actor.userId,
      isoNow(),
    );
    insertHandoff(db, { taskId: stepBy(steps, "order_record").task_id, type: "sales_order", actor, reviewStatus: "accepted", payload: { kind: "sales_order", orderId, totalAmount: payload.totalAmount, currency: "CNY" } });
    setTask(db, stepBy(steps, "order_record").task_id, "accepted");
    recordAudit(db, { actorType: "user", actorUserId: actor.userId, action: "order.created", resourceType: "sales_order", resourceId: orderId, decision: "completed", taskId: stepBy(steps, "order_record").task_id, metadata: { approvedQuoteDeliverableId: quote.id } });
  });
}

function openProject(db: DatabaseSync, actor: Actor, steps: StepRow[]): void {
  const step = stepBy(steps, "tech_project");
  withAgent(db, actor, step.task_id, step.department_id, (scoped) => {
    assertCan(db, scoped, { action: "update", resourceType: "department_work", resourceId: step.department_id });
    withTransaction(db, () => {
      const order = get<{ id: string }>(db, "SELECT so.id FROM sales_orders so JOIN sales_opportunities o ON o.id = so.opportunity_id WHERE o.source_intake_id = ?", steps[0]?.subject_id ?? "");
      if (!order) throw new AppError(409, "step_not_ready", "还没有订单");
      insertHandoff(db, { taskId: step.task_id, type: "project_task", actor: scoped, reviewStatus: "accepted", payload: { kind: "project_task", orderId: order.id, note: "最小项目任务。不控制生产设备。" } });
      setTask(db, step.task_id, "accepted");
      recordAudit(db, { ...acted(scoped), action: "project.opened", resourceType: "workflow_task", resourceId: step.task_id, decision: "completed", taskId: step.task_id, metadata: { orderId: order.id } });
    });
  });
}

function draftTechFiles(db: DatabaseSync, dataRoot: string, actor: Actor, steps: StepRow[], body: Record<string, unknown>): void {
  const step = stepBy(steps, "tech_documents");
  withAgent(db, actor, step.task_id, step.department_id, (scoped) => {
    assertCan(db, scoped, { action: "update", resourceType: "department_work", resourceId: step.department_id });
    const notes = {
      bom: requiredText(body.bomNote, "BOM 说明"),
      spec: requiredText(body.specNote, "技术文件说明"),
      test: requiredText(body.testNote, "测试报告说明"),
    };
    withTransaction(db, () => {
      const files = [
        ["bom", "合成BOM.txt", notes.bom],
        ["spec", "合成技术文件.txt", notes.spec],
        ["test", "合成测试报告.txt", notes.test],
      ].map(([kind, name, note]) => {
        const stored = storeNewSource(db, dataRoot, {
          name: name ?? "file.txt",
          bytes: Buffer.from(`${note}\n参数未确认，不得当作已验证事实。\n标记：SYNTHETIC\n`, "utf8"),
          mediaType: "text/plain",
          actor: scoped,
          summary: "技术草稿",
        });
        return { kind, name, assetId: stored.assetId, versionId: stored.versionId };
      });
      const first = files[0];
      insertHandoff(db, {
        taskId: step.task_id,
        type: "tech_package",
        actor: scoped,
        reviewStatus: "pending",
        fileAssetId: first?.assetId,
        fileVersionId: first?.versionId,
        payload: { kind: "tech_package", files, note: "草稿待人工审查" },
      });
      setTask(db, step.task_id, "accepted");
      setTask(db, stepBy(steps, "tech_review").task_id, "review");
      recordAudit(db, { ...acted(scoped), action: "tech_files.drafted", resourceType: "handoff_deliverable", decision: "completed", taskId: step.task_id });
    });
  });
}

function reviewTech(db: DatabaseSync, actor: Actor, steps: StepRow[], body: Record<string, unknown>, reviewStatus: "accepted" | "rejected"): void {
  const deliverableId = requireUuid(body.deliverableId, "技术包");
  assertCan(db, actor, { action: "approve", resourceType: "tech_review", resourceId: DEPT.technology, operation: "delivery.review", workflowPrerequisiteSatisfied: true });
  withTransaction(db, () => {
    const row = get<{ id: string; review_status: string; task_id: string }>(db, "SELECT id, review_status, task_id FROM handoff_deliverables WHERE id = ? AND deliverable_type = 'tech_package'", deliverableId);
    requirePending(row, "没有待审查的技术包");
    setReview(db, row.id, reviewStatus, actor.userId);
    if (reviewStatus === "accepted") setTask(db, stepBy(steps, "tech_review").task_id, "accepted");
    else {
      setTask(db, stepBy(steps, "tech_documents").task_id, "in_progress");
      setTask(db, stepBy(steps, "tech_review").task_id, "queued");
    }
    recordAudit(db, { actorType: "user", actorUserId: actor.userId, action: reviewStatus === "accepted" ? "tech.review_accepted" : "tech.review_rejected", resourceType: "handoff_deliverable", resourceId: row.id, decision: "completed", taskId: stepBy(steps, "tech_review").task_id });
  });
}

function draftDelivery(db: DatabaseSync, dataRoot: string, actor: Actor, steps: StepRow[]): void {
  const step = stepBy(steps, "delivery_pack");
  withAgent(db, actor, step.task_id, step.department_id, (scoped) => {
    assertCan(db, scoped, { action: "update", resourceType: "department_work", resourceId: step.department_id });
    withTransaction(db, () => {
      const pack = get<{ structured_payload_text: string; review_status: string }>(
        db,
        `SELECT h.structured_payload_text, h.review_status FROM handoff_deliverables h
         JOIN workflow_tasks t ON t.id = h.task_id
         JOIN workflow_steps s ON s.id = t.step_id
         WHERE t.run_id = ? AND s.code = 'tech_documents' AND h.deliverable_type = 'tech_package'
         ORDER BY h.delivery_version DESC LIMIT 1`,
        steps[0]?.run_id,
      );
      if (!pack || pack.review_status !== "accepted") throw new AppError(409, "step_not_ready", "技术成果尚未通过审查");
      const parsed = JSON.parse(pack.structured_payload_text) as { files?: Array<{ name?: string; versionId?: string }> };
      const lines = ["合成交付包", "标记：SYNTHETIC", "以下为已审查版本，不含真实产品参数。"];
      for (const file of parsed.files ?? []) {
        lines.push(`${file.name ?? "文件"} ${file.versionId ?? ""}`);
      }
      const stored = storeNewSource(db, dataRoot, { name: "合成交付包.txt", bytes: Buffer.from(lines.join("\n"), "utf8"), mediaType: "text/plain", actor: scoped, summary: "交付包草稿" });
      insertHandoff(db, { taskId: step.task_id, type: "delivery_pack", actor: scoped, reviewStatus: "pending", fileAssetId: stored.assetId, fileVersionId: stored.versionId, payload: { kind: "delivery_pack", files: parsed.files ?? [], note: "待人工确认。Agent 不能宣布交付完成。" } });
      setTask(db, step.task_id, "review");
      recordAudit(db, { ...acted(scoped), action: "delivery.drafted", resourceType: "handoff_deliverable", decision: "completed", taskId: step.task_id });
    });
  });
}

function confirmDelivery(db: DatabaseSync, actor: Actor, steps: StepRow[], body: Record<string, unknown>): void {
  const deliverableId = requireUuid(body.deliverableId, "交付包");
  assertCan(db, actor, { action: "approve", resourceType: "tech_review", resourceId: DEPT.technology, operation: "delivery.review", workflowPrerequisiteSatisfied: true });
  withTransaction(db, () => {
    const row = get<{ id: string; review_status: string }>(db, "SELECT id, review_status FROM handoff_deliverables WHERE id = ? AND task_id = ? AND deliverable_type = 'delivery_pack'", deliverableId, stepBy(steps, "delivery_pack").task_id);
    requirePending(row, "没有待确认的交付包");
    setReview(db, row.id, "accepted", actor.userId);
    setTask(db, stepBy(steps, "delivery_pack").task_id, "accepted");
    recordAudit(db, { actorType: "user", actorUserId: actor.userId, action: "delivery.confirmed", resourceType: "handoff_deliverable", resourceId: row.id, decision: "completed", taskId: stepBy(steps, "delivery_pack").task_id });
  });
}

function recordAcceptance(db: DatabaseSync, actor: Actor, steps: StepRow[], body: Record<string, unknown>): void {
  const deliverableId = requireUuid(body.deliverableId, "交付包");
  const decision = body.decision === "rejected" ? "rejected" : body.decision === "accepted" ? "accepted" : "";
  if (!decision) throw new AppError(400, "invalid_field", "验收结论无效");
  const summary = requiredText(body.summary, "验收说明");
  const deliveryAccepted = latestAccepted(db, steps[0]?.run_id ?? "", "delivery_pack");
  assertCan(db, actor, {
    action: "approve",
    resourceType: "acceptance_record",
    resourceId: DEPT.customer_service,
    operation: "acceptance.record",
    workflowPrerequisiteSatisfied: deliveryAccepted,
  });
  withTransaction(db, () => {
    const order = get<{ id: string }>(db, "SELECT so.id FROM sales_orders so JOIN sales_opportunities o ON o.id = so.opportunity_id WHERE o.source_intake_id = ?", steps[0]?.subject_id ?? "");
    const pack = get<{ id: string; review_status: string }>(db, "SELECT id, review_status FROM handoff_deliverables WHERE id = ? AND deliverable_type = 'delivery_pack'", deliverableId);
    if (!order || !pack || pack.review_status !== "accepted") throw new AppError(409, "step_not_ready", "还不能记录验收");
    run(
      db,
      `INSERT INTO customer_acceptance_records (id, sales_order_id, deliverable_id, acceptance_status, recorded_by_user_id, response_summary_redacted)
       VALUES (?, ?, ?, ?, ?, ?)`,
      randomUUID(),
      order.id,
      pack.id,
      decision,
      actor.userId,
      summary,
    );
    if (decision === "accepted") run(db, "UPDATE sales_orders SET status = 'completed', updated_at = ? WHERE id = ?", isoNow(), order.id);
    setTask(db, stepBy(steps, "acceptance").task_id, "accepted");
    run(db, "UPDATE workflow_runs SET status = 'completed', completed_at = ? WHERE id = ?", isoNow(), steps[0]?.run_id);
    recordAudit(db, { actorType: "user", actorUserId: actor.userId, action: "acceptance.recorded", resourceType: "customer_acceptance_record", decision: "completed", taskId: stepBy(steps, "acceptance").task_id, metadata: { acceptanceStatus: decision, synthetic: true } });
  });
}

function latestAccepted(db: DatabaseSync, runId: string, type: string): boolean {
  const row = get<{ review_status: string }>(
    db,
    `SELECT h.review_status FROM handoff_deliverables h
     JOIN workflow_tasks t ON t.id = h.task_id
     WHERE t.run_id = ? AND h.deliverable_type = ?
     ORDER BY h.delivery_version DESC LIMIT 1`,
    runId,
    type,
  );
  return row?.review_status === "accepted";
}

import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { recordAudit } from "./audit.ts";
import type { Actor } from "./authz.ts";
import { assertCan } from "./authz.ts";
import { isoNow } from "./crypto.ts";
import { all, get, run, withTransaction } from "./db.ts";
import { AppError } from "./errors.ts";
import { requiredText } from "./validate.ts";

export function listWorkflow(db: DatabaseSync, actor: Actor) {
  assertCan(db, actor, { action: "read", resourceType: "workflow_template", resourceId: null });
  const templates = all<{ id: string; code: string; version: number; name: string; status: string }>(
    db,
    "SELECT id, code, version, name, status FROM workflow_templates ORDER BY code, version",
  );
  const steps = all<{ template_id: string; step_order: number; code: string; name: string; delivery_standard_prompt: string; acceptance_standard_prompt: string }>(
    db,
    `SELECT template_id, step_order, code, name, delivery_standard_prompt, acceptance_standard_prompt
     FROM workflow_steps ORDER BY step_order`,
  );
  return { templates, steps };
}

export function saveWorkflowDraft(db: DatabaseSync, actor: Actor, prompts: unknown): { templateId: string; version: number } {
  assertCan(db, actor, { action: "update", resourceType: "workflow_template", resourceId: null });
  if (!Array.isArray(prompts)) throw new AppError(400, "invalid_field", "缺少节点提示词");
  const updates = new Map<string, { delivery: string; acceptance: string }>();
  for (const entry of prompts) {
    if (!entry || typeof entry !== "object") throw new AppError(400, "invalid_field", "节点提示词无效");
    const row = entry as Record<string, unknown>;
    updates.set(String(row.code ?? ""), {
      delivery: requiredText(row.deliveryStandardPrompt, "交付提示词"),
      acceptance: requiredText(row.acceptanceStandardPrompt, "验收提示词"),
    });
  }
  return withTransaction(db, () => {
    const current = get<{ id: string; version: number; code: string; name: string }>(
      db,
      `SELECT id, version, code, name FROM workflow_templates
       WHERE code = 'exhaust-aftertreatment' ORDER BY version DESC LIMIT 1`,
    );
    if (!current) throw new AppError(404, "template_missing", "没有演示工作流");
    const templateId = randomUUID();
    const version = current.version + 1;
    run(
      db,
      `INSERT INTO workflow_templates (id, code, version, name, status, created_by)
       VALUES (?, ?, ?, ?, 'draft', ?)`,
      templateId,
      current.code,
      version,
      current.name,
      actor.userId,
    );
    const steps = all<{ step_order: number; code: string; name: string; owner_department_id: string; responsible_role_code: string; delivery_standard_prompt: string; acceptance_standard_prompt: string }>(
      db,
      `SELECT step_order, code, name, owner_department_id, responsible_role_code, delivery_standard_prompt, acceptance_standard_prompt
       FROM workflow_steps WHERE template_id = ? ORDER BY step_order`,
      current.id,
    );
    for (const step of steps) {
      const replacement = updates.get(step.code);
      run(
        db,
        `INSERT INTO workflow_steps (
          id, template_id, step_order, code, name, owner_department_id, responsible_role_code,
          required_inputs, required_outputs, delivery_standard_prompt, acceptance_standard_prompt, reviewer_policy
        ) VALUES (?, ?, ?, ?, ?, ?, ?, '[]', '[]', ?, ?, '{}')`,
        randomUUID(),
        templateId,
        step.step_order,
        step.code,
        step.name,
        step.owner_department_id,
        step.responsible_role_code,
        replacement?.delivery ?? step.delivery_standard_prompt,
        replacement?.acceptance ?? step.acceptance_standard_prompt,
      );
    }
    recordAudit(db, { actorType: "user", actorUserId: actor.userId, action: "workflow.draft_saved", resourceType: "workflow_template", resourceId: templateId, decision: "completed", metadata: { version } });
    return { templateId, version };
  });
}

export function publishWorkflow(db: DatabaseSync, actor: Actor, templateId: string): void {
  assertCan(db, actor, { action: "publish", resourceType: "workflow_template", resourceId: null });
  const template = get<{ id: string; status: string }>(db, "SELECT id, status FROM workflow_templates WHERE id = ?", templateId);
  if (!template) throw new AppError(404, "template_missing", "没有这个工作流版本");
  if (template.status !== "draft") throw new AppError(409, "template_not_draft", "只能发布草稿");
  run(
    db,
    `UPDATE workflow_templates SET status = 'published', published_by = ?, published_at = ? WHERE id = ?`,
    actor.userId,
    isoNow(),
    templateId,
  );
  recordAudit(db, { actorType: "user", actorUserId: actor.userId, action: "workflow.published", resourceType: "workflow_template", resourceId: templateId, decision: "completed" });
}

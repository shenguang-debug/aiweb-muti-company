import { createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { recordAudit } from "./audit.ts";
import type { Actor } from "./authz.ts";
import { assertCan } from "./authz.ts";
import { all, get } from "./db.ts";
import { AppError } from "./errors.ts";
import { DEPT, TOOL_COST } from "./fixtures.ts";

type QueryName = "intake_status";

const QUERIES: Record<QueryName, { sql: string; params: string[] }> = {
  intake_status: {
    sql: `SELECT id, intake_number, status
          FROM customer_requirement_intakes
          WHERE id = ?`,
    params: ["intakeId"],
  },
};

export type PresetResult = { name: QueryName; rows: Array<Record<string, unknown>>; count: number };

export function runPresetQuery(
  db: DatabaseSync,
  actor: Actor,
  name: string,
  params: Record<string, string>,
  options: { audit?: boolean } = {},
): PresetResult {
  if (!Object.hasOwn(QUERIES, name)) {
    throw new AppError(404, "unknown_preset_query", "没有这个预置查询");
  }
  const query = QUERIES[name as QueryName];
  const keys = Object.keys(params);
  if (keys.length !== query.params.length || query.params.some((key) => !Object.hasOwn(params, key))) {
    throw new AppError(400, "invalid_preset_params", "预置查询参数不匹配");
  }
  assertCan(db, actor, { action: "execute", resourceType: "tool", resourceId: TOOL_COST, operation: "preset.sql" });
  const intakeId = params.intakeId ?? "";
  if (!isVisibleIntake(db, actor, intakeId)) {
    return { name: name as QueryName, rows: [], count: 0 };
  }
  const rows = all<Record<string, unknown>>(db, query.sql, intakeId);
  if (options.audit !== false) {
    const digest = createHash("sha256").update(JSON.stringify({ name, intakeId })).digest("hex");
    recordAudit(db, {
      actorType: actor.agentId ? "agent" : "user",
      actorUserId: actor.agentId ? null : actor.userId,
      actorAgentId: actor.agentId ?? null,
      action: "preset.sql.executed",
      resourceType: "tool",
      resourceId: TOOL_COST,
      decision: "completed",
      metadata: { query: name, rowCount: rows.length, requestDigest: digest },
    });
  }
  return { name: name as QueryName, rows, count: rows.length };
}

function isVisibleIntake(db: DatabaseSync, actor: Actor, intakeId: string): boolean {
  const row = get<{ id: string }>(
    db,
    `SELECT r.id
     FROM workflow_runs r
     JOIN workflow_tasks quote_task ON quote_task.run_id = r.id
     JOIN workflow_steps quote_step ON quote_step.id = quote_task.step_id
     WHERE r.subject_type = 'customer_requirement_intake'
       AND r.subject_id = ?
       AND quote_step.code = 'sales_quote'
       AND quote_task.status = 'accepted'`,
    intakeId,
  );
  if (!row) return false;
  const decision = assertVisible(db, actor);
  return decision;
}

function assertVisible(db: DatabaseSync, actor: Actor): boolean {
  try {
    assertCan(db, actor, {
      action: "read",
      resourceType: "department_work",
      resourceId: DEPT.finance,
    }, {});
    return true;
  } catch (error) {
    if (error instanceof AppError && error.status === 403) return false;
    throw error;
  }
}

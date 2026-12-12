import type { DatabaseSync } from "node:sqlite";
import { recordAudit } from "./audit.ts";
import { isoNow } from "./crypto.ts";
import { all, get } from "./db.ts";
import { AppError } from "./errors.ts";

export const ACTIONS = ["read", "create", "update", "delete", "export", "approve", "decrypt", "execute", "publish"] as const;
export type Action = (typeof ACTIONS)[number];

const WRITE_ACTIONS = new Set<Action>(["create", "update", "delete", "export", "approve", "decrypt", "execute", "publish"]);
const READONLY = new Set(["sub_admin", "management_agent"]);
const ADMIN_TYPES = new Set([
  "platform_admin",
  "department",
  "internal_user",
  "permission_grant",
  "agent",
  "workflow_template",
  "tool",
  "audit_event",
]);
const BUSINESS_GATES = new Set(["quote.approve", "order.confirm", "delivery.review", "acceptance.record"]);
const FINAL_AGENT_BLOCK = new Set(["approve"]);

export type PrincipalClass = "employee" | "sub_admin" | "super_admin" | "management_agent" | "business_agent";

export type Actor = {
  userId: string;
  username: string;
  principalClass: PrincipalClass;
  agentId?: string;
  taskId?: string;
};

export type AccessRequest = {
  action: Action;
  resourceType: string;
  resourceId?: string | null;
  operation?: string | null;
  workflowPrerequisiteSatisfied?: boolean;
};

export type Decision = { allowed: boolean; reasonCode: string };

type GrantRow = {
  effect: string;
  resource_id: string | null;
  valid_from: string;
  valid_until: string | null;
  revoked_at: string | null;
};

type GrantState = "allow" | "explicit_deny" | "grant_revoked" | "grant_inactive" | "none";

export function isAction(value: string): value is Action {
  return (ACTIONS as readonly string[]).includes(value);
}

export function loadUserActor(db: DatabaseSync, userId: string): Actor | null {
  const row = get<{ id: string; username: string; principal_class: PrincipalClass; status: string }>(
    db,
    "SELECT id, username, principal_class, status FROM internal_users WHERE id = ?",
    userId,
  );
  if (!row || row.status !== "active") return null;
  return { userId: row.id, username: row.username, principalClass: row.principal_class };
}

export function loadBusinessAgentActor(db: DatabaseSync, agentId: string, behalfUserId: string, taskId?: string): Actor {
  const user = loadUserActor(db, behalfUserId);
  if (!user || user.principalClass !== "employee") {
    throw new AppError(403, "agent_behalf_invalid", "拒绝访问");
  }
  const agent = get<{ id: string; agent_class: string; status: string }>(
    db,
    "SELECT id, agent_class, status FROM agents WHERE id = ?",
    agentId,
  );
  if (!agent || agent.status !== "active" || agent.agent_class !== "business") {
    throw new AppError(403, "agent_unavailable", "拒绝访问");
  }
  return {
    userId: user.userId,
    username: user.username,
    principalClass: "business_agent",
    agentId: agent.id,
    taskId,
  };
}

function active(row: GrantRow, now: string): boolean {
  if (row.revoked_at) return false;
  if (row.valid_from > now) return false;
  if (row.valid_until && row.valid_until <= now) return false;
  return true;
}

function decide(rows: GrantRow[], now: string): GrantState {
  const live = rows.filter((row) => active(row, now));
  if (live.some((row) => row.effect === "deny")) return "explicit_deny";
  if (live.some((row) => row.effect === "allow")) return "allow";
  if (rows.some((row) => row.revoked_at)) return "grant_revoked";
  if (rows.length > 0) return "grant_inactive";
  return "none";
}

function loadGrants(db: DatabaseSync, subjectType: string, subjectId: string, request: AccessRequest): GrantRow[] {
  return all<GrantRow>(
    db,
    `SELECT effect, resource_id, valid_from, valid_until, revoked_at
     FROM permission_grants
     WHERE subject_type = ? AND subject_id = ? AND resource_type = ? AND action = ?
       AND (resource_id IS NULL OR resource_id = ?)`,
    subjectType,
    subjectId,
    request.resourceType,
    request.action,
    request.resourceId ?? null,
  ).filter((row) => request.resourceId ? row.resource_id === null || row.resource_id === request.resourceId : row.resource_id === null);
}

function implicitSuperAdmin(actor: Actor, request: AccessRequest): boolean {
  if (actor.principalClass !== "super_admin" || actor.agentId) return false;
  if (request.action === "export" || request.action === "approve") return false;
  if (request.operation && BUSINESS_GATES.has(request.operation)) return false;
  return ADMIN_TYPES.has(request.resourceType);
}

function fail(reasonCode: string): Decision {
  return { allowed: false, reasonCode };
}

export function authorize(
  db: DatabaseSync,
  actor: Actor | null,
  request: AccessRequest,
  options: { now?: string; audit?: boolean; correlationId?: string } = {},
): Decision {
  const now = options.now ?? isoNow();
  let decision: Decision;
  if (!actor) {
    decision = fail("unauthenticated");
  } else if (!isAction(request.action) || !/^[a-z_]{1,80}$/.test(request.resourceType)) {
    decision = fail("invalid_action");
  } else if (request.resourceId && !/^[0-9a-f-]{36}$/i.test(request.resourceId)) {
    decision = fail("invalid_resource");
  } else if (READONLY.has(actor.principalClass) && WRITE_ACTIONS.has(request.action)) {
    decision = fail("readonly_principal");
  } else if (actor.principalClass === "business_agent" && (FINAL_AGENT_BLOCK.has(request.action) || (request.operation && BUSINESS_GATES.has(request.operation)))) {
    decision = fail("agent_cannot_finalize");
  } else if (request.operation && BUSINESS_GATES.has(request.operation) && request.workflowPrerequisiteSatisfied !== true) {
    decision = fail("business_gate_blocked");
  } else if (actor.principalClass === "business_agent" && !actor.taskId) {
    decision = fail("task_required");
  } else {
    decision = decideActor(db, actor, request, now);
  }
  if (options.audit !== false && actor) {
    recordAudit(db, {
      actorType: actor.agentId ? "agent" : "user",
      actorUserId: actor.agentId ? null : actor.userId,
      actorAgentId: actor.agentId ?? null,
      action: request.operation ?? `authz.${request.action}`,
      resourceType: request.resourceType,
      resourceId: request.resourceId ?? null,
      decision: decision.allowed ? "allowed" : "denied",
      taskId: actor.taskId ?? null,
      correlationId: options.correlationId,
      now,
      metadata: {
        reasonCode: decision.reasonCode,
        action: request.action,
        behalfUserId: actor.agentId ? actor.userId : undefined,
      },
    });
  }
  return decision;
}

function decideActor(db: DatabaseSync, actor: Actor, request: AccessRequest, now: string): Decision {
  const userState = decide(loadGrants(db, "user", actor.userId, request), now);
  if (userState === "explicit_deny") return fail("explicit_deny");
  if (actor.principalClass === "business_agent" && actor.agentId && actor.taskId) {
    const agentState = decide(loadGrants(db, "agent", actor.agentId, request), now);
    const taskState = decide(loadGrants(db, "task", actor.taskId, request), now);
    if (agentState === "explicit_deny" || taskState === "explicit_deny") return fail("explicit_deny");
    if (userState !== "allow" && agentState === "allow") return fail("agent_exceeds_user_ceiling");
    if (userState !== "allow") return fail(userState === "none" ? "no_matching_allow" : userState);
    if (agentState !== "allow") return fail(agentState === "none" ? "no_matching_allow" : agentState);
    if (taskState !== "allow") return fail(taskState === "none" ? "task_scope_denied" : taskState);
    return { allowed: true, reasonCode: "allow" };
  }
  if (userState === "allow") return { allowed: true, reasonCode: "allow" };
  if (implicitSuperAdmin(actor, request)) return { allowed: true, reasonCode: "super_admin_admin_scope" };
  if (userState === "grant_revoked") return fail("grant_revoked");
  if (userState === "grant_inactive") return fail("grant_inactive");
  return fail("no_matching_allow");
}

export function assertCan(
  db: DatabaseSync,
  actor: Actor,
  request: AccessRequest,
  options: { now?: string; correlationId?: string } = {},
): void {
  const decision = authorize(db, actor, request, options);
  if (!decision.allowed) throw new AppError(403, decision.reasonCode, "拒绝访问");
}

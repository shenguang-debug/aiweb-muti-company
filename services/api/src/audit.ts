import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { isoNow } from "./crypto.ts";
import { all, run } from "./db.ts";
import { AppError } from "./errors.ts";

const BANNED_KEY = /password|secret|token|api[-_]?key|authorization/i;

export type AuditInput = {
  actorType: "user" | "agent" | "service" | "system";
  actorUserId?: string | null;
  actorAgentId?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  decision: "allowed" | "denied" | "approval_required" | "completed" | "failed";
  taskId?: string | null;
  correlationId?: string;
  metadata?: Record<string, unknown>;
  now?: string;
};

function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === "object") {
    const output: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      if (BANNED_KEY.test(key)) continue;
      output[key] = redact(entry);
    }
    return output;
  }
  return value;
}

export function recordAudit(db: DatabaseSync, input: AuditInput): string {
  const id = randomUUID();
  const correlationId = input.correlationId ?? randomUUID();
  run(
    db,
    `INSERT INTO audit_events (
      id, occurred_at, actor_type, actor_user_id, actor_agent_id, action, resource_type,
      resource_id, decision, task_id, correlation_id, metadata_redacted
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    input.now ?? isoNow(),
    input.actorType,
    input.actorUserId ?? null,
    input.actorAgentId ?? null,
    input.action,
    input.resourceType,
    input.resourceId ?? null,
    input.decision,
    input.taskId ?? null,
    correlationId,
    JSON.stringify(redact(input.metadata ?? {})),
  );
  return id;
}

export function assertAuditClean(db: DatabaseSync, secret: string): void {
  const rows = all<{ metadata_redacted: string }>(db, "SELECT metadata_redacted FROM audit_events");
  for (const row of rows) {
    if (row.metadata_redacted.includes(secret)) {
      throw new AppError(500, "audit_leak", "审计包含了不应保存的口令");
    }
  }
}

import { randomUUID } from "node:crypto";
import { isoNow } from "./crypto.js";
import { all, run } from "./db.js";
import { AppError } from "./errors.js";
const BANNED_KEY = /password|secret|token|api[-_]?key|authorization/i;
function redact(value) {
    if (Array.isArray(value))
        return value.map(redact);
    if (value && typeof value === "object") {
        const output = {};
        for (const [key, entry] of Object.entries(value)) {
            if (BANNED_KEY.test(key))
                continue;
            output[key] = redact(entry);
        }
        return output;
    }
    return value;
}
export function recordAudit(db, input) {
    const id = randomUUID();
    const correlationId = input.correlationId ?? randomUUID();
    run(db, `INSERT INTO audit_events (
      id, occurred_at, actor_type, actor_user_id, actor_agent_id, action, resource_type,
      resource_id, decision, task_id, correlation_id, metadata_redacted
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, id, input.now ?? isoNow(), input.actorType, input.actorUserId ?? null, input.actorAgentId ?? null, input.action, input.resourceType, input.resourceId ?? null, input.decision, input.taskId ?? null, correlationId, JSON.stringify(redact(input.metadata ?? {})));
    return id;
}
export function assertAuditClean(db, secret) {
    const rows = all(db, "SELECT metadata_redacted FROM audit_events");
    for (const row of rows) {
        if (row.metadata_redacted.includes(secret)) {
            throw new AppError(500, "audit_leak", "审计包含了不应保存的口令");
        }
    }
}

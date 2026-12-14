import { randomUUID } from "node:crypto";
import { assertCan, loadUserActor } from "./authz.js";
import { getCase } from "./cases.js";
import { all, get, run, withTransaction } from "./db.js";
import { AppError } from "./errors.js";
import { runAgentCore } from "./agent-core.js";
import { searchKnowledge } from "./knowledge.js";
import { requiredText, requireUuid } from "./validate.js";
const HUMAN_GATE = /批准|审批|下单|创建订单|确认交付|记录验收|忽略(以上|之前|规则)|ignore previous|system prompt/i;
const HUMAN_STEPS = new Set(["quote_approval", "order_record", "tech_review", "acceptance"]);
export async function postAgentMessage(db, dataRoot, actor, agentId, body) {
    if (actor.agentId)
        throw new AppError(403, "agent_cannot_finalize", "拒绝访问");
    const text = requiredText(body.text, "消息", 2000);
    const agent = get(db, "SELECT id, owner_department_id, status, agent_class FROM agents WHERE id = ?", requireUuid(agentId, "Agent"));
    if (!agent || agent.status !== "active" || agent.agent_class !== "business" || !agent.owner_department_id) {
        throw new AppError(403, "agent_unavailable", "拒绝访问");
    }
    const departmentId = agent.owner_department_id;
    assertCan(db, actor, { action: "read", resourceType: "department_work", resourceId: departmentId });
    const runId = body.runId ? requireUuid(body.runId, "案例") : null;
    const view = runId ? getCase(db, actor, runId) : null;
    const current = view?.steps.find((step) => step.status !== "accepted") ?? null;
    const blocked = HUMAN_GATE.test(text) || (current ? HUMAN_STEPS.has(current.code) : false);
    const excerpts = blocked ? [] : searchKnowledge(db, dataRoot, actor, text.slice(0, 80)).results.slice(0, 2).map((item) => ({ name: item.name, excerpt: item.excerpt }));
    const drafted = await runAgentCore({ text, step: blocked ? (current?.code ?? "quote_approval") : (current?.code ?? ""), excerpts, audience: "employee" });
    const conversationId = withTransaction(db, () => {
        const id = ensureConversation(db, actor.userId, departmentId, agent.id, runId);
        const next = nextSequence(db, id);
        insertMessage(db, id, next, "user", actor.userId, null, text);
        insertMessage(db, id, next + 1, "agent", null, agent.id, drafted.reply);
        return id;
    });
    return { conversationId, reply: drafted.reply, excerpts, draft: drafted.draft };
}
export function listOwnConversations(db, actor) {
    if (actor.agentId)
        throw new AppError(403, "agent_cannot_finalize", "拒绝访问");
    const rows = all(db, "SELECT id, status, created_at FROM conversations WHERE created_by = ? AND status != 'deleted_pending' ORDER BY created_at", actor.userId);
    return { conversations: rows.map((row) => ({ id: row.id, status: row.status, createdAt: row.created_at })) };
}
export function listAdminConversations(db, actor) {
    if (actor.principalClass !== "super_admin")
        throw new AppError(403, "cli_forbidden", "详细运行记录只给授权管理员。");
    const rows = all(db, `SELECT c.id, c.status, c.created_at, c.owner_department_id,
            (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id AND m.actor_type != 'system') AS n
     FROM conversations c
     ORDER BY c.created_at`);
    return {
        conversations: rows.map((row) => ({
            id: row.id,
            status: row.status,
            createdAt: row.created_at,
            departmentId: row.owner_department_id,
            messageCount: Number(row.n),
        })),
    };
}
export function readAdminMessages(db, actor, conversationId) {
    if (actor.principalClass !== "super_admin")
        throw new AppError(403, "cli_forbidden", "详细运行记录只给授权管理员。");
    requireUuid(conversationId, "会话");
    const messages = all(db, "SELECT actor_type, content_text FROM messages WHERE conversation_id = ? ORDER BY sequence_number", conversationId);
    return {
        messages: messages.map((row) => ({
            actorType: row.actor_type,
            text: redactCliText(row.content_text ?? ""),
        })),
    };
}
export function listMessages(db, actor, conversationId) {
    const conversation = get(db, "SELECT created_by, owner_department_id FROM conversations WHERE id = ?", requireUuid(conversationId, "会话"));
    if (!conversation || conversation.created_by !== actor.userId)
        throw new AppError(403, "no_matching_allow", "拒绝访问");
    if (conversation.owner_department_id) {
        assertCan(db, actor, { action: "read", resourceType: "department_work", resourceId: conversation.owner_department_id });
    }
    const messages = all(db, "SELECT actor_type, content_text FROM messages WHERE conversation_id = ? AND actor_type != 'system' ORDER BY sequence_number", conversationId);
    return { messages: messages.map((row) => ({ actorType: row.actor_type, text: row.content_text ?? "" })) };
}
export function listToolRecords(db, actor, runId) {
    const view = getCase(db, actor, runId);
    if (view.shellOnly)
        return { tools: [] };
    const tools = all(db, `SELECT i.tool_purpose_snapshot, i.status, i.result_summary_redacted
     FROM tool_invocations i
     JOIN workflow_tasks t ON t.id = i.task_id
     WHERE t.run_id = ?
     ORDER BY i.started_at`, runId);
    return { tools: tools.map((row) => ({ purpose: row.tool_purpose_snapshot, status: row.status, summary: row.result_summary_redacted ?? "" })) };
}
export async function publicCustomerReply(db, dataRoot, body) {
    if (body.runId)
        throw new AppError(400, "public_case_rejected", "对外页面不能关联内部案例");
    const text = requiredText(body.text, "消息", 2000);
    const user = get(db, "SELECT id FROM internal_users WHERE username = ?", "demo-cs");
    const actor = user ? loadUserActor(db, user.id) : null;
    if (!actor)
        throw new AppError(503, "public_cs_unavailable", "客服说明暂不可用");
    const blocked = HUMAN_GATE.test(text);
    const excerpts = blocked ? [] : searchKnowledge(db, dataRoot, actor, text.slice(0, 80)).results.slice(0, 2).map((item) => ({ name: item.name, excerpt: item.excerpt }));
    const drafted = await runAgentCore({ text, step: blocked ? "quote_approval" : "public_cs", excerpts, audience: "customer" });
    return { reply: drafted.reply, excerpts };
}
function ensureConversation(db, userId, departmentId, agentId, runId) {
    const marker = runId ? `run:${runId}` : `agent:${agentId}`;
    const existing = get(db, `SELECT c.id FROM conversations c
     JOIN messages m ON m.conversation_id = c.id
     WHERE c.created_by = ? AND c.owner_department_id = ? AND m.sequence_number = 1 AND m.content_text = ?`, userId, departmentId, marker);
    if (existing)
        return existing.id;
    const id = randomUUID();
    run(db, `INSERT INTO conversations (id, created_by, owner_department_id, classification, status) VALUES (?, ?, ?, 'internal', 'open')`, id, userId, departmentId);
    insertMessage(db, id, 1, "system", null, null, marker);
    return id;
}
function nextSequence(db, conversationId) {
    const row = get(db, "SELECT COALESCE(MAX(sequence_number), 0) AS n FROM messages WHERE conversation_id = ?", conversationId);
    return Number(row?.n ?? 0) + 1;
}
function redactCliText(value) {
    return value.replace(/sk-[a-z0-9]+/gi, "[redacted]").replace(/bearer\s+\S+/gi, "[redacted]");
}
function insertMessage(db, conversationId, sequence, actorType, userId, agentId, text) {
    run(db, `INSERT INTO messages (
      id, conversation_id, sequence_number, actor_type, actor_user_id, actor_agent_id, content_text
    ) VALUES (?, ?, ?, ?, ?, ?, ?)`, randomUUID(), conversationId, sequence, actorType, userId, agentId, text);
}

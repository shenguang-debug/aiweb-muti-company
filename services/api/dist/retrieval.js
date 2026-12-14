import { recordAudit } from "./audit.js";
import { authorize } from "./authz.js";
import { KERNEL_BRIDGE, MEMORY_BANNER } from "./catalog.js";
import { isoNow } from "./crypto.js";
import { all, get } from "./db.js";
import { AppError } from "./errors.js";
import { readStored } from "./files.js";
import { listVectorLibrary } from "./vector-library.js";
import { activeVectors, cosine, embed, syncVector, VECTOR_MODEL } from "./vectors.js";
const HIT_LIMIT = 5;
const SCORE_FLOOR = 0.18;
export function queryForActor(db, dataRoot, actor, question) {
    const departments = memberships(db, actor.userId);
    refreshDepartmentMemory(db, departments);
    const allowedKnowledge = knowledgeAllowed(db, dataRoot, actor, null);
    return answerFor(db, {
        actor,
        departmentIds: departments,
        includeCompany: true,
        label: actor.username,
        deptCode: null,
        owner: actor.principalClass === "super_admin" && !actor.agentId,
    }, question, allowedKnowledge);
}
export function queryForDepartment(db, dataRoot, departmentId, question, label, deptCode = null, owner = false) {
    const departments = departmentId ? [departmentId] : [];
    refreshDepartmentMemory(db, departments);
    const allowedKnowledge = knowledgeAllowed(db, dataRoot, null, departmentId);
    return answerFor(db, { actor: null, departmentIds: departments, includeCompany: true, label, deptCode, owner }, question, allowedKnowledge);
}
export function publishCompanyMemory(db, memoryId) {
    const row = get(db, "SELECT id, memory_key, content_text, status, owner_department_id FROM agent_memory_entries WHERE id = ?", memoryId);
    if (!row || row.status !== "active")
        throw new AppError(409, "memory_missing", "来源记忆已经不在当前版本，不能发布到公司索引。");
    syncVector(db, {
        sourceKind: "company",
        sourceId: row.id,
        departmentId: row.owner_department_id,
        scope: "company",
        title: row.memory_key,
        content: row.content_text,
        active: true,
    });
}
function answerFor(db, scope, question, allowedKnowledge) {
    const asked = question.trim().slice(0, 200);
    if (!asked)
        throw new AppError(400, "invalid_field", "请写要查的内容。");
    const probe = embed(asked);
    const hits = [];
    for (const row of activeVectors(db)) {
        if (!visible(row, scope, allowedKnowledge))
            continue;
        let vector = [];
        try {
            const parsed = JSON.parse(row.vector_json);
            if (Array.isArray(parsed))
                vector = parsed.map((value) => Number(value));
        }
        catch {
            continue;
        }
        const score = cosine(probe, vector);
        const keyword = row.title.includes(asked) || row.excerpt.includes(asked);
        if (score < SCORE_FLOOR && !keyword)
            continue;
        hits.push({
            sourceId: row.source_id,
            title: row.title,
            excerpt: row.excerpt,
            score: Number((keyword ? Math.max(score, 0.5) : score).toFixed(4)),
            scope: row.scope_type,
            sourceKind: row.source_kind,
        });
    }
    hits.push(...libraryHits(asked, scope));
    hits.sort((left, right) => right.score - left.score);
    const kept = hits.slice(0, HIT_LIMIT);
    const mode = kept.some((hit) => hit.score > 0) ? "vector" : "keyword";
    const preface = "以下只复述授权范围内的摘录，不是新的参数、成本、报价或验收结论。";
    const answer = kept.length
        ? `${preface}\n${kept.slice(0, 3).map((hit) => `【${hit.title}】${hit.excerpt}`).join("\n")}`
        : `${preface}没有相近摘录。`;
    recordAudit(db, {
        actorType: scope.actor?.agentId ? "agent" : "user",
        actorUserId: scope.actor?.agentId ? null : scope.actor?.userId ?? KERNEL_BRIDGE,
        actorAgentId: scope.actor?.agentId ?? null,
        action: "retrieval.query",
        resourceType: "knowledge_document",
        decision: "completed",
        metadata: { count: kept.length, mode, origin: scope.label },
    });
    return {
        banner: MEMORY_BANNER,
        mode,
        modelId: VECTOR_MODEL,
        note: mode === "vector"
            ? "向量由本地字符片段生成，没有调用云端模型。相似度只用于排序，不代表内容已确认。"
            : "向量没有形成有效排序，已退回关键词匹配。结果能力下降，内容仍未确认。",
        answer,
        hits: kept,
    };
}
function libraryHits(question, scope) {
    const probe = embed(question);
    const hits = [];
    for (const doc of listVectorLibrary(undefined, { deptCode: scope.deptCode, owner: scope.owner })) {
        const body = doc.text.startsWith(MEMORY_BANNER) ? doc.text.slice(MEMORY_BANNER.length) : doc.text;
        const excerpt = `${doc.title} ${body.replace(/\s+/g, " ").trim()}`.slice(0, 360);
        const score = cosine(probe, embed(excerpt));
        const keyword = doc.title.includes(question) || doc.text.includes(question);
        if (score < SCORE_FLOOR && !keyword)
            continue;
        hits.push({
            sourceId: doc.id,
            title: doc.title,
            excerpt,
            score: Number((keyword ? Math.max(score, 0.5) : score).toFixed(4)),
            scope: scope.deptCode ? "本部门知识库或全员库" : "全员",
            sourceKind: "library",
        });
    }
    return hits;
}
function visible(row, scope, allowedKnowledge) {
    if (row.source_kind === "company" && row.scope_type === "company")
        return scope.includeCompany;
    if (row.source_kind === "memory")
        return !!row.owner_department_id && scope.departmentIds.includes(row.owner_department_id);
    if (row.source_kind === "knowledge")
        return allowedKnowledge.has(row.source_id);
    return false;
}
function refreshDepartmentMemory(db, departmentIds) {
    if (!departmentIds.length)
        return;
    const marks = departmentIds.map(() => "?").join(", ");
    const rows = all(db, `SELECT id, memory_key, content_text, owner_department_id
     FROM agent_memory_entries
     WHERE status = 'active' AND owner_department_id IN (${marks})
       AND (expires_at IS NULL OR expires_at > strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`, ...departmentIds);
    for (const row of rows) {
        syncVector(db, {
            sourceKind: "memory",
            sourceId: row.id,
            departmentId: row.owner_department_id,
            scope: "department",
            title: row.memory_key,
            content: row.content_text,
            active: true,
        });
    }
}
function knowledgeAllowed(db, dataRoot, actor, departmentId) {
    const now = isoNow();
    const rows = actor
        ? all(db, `SELECT d.id, fa.original_name, fv.storage_ref, d.owner_department_id
       FROM knowledge_documents d
        JOIN file_assets fa ON fa.id = d.file_asset_id
        JOIN file_versions fv ON fv.id = d.file_version_id
        WHERE d.publication_status = 'active' AND d.index_status != 'withdrawn' AND d.knowledge_scope != 'company'
          AND d.classification IN ('public', 'internal')
          AND (fa.classification IN ('public', 'internal'))`).filter((row) => authorize(db, actor, { action: "read", resourceType: "knowledge_document", resourceId: row.id }, { audit: false, now }).allowed)
        : all(db, `SELECT d.id, fa.original_name, fv.storage_ref, d.owner_department_id
       FROM knowledge_documents d
        JOIN file_assets fa ON fa.id = d.file_asset_id
        JOIN file_versions fv ON fv.id = d.file_version_id
        WHERE d.publication_status = 'active' AND d.index_status != 'withdrawn'
          AND d.knowledge_scope = 'department' AND d.owner_department_id = ?
          AND d.classification IN ('public', 'internal') AND fa.classification IN ('public', 'internal')`, departmentId ?? "");
    const allowed = new Set();
    for (const row of rows) {
        let text = "";
        try {
            text = readStored(dataRoot, row.storage_ref).toString("utf8");
        }
        catch {
            continue;
        }
        syncVector(db, {
            sourceKind: "knowledge",
            sourceId: row.id,
            departmentId: row.owner_department_id,
            scope: "department",
            title: row.original_name,
            content: text.slice(0, 800),
            active: true,
        });
        allowed.add(row.id);
    }
    return allowed;
}
function memberships(db, userId) {
    return all(db, "SELECT department_id FROM department_memberships WHERE user_id = ? AND (valid_until IS NULL OR valid_until > strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))", userId).map((row) => row.department_id);
}

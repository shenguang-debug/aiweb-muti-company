import { authorize } from "./authz.js";
import { isoNow } from "./crypto.js";
import { all } from "./db.js";
import { readStored } from "./files.js";
import { cosine, embed, syncVector } from "./vectors.js";
const EXCERPT = 180;
export function searchKnowledge(db, dataRoot, actor, query) {
    const now = isoNow();
    const documents = all(db, `SELECT d.id, fa.original_name, fv.storage_ref, d.index_status, d.owner_department_id
      FROM knowledge_documents d
      JOIN file_assets fa ON fa.id = d.file_asset_id
      JOIN file_versions fv ON fv.id = d.file_version_id
      WHERE d.publication_status = 'active'
        AND d.index_status != 'withdrawn'
        AND d.classification IN ('public', 'internal')
        AND fa.classification IN ('public', 'internal')
       AND EXISTS (
         SELECT 1 FROM permission_grants g
         WHERE g.subject_type = 'user' AND g.subject_id = ?
           AND g.resource_type = 'knowledge_document' AND g.resource_id = d.id
           AND g.action = 'read' AND g.effect = 'allow' AND g.revoked_at IS NULL
           AND g.valid_from <= ? AND (g.valid_until IS NULL OR g.valid_until > ?)
       )
       AND NOT EXISTS (
         SELECT 1 FROM permission_grants g
         WHERE g.subject_type = 'user' AND g.subject_id = ?
           AND g.resource_type = 'knowledge_document'
           AND (g.resource_id = d.id OR g.resource_id IS NULL)
           AND g.action = 'read' AND g.effect = 'deny' AND g.revoked_at IS NULL
           AND g.valid_from <= ? AND (g.valid_until IS NULL OR g.valid_until > ?)
       )`, actor.userId, now, now, actor.userId, now, now);
    const needle = query.trim();
    const probe = needle ? embed(needle) : [];
    const results = [];
    for (const document of documents) {
        if (!authorize(db, actor, { action: "read", resourceType: "knowledge_document", resourceId: document.id }, { audit: false }).allowed) {
            continue;
        }
        const text = readStored(dataRoot, document.storage_ref).toString("utf8");
        syncVector(db, {
            sourceKind: "knowledge",
            sourceId: document.id,
            departmentId: document.owner_department_id,
            scope: "department",
            title: document.original_name,
            content: text.slice(0, 800),
            active: true,
        });
        const keyword = !needle || text.includes(needle) || document.original_name.includes(needle);
        if (needle && !keyword)
            continue;
        const score = needle ? cosine(probe, embed(`${document.original_name}\n${text.slice(0, 800)}`)) : 0;
        results.push({
            id: document.id,
            name: document.original_name,
            excerpt: text.slice(0, EXCERPT),
            indexStatus: document.index_status,
            score: Number(score.toFixed(4)),
        });
    }
    results.sort((left, right) => right.score - left.score);
    return { count: results.length, results };
}

import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { recordAudit } from "./audit.js";
import { KERNEL_BRIDGE, MEMORY_BANNER } from "./catalog.js";
import { findRepoRoot } from "./root.js";
const FILE_NAME = /^[A-Za-z0-9_-]+\.db$/;
const DEPT_FILE = /^kb_dept_(cs|finance|procurement|manufacturing|delivery)\.db$/;
export function listVectorLibrary(repoRoot = findRepoRoot(), view = { deptCode: null, owner: false }) {
    const dir = path.join(repoRoot, "kernel", "var", "vector");
    if (!fs.existsSync(dir))
        return [];
    const docs = [];
    for (const name of fs.readdirSync(dir)) {
        if (!FILE_NAME.test(name))
            continue;
        const deptFile = DEPT_FILE.exec(name);
        if (deptFile && !view.owner && deptFile[1] !== view.deptCode)
            continue;
        const db = openReadOnly(path.join(dir, name));
        if (!db)
            continue;
        try {
            const rows = db.prepare("SELECT id, title, text FROM docs ORDER BY title").all();
            for (const row of rows) {
                if (!row?.id || !row.title)
                    continue;
                docs.push({ id: String(row.id), title: String(row.title), text: String(row.text ?? "") });
            }
        }
        catch {
            /* 这个库打不开就跳过 */
        }
        finally {
            db.close();
        }
    }
    docs.sort((left, right) => left.title.localeCompare(right.title, "zh"));
    return docs;
}
export function libraryFor(db, label, view = { deptCode: null, owner: false }, repoRoot = findRepoRoot()) {
    const docs = listVectorLibrary(repoRoot, view);
    recordAudit(db, {
        actorType: "user",
        actorUserId: KERNEL_BRIDGE,
        action: "retrieval.library",
        resourceType: "knowledge_document",
        decision: "completed",
        metadata: { count: docs.length, origin: label },
    });
    return { banner: MEMORY_BANNER, count: docs.length, docs };
}
function openReadOnly(file) {
    try {
        return new DatabaseSync(file, { readOnly: true });
    }
    catch {
        return null;
    }
}

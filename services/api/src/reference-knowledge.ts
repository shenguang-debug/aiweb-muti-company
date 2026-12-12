import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { sha256 } from "./crypto.ts";
import { get, run, withTransaction } from "./db.ts";
import { AGENT, DEPT, USER } from "./fixtures.ts";

const BANNER = "参考摘录，不是本案例已确认的产品参数、成本、报价或验收标准。数值未确认。\n\n";

const CUSTOMER_SERVICE_FILES = new Set([
  "柴油/docs/00-总览.md",
  "柴油/docs/23-公司简介.md",
  "柴油/docs/99-矫正说明.md",
  "柴油/glossary.md",
  "柴油/index.md",
  "柴油/ops/对客FAQ.md",
  "柴油/ops/口语对照.md",
]);

export function importReferenceKnowledge(db: DatabaseSync, options: { repoRoot: string; dataRoot: string }): number {
  const diesel = path.join(options.repoRoot, "infrastructure", "knowledge", "diesel-reference");
  const copied = path.join(options.repoRoot, "infrastructure", "knowledge", "c-drive-reference");
  return importTree(db, options.dataRoot, diesel, (relative) => relative, dieselGrants) + importTree(db, options.dataRoot, copied, (relative) => `c-drive/${relative}`, cDriveGrants);
}

function importTree(
  db: DatabaseSync,
  dataRoot: string,
  sourceRoot: string,
  nameFor: (relative: string) => string,
  grantsFor: (relative: string) => Array<{ subjectType: "user" | "agent"; subjectId: string }>,
): number {
  if (!fs.existsSync(sourceRoot)) return 0;
  const files = walk(sourceRoot).filter((file) => file.endsWith(".md"));
  let imported = 0;
  for (const file of files) {
    const relative = path.relative(sourceRoot, file).split(path.sep).join("/");
    const name = `参考摘录/${nameFor(relative)}`;
    const existing = get<{ id: string }>(db, "SELECT id FROM file_assets WHERE original_name = ?", name);
    if (existing) continue;
    const bytes = Buffer.from(BANNER + fs.readFileSync(file, "utf8"), "utf8");
    const assetId = randomUUID();
    const versionId = randomUUID();
    const docId = randomUUID();
    const chunkId = randomUUID();
    const checksum = sha256(bytes);
    const storage = `local://files/${assetId}/${versionId}`;
    const directory = path.join(dataRoot, "files", assetId);
    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(path.join(directory, versionId), bytes);
    withTransaction(db, () => {
      run(
        db,
        `INSERT INTO file_assets (id, storage_ref, original_name, media_type, byte_size, checksum_sha256, classification, created_by)
         VALUES (?, ?, ?, 'text/markdown', ?, ?, 'internal', ?)`,
        assetId, storage, name, bytes.length, checksum, USER.tech,
      );
      run(
        db,
        `INSERT INTO file_versions (
          id, file_asset_id, version_number, content_role, storage_ref, byte_size, checksum_sha256,
          actor_type, created_by, source_event_type, change_summary_redacted
        ) VALUES (?, ?, 1, 'source', ?, ?, ?, 'user', ?, 'source_change', '导入参考摘录')`,
        versionId, assetId, storage, bytes.length, checksum, USER.tech,
      );
      run(db, "UPDATE file_assets SET current_source_version_id = ? WHERE id = ?", versionId, assetId);
      run(
        db,
        `INSERT INTO knowledge_documents (
          id, file_asset_id, file_version_id, owner_department_id, project_group_id, knowledge_scope,
          source_kind, publication_status, classification, index_status, created_by
        ) VALUES (?, ?, ?, ?, NULL, 'department', 'uploaded_file', 'active', 'internal', 'pending', ?)`,
        docId, assetId, versionId, DEPT.technology, USER.tech,
      );
      run(
        db,
        `INSERT INTO knowledge_chunks (
          id, knowledge_document_id, chunk_number, content_storage_ref, content_hash, scope_type,
          owner_department_id, classification, index_status
        ) VALUES (?, ?, 0, ?, ?, 'department', ?, 'internal', 'pending')`,
        chunkId, docId, storage, checksum, DEPT.technology,
      );
      for (const target of grantsFor(relative)) grant(db, target.subjectType, target.subjectId, docId);
    });
    imported += 1;
  }
  return imported;
}

function dieselGrants(relative: string): Array<{ subjectType: "user" | "agent"; subjectId: string }> {
  const grants: Array<{ subjectType: "user" | "agent"; subjectId: string }> = [
    { subjectType: "user", subjectId: USER.tech },
    { subjectType: "agent", subjectId: AGENT.tech },
  ];
  if (CUSTOMER_SERVICE_FILES.has(relative)) {
    grants.push({ subjectType: "user", subjectId: USER.cs }, { subjectType: "agent", subjectId: AGENT.cs });
  }
  return grants;
}

function cDriveGrants(relative: string): Array<{ subjectType: "user" | "agent"; subjectId: string }> {
  const folder = relative.split("/")[0];
  if (folder === "cs") return pair(USER.cs, AGENT.cs);
  if (folder === "finance") return pair(USER.finance, AGENT.finance);
  if (folder === "procurement") return pair(USER.sales, AGENT.sales);
  if (folder === "manufacturing" || folder === "delivery") return pair(USER.tech, AGENT.tech);
  if (relative === "产品与工况手册.md") {
    return [...pair(USER.cs, AGENT.cs), ...pair(USER.sales, AGENT.sales), ...pair(USER.tech, AGENT.tech)];
  }
  return pair(USER.tech, AGENT.tech);
}

function pair(userId: string, agentId: string): Array<{ subjectType: "user" | "agent"; subjectId: string }> {
  return [{ subjectType: "user", subjectId: userId }, { subjectType: "agent", subjectId: agentId }];
}

function grant(db: DatabaseSync, subjectType: "user" | "agent", subjectId: string, docId: string): void {
  run(
    db,
    `INSERT INTO permission_grants (
      id, subject_type, subject_id, resource_type, resource_id, action, effect, valid_from, granted_by, reason
    ) VALUES (?, ?, ?, 'knowledge_document', ?, 'read', 'allow', '2026-01-01T00:00:00Z', ?, 'reference:diesel-excerpt')`,
    randomUUID(), subjectType, subjectId, docId, USER.super,
  );
}

function walk(directory: string): string[] {
  const found: string[] = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) found.push(...walk(full));
    else if (entry.isFile()) found.push(full);
  }
  return found;
}

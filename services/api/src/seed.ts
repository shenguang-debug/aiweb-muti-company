import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { recordAudit } from "./audit.ts";
import { ensureCatalog } from "./catalog.ts";
import { hashPassword, sha256, verifyPassword } from "./crypto.ts";
import { all, run, get, withTransaction } from "./db.ts";
import { importReferenceKnowledge } from "./reference-knowledge.ts";
import { findRepoRoot } from "./root.ts";
import {
  AGENT,
  DEPT,
  DEMO_PASSWORD,
  DOC_EXPIRED,
  DOC_PRIVATE,
  DOC_SHARED,
  CHUNK_PRIVATE,
  CHUNK_SHARED,
  FILE_PRIVATE,
  FILE_SHARED,
  GRANT_FROM,
  PROJECT,
  STEPS,
  TEMPLATE,
  TOOL_COST,
  TOOL_EXCEL,
  USER,
  USERS,
  VERSION_PRIVATE,
  VERSION_SHARED,
  grantId,
  stepId,
} from "./fixtures.ts";

type GrantSeed = {
  subjectType: "user" | "agent";
  subjectId: string;
  resourceType: string;
  resourceId: string | null;
  action: string;
  effect?: "allow" | "deny";
  validFrom?: string;
  validUntil?: string | null;
  revoked?: boolean;
  reason: string;
};

function upgradeStoredPasswords(db: DatabaseSync): void {
  const rows = all<{ user_id: string; password_hash: string; hash_algorithm: string }>(
    db,
    "SELECT user_id, password_hash, hash_algorithm FROM user_credentials",
  );
  for (const row of rows) {
    if (row.hash_algorithm === "argon2id") continue;
    if (!verifyPassword(DEMO_PASSWORD, row.password_hash)) continue;
    run(
      db,
      "UPDATE user_credentials SET password_hash = ?, hash_algorithm = 'argon2id' WHERE user_id = ?",
      hashPassword(DEMO_PASSWORD),
      row.user_id,
    );
  }
}

export function seed(db: DatabaseSync, options: { repoRoot?: string; dataRoot: string }): void {
  const repoRoot = options.repoRoot ?? findRepoRoot();
  const existing = get<{ n: number }>(db, "SELECT COUNT(*) AS n FROM internal_users");
  if (existing && existing.n > 0) {
    upgradeStoredPasswords(db);
    ensureGrants(db);
    importReferenceKnowledge(db, { repoRoot, dataRoot: options.dataRoot });
    ensureCatalog(db);
    return;
  }
  const passwordHashes = new Map(USERS.map((user) => [user.id, hashPassword(DEMO_PASSWORD)]));
  const shared = fs.readFileSync(path.join(repoRoot, "infrastructure", "local", "demo-files", "synthetic-case-boundary.txt"));
  const hidden = fs.readFileSync(path.join(repoRoot, "infrastructure", "local", "demo-files", "synthetic-unshared-tech-draft.txt"));
  const sharedHash = sha256(shared);
  const hiddenHash = sha256(hidden);
  writeStored(options.dataRoot, FILE_SHARED, VERSION_SHARED, shared);
  writeStored(options.dataRoot, FILE_PRIVATE, VERSION_PRIVATE, hidden);
  const inputSchema = JSON.stringify({ type: "object", additionalProperties: false, properties: { intakeId: { type: "string" } } });
  const outputSchema = JSON.stringify({ type: "object", additionalProperties: false });
  const grants = buildGrants();

  withTransaction(db, () => {
    insertDepartments(db);
    for (const user of USERS) {
      run(
        db,
        `INSERT INTO internal_users (id, username, display_name, email, principal_class, status)
         VALUES (?, ?, ?, ?, ?, 'active')`,
        user.id,
        user.username,
        user.displayName,
        user.email,
        user.principalClass,
      );
      run(
        db,
        `INSERT INTO user_identities (id, user_id, provider, provider_subject)
         VALUES (?, ?, 'local-demo', ?)`,
        `22000000-0000-4000-8000-${user.id.slice(-12)}`,
        user.id,
        user.username,
      );
      const passwordHash = passwordHashes.get(user.id);
      if (!passwordHash) throw new Error("缺少演示口令哈希");
      run(
        db,
        `INSERT INTO user_credentials (user_id, password_hash, hash_algorithm) VALUES (?, ?, 'argon2id')`,
        user.id,
        passwordHash,
      );
    }
    insertMemberships(db);
    run(
      db,
      `INSERT INTO project_groups (id, group_code, name, created_by) VALUES (?, 'demo-exhaust-aftertreatment', '合成演示：柴油机尾气后处理', ?)`,
      PROJECT,
      USER.super,
    );
    run(
      db,
      `INSERT INTO project_group_memberships (project_group_id, user_id, membership_role, valid_from)
       VALUES (?, ?, 'member', ?)`,
      PROJECT,
      USER.techMember,
      GRANT_FROM,
    );
    insertAgents(db);
    insertTools(db, inputSchema, outputSchema, sha256(inputSchema));
    insertWorkflow(db);
    insertFile(db, {
      assetId: FILE_SHARED,
      versionId: VERSION_SHARED,
      name: "合成演示-案例边界说明.txt",
      bytes: shared,
      hash: sharedHash,
      docId: DOC_SHARED,
      chunkId: CHUNK_SHARED,
    });
    insertFile(db, {
      assetId: FILE_PRIVATE,
      versionId: VERSION_PRIVATE,
      name: "合成演示-未授权技术草稿.txt",
      bytes: hidden,
      hash: hiddenHash,
      docId: DOC_PRIVATE,
      chunkId: CHUNK_PRIVATE,
    });
    grants.forEach((grant, index) => insertGrant(db, index + 1, grant));
    recordAudit(db, {
      actorType: "system",
      action: "seed.completed",
      resourceType: "platform_admin",
      decision: "completed",
      metadata: { synthetic: true, mvpTables: 32, case: "diesel-exhaust-aftertreatment" },
    });
  });
  importReferenceKnowledge(db, { repoRoot, dataRoot: options.dataRoot });
  ensureCatalog(db);
}

function writeStored(dataRoot: string, assetId: string, versionId: string, bytes: Buffer): void {
  const directory = path.join(dataRoot, "files", assetId);
  fs.mkdirSync(directory, { recursive: true });
  fs.writeFileSync(path.join(directory, versionId), bytes);
}

function insertDepartments(db: DatabaseSync): void {
  const rows = [
    [DEPT.customer_service, "customer_service", "客服", "business"],
    [DEPT.sales, "sales", "销售", "business"],
    [DEPT.technology, "technology", "技术", "business"],
    [DEPT.finance, "finance", "财务", "business"],
    [DEPT.it_support, "it_support", "IT支持", "support"],
    [DEPT.hr_support, "hr_support", "人事支持", "support"],
  ];
  for (const [id, code, name, kind] of rows) {
    run(
      db,
      `INSERT INTO departments (id, code, name, department_type, is_seeded) VALUES (?, ?, ?, ?, 1)`,
      id,
      code,
      name,
      kind,
    );
  }
}

function insertMemberships(db: DatabaseSync): void {
  const rows = [
    [DEPT.customer_service, USER.cs, "member"],
    [DEPT.sales, USER.sales, "member"],
    [DEPT.technology, USER.tech, "member"],
    [DEPT.technology, USER.techMember, "lead"],
    [DEPT.finance, USER.finance, "member"],
    [DEPT.it_support, USER.it, "support_reader"],
    [DEPT.hr_support, USER.hr, "support_reader"],
  ];
  for (const [departmentId, userId, role] of rows) {
    run(
      db,
      `INSERT INTO department_memberships (department_id, user_id, membership_role, valid_from)
       VALUES (?, ?, ?, ?)`,
      departmentId,
      userId,
      role,
      GRANT_FROM,
    );
  }
}

function insertAgents(db: DatabaseSync): void {
  const business = [
    [AGENT.cs, "agent-cs", "合成客服 Agent", DEPT.customer_service],
    [AGENT.sales, "agent-sales", "合成销售 Agent", DEPT.sales],
    [AGENT.tech, "agent-tech", "合成技术 Agent", DEPT.technology],
    [AGENT.finance, "agent-finance", "合成财务 Agent", DEPT.finance],
  ];
  for (const [id, code, name, departmentId] of business) {
    run(
      db,
      `INSERT INTO agents (id, code, name, owner_department_id, agent_class, identity_prompt)
       VALUES (?, ?, ?, ?, 'business', '只读取所属节点。不得修改工作流，不得代替人工最终确认。合成演示身份。')`,
      id,
      code,
      name,
      departmentId,
    );
    insertProfile(db, id);
  }
  run(
    db,
    `INSERT INTO agents (id, code, name, agent_class, bound_user_id, identity_prompt)
     VALUES (?, 'agent-management', '合成管理 Agent', 'management', ?, '只读。不得写入、审批、授权、导出或发布。')`,
    AGENT.management,
    USER.management,
  );
  insertProfile(db, AGENT.management);
}

function insertProfile(db: DatabaseSync, agentId: string): void {
  run(
    db,
    `INSERT INTO agent_ai_profiles (
      id, agent_id, profile_version, provider_kind, provider_code, model_id, endpoint_ref,
      max_data_classification, context_budget_tokens, status, configured_by
    ) VALUES (?, ?, 1, 'cloud', 'unset', 'unconfigured-demo', 'local-unset', 'internal', 8192, 'staged', ?)`,
    `31000000-0000-4000-8000-${agentId.slice(-12)}`,
    agentId,
    USER.super,
  );
}

function insertTools(db: DatabaseSync, inputSchema: string, outputSchema: string, digest: string): void {
  run(
    db,
    `INSERT INTO tools (id, code, version, name, risk_level, approval_mode, input_schema, output_schema, permission_scopes, content_digest)
     VALUES (?, 'preset_cost_query', '1', '预置成本状态查询', 'read_only', 'none', ?, ?, '[]', ?)`,
    TOOL_COST,
    inputSchema,
    outputSchema,
    digest,
  );
  run(
    db,
    `INSERT INTO tools (id, code, version, name, risk_level, approval_mode, input_schema, output_schema, permission_scopes, content_digest)
     VALUES (?, 'fixed_cost_template', '1', '固定成本模板', 'read_only', 'none', ?, ?, '[]', ?)`,
    TOOL_EXCEL,
    inputSchema,
    outputSchema,
    digest,
  );
  run(
    db,
    `INSERT INTO department_tool_bindings (department_id, tool_id, visible, enabled, configured_by)
     VALUES (?, ?, 1, 1, ?)`,
    DEPT.finance,
    TOOL_COST,
    USER.super,
  );
  run(
    db,
    `INSERT INTO department_tool_bindings (department_id, tool_id, visible, enabled, configured_by)
     VALUES (?, ?, 1, 0, ?)`,
    DEPT.finance,
    TOOL_EXCEL,
    USER.super,
  );
}

function insertWorkflow(db: DatabaseSync): void {
  run(
    db,
    `INSERT INTO workflow_templates (id, code, version, name, status, created_by, published_by, published_at)
     VALUES (?, 'exhaust-aftertreatment', 1, '合成演示：柴油机尾气后处理 13 节点', 'published', ?, ?, ?)`,
    TEMPLATE,
    USER.super,
    USER.super,
    GRANT_FROM,
  );
  for (const step of STEPS) {
    run(
      db,
      `INSERT INTO workflow_steps (
        id, template_id, step_order, code, name, owner_department_id, responsible_role_code,
        required_inputs, required_outputs, delivery_standard_prompt, acceptance_standard_prompt, reviewer_policy
      ) VALUES (?, ?, ?, ?, ?, ?, ?, '[]', '[]', ?, ?, '{}')`,
      stepId(step.order),
      TEMPLATE,
      step.order,
      step.code,
      step.name,
      step.departmentId,
      step.role,
      "提示词不是权限。只处理当前节点所需的合成资料。",
      "人工确认后才能进入依赖本节点的下一步。Agent 不能代替人做最终确认。",
    );
  }
}

function insertFile(db: DatabaseSync, file: {
  assetId: string;
  versionId: string;
  name: string;
  bytes: Buffer;
  hash: string;
  docId: string;
  chunkId: string;
}): void {
  const storage = `local://files/${file.assetId}/${file.versionId}`;
  run(
    db,
    `INSERT INTO file_assets (
      id, storage_ref, original_name, media_type, byte_size, checksum_sha256, classification, created_by
    ) VALUES (?, ?, ?, 'text/plain', ?, ?, 'internal', ?)`,
    file.assetId,
    storage,
    file.name,
    file.bytes.length,
    file.hash,
    USER.tech,
  );
  run(
    db,
    `INSERT INTO file_versions (
      id, file_asset_id, version_number, content_role, storage_ref, byte_size, checksum_sha256,
      actor_type, created_by, source_event_type, change_summary_redacted
    ) VALUES (?, ?, 1, 'source', ?, ?, ?, 'user', ?, 'source_change', '合成演示初始版本')`,
    file.versionId,
    file.assetId,
    storage,
    file.bytes.length,
    file.hash,
    USER.tech,
  );
  run(
    db,
    `UPDATE file_assets SET current_source_version_id = ? WHERE id = ?`,
    file.versionId,
    file.assetId,
  );
  run(
    db,
    `INSERT INTO knowledge_documents (
      id, file_asset_id, file_version_id, owner_department_id, project_group_id, knowledge_scope,
      source_kind, publication_status, classification, index_status, created_by
    ) VALUES (?, ?, ?, ?, ?, 'department', 'uploaded_file', 'active', 'internal', 'pending', ?)`,
    file.docId,
    file.assetId,
    file.versionId,
    DEPT.technology,
    PROJECT,
    USER.tech,
  );
  run(
    db,
    `INSERT INTO knowledge_chunks (
      id, knowledge_document_id, chunk_number, content_storage_ref, content_hash, scope_type,
      owner_department_id, project_group_id, classification, index_status
    ) VALUES (?, ?, 0, ?, ?, 'department', ?, ?, 'internal', 'pending')`,
    file.chunkId,
    file.docId,
    storage,
    file.hash,
    DEPT.technology,
    PROJECT,
  );
}

function work(subjectId: string, departmentId: string, reason: string): GrantSeed[] {
  return (["read", "create", "update"] as const).map((action) => ({
    subjectType: subjectId.startsWith("3000") ? "agent" as const : "user" as const,
    subjectId,
    resourceType: "department_work",
    resourceId: departmentId,
    action,
    reason,
  }));
}

function buildGrants(): GrantSeed[] {
  const grants: GrantSeed[] = [
    ...work(USER.cs, DEPT.customer_service, "seed:cs-work"),
    ...work(USER.sales, DEPT.sales, "seed:sales-work"),
    ...work(USER.tech, DEPT.technology, "seed:tech-work"),
    ...work(USER.techMember, DEPT.technology, "seed:tech-member-work"),
    { subjectType: "user", subjectId: USER.techMember, resourceType: "file_asset", resourceId: FILE_SHARED, action: "read", reason: "seed:tech-review-file-read" },
    { subjectType: "user", subjectId: USER.techMember, resourceType: "file_asset", resourceId: FILE_SHARED, action: "approve", reason: "seed:tech-review-file-approve" },
    ...work(USER.finance, DEPT.finance, "seed:finance-work"),
    ...work(AGENT.cs, DEPT.customer_service, "seed:agent-cs"),
    ...work(AGENT.sales, DEPT.sales, "seed:agent-sales"),
    ...work(AGENT.tech, DEPT.technology, "seed:agent-tech"),
    ...work(AGENT.finance, DEPT.finance, "seed:agent-finance"),
    { subjectType: "user", subjectId: USER.tech, resourceType: "tech_review", resourceId: DEPT.technology, action: "approve", reason: "seed:tech-review" },
    { subjectType: "user", subjectId: USER.sales, resourceType: "quote_review", resourceId: DEPT.sales, action: "approve", reason: "seed:quote-review" },
    { subjectType: "user", subjectId: USER.sales, resourceType: "order_confirm", resourceId: DEPT.sales, action: "approve", reason: "seed:order-confirm" },
    { subjectType: "user", subjectId: USER.cs, resourceType: "quote_confirmation", resourceId: DEPT.customer_service, action: "create", reason: "seed:quote-confirmation" },
    { subjectType: "user", subjectId: USER.cs, resourceType: "acceptance_record", resourceId: DEPT.customer_service, action: "approve", reason: "seed:acceptance" },
    { subjectType: "user", subjectId: USER.finance, resourceType: "tool", resourceId: TOOL_COST, action: "execute", reason: "seed:preset-sql" },
    { subjectType: "user", subjectId: USER.finance, resourceType: "tool", resourceId: TOOL_COST, action: "export", revoked: true, reason: "seed:revoked-export" },
    { subjectType: "user", subjectId: USER.finance, resourceType: "file_asset", resourceId: FILE_PRIVATE, action: "read", validFrom: "2099-01-01T00:00:00Z", reason: "seed:not-yet-valid" },
    { subjectType: "user", subjectId: USER.sales, resourceType: "knowledge_document", resourceId: DOC_EXPIRED, action: "read", validUntil: "2026-01-02T00:00:00Z", reason: "seed:expired-read" },
    { subjectType: "user", subjectId: USER.sales, resourceType: "file_asset", resourceId: FILE_SHARED, action: "read", reason: "seed:planted-allow" },
    { subjectType: "user", subjectId: USER.sales, resourceType: "file_asset", resourceId: FILE_SHARED, action: "read", effect: "deny", reason: "seed:explicit-deny" },
    { subjectType: "user", subjectId: USER.tech, resourceType: "file_asset", resourceId: FILE_SHARED, action: "read", reason: "seed:tech-file-read" },
    { subjectType: "user", subjectId: USER.tech, resourceType: "file_asset", resourceId: FILE_SHARED, action: "update", reason: "seed:tech-file-update" },
    { subjectType: "user", subjectId: USER.tech, resourceType: "knowledge_document", resourceId: DOC_SHARED, action: "read", reason: "seed:tech-doc" },
    { subjectType: "agent", subjectId: AGENT.tech, resourceType: "knowledge_document", resourceId: DOC_SHARED, action: "read", reason: "seed:agent-doc" },
    { subjectType: "agent", subjectId: AGENT.tech, resourceType: "knowledge_document", resourceId: DOC_PRIVATE, action: "read", reason: "seed:agent-doc-broad" },
    { subjectType: "user", subjectId: USER.it, resourceType: "support_scope", resourceId: DEPT.it_support, action: "read", reason: "seed:it-support" },
    { subjectType: "user", subjectId: USER.it, resourceType: "platform_admin", resourceId: null, action: "update", reason: "seed:planted-subadmin-write" },
    { subjectType: "user", subjectId: USER.hr, resourceType: "support_scope", resourceId: DEPT.hr_support, action: "read", reason: "seed:hr-support" },
    { subjectType: "user", subjectId: USER.management, resourceType: "platform_admin", resourceId: null, action: "read", reason: "seed:management-read" },
    { subjectType: "user", subjectId: USER.management, resourceType: "audit_event", resourceId: null, action: "read", reason: "seed:management-audit" },
    { subjectType: "user", subjectId: USER.management, resourceType: "workflow_template", resourceId: null, action: "read", reason: "seed:management-workflow" },
    { subjectType: "user", subjectId: USER.management, resourceType: "agent", resourceId: null, action: "read", reason: "seed:management-agents" },
    { subjectType: "user", subjectId: USER.management, resourceType: "department", resourceId: null, action: "read", reason: "seed:management-departments" },
    { subjectType: "user", subjectId: USER.management, resourceType: "platform_admin", resourceId: null, action: "delete", reason: "seed:planted-management-delete" },
    { subjectType: "user", subjectId: USER.management, resourceType: "platform_admin", resourceId: null, action: "export", reason: "seed:planted-management-export" },
  ];
  for (const user of USERS) {
    if (user.principalClass === "super_admin") continue;
    grants.push({
      subjectType: "user",
      subjectId: user.id,
      resourceType: "user_private",
      resourceId: user.id,
      action: "read",
      reason: "seed:own-profile",
    });
  }
  return grants;
}

function ensureGrants(db: DatabaseSync): void {
  const grants = buildGrants();
  withTransaction(db, () => {
    grants.forEach((grant, index) => {
      const exists = get<{ id: string }>(
        db,
        `SELECT id FROM permission_grants
         WHERE subject_type = ? AND subject_id = ? AND resource_type = ? AND action = ?
           AND effect = ? AND resource_id IS ? AND (revoked_at IS NULL) = ${grant.revoked ? 0 : 1}
         LIMIT 1`,
        grant.subjectType,
        grant.subjectId,
        grant.resourceType,
        grant.action,
        grant.effect ?? "allow",
        grant.resourceId,
      );
      if (!exists) insertGrant(db, index, grant, { id: randomUUID() });
    });
  });
}

function insertGrant(db: DatabaseSync, index: number, grant: GrantSeed, options: { ignoreExisting?: boolean; id?: string } = {}): void {
  run(
    db,
    `INSERT ${options.ignoreExisting ? "OR IGNORE" : ""} INTO permission_grants (
      id, subject_type, subject_id, resource_type, resource_id, action, effect,
      valid_from, valid_until, granted_by, reason, revoked_at, revoked_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    options.id ?? grantId(index),
    grant.subjectType,
    grant.subjectId,
    grant.resourceType,
    grant.resourceId,
    grant.action,
    grant.effect ?? "allow",
    grant.validFrom ?? GRANT_FROM,
    grant.validUntil ?? null,
    USER.super,
    grant.reason,
    grant.revoked ? "2026-02-01T00:00:00Z" : null,
    grant.revoked ? USER.super : null,
  );
}

import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { recordAudit } from "./audit.ts";
import type { Actor } from "./authz.ts";
import { assertCan, authorize } from "./authz.ts";
import { sha256 } from "./crypto.ts";
import { all, get, run, withTransaction } from "./db.ts";
import { AppError } from "./errors.ts";
import { isoNow } from "./crypto.ts";

export function storageRef(assetId: string, versionId: string): string {
  return `local://files/${assetId}/${versionId}`;
}

export function resolveStorage(dataRoot: string, ref: string): string {
  const match = /^local:\/\/files\/([0-9a-f-]{36})\/([0-9a-f-]{36})$/i.exec(ref);
  if (!match?.[1] || !match[2]) throw new AppError(400, "invalid_storage_ref", "存储引用无效");
  const root = path.resolve(dataRoot, "files");
  const resolved = path.resolve(root, match[1], match[2]);
  const relative = path.relative(root, resolved);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new AppError(400, "invalid_storage_ref", "存储引用无效");
  }
  return resolved;
}

export function readStored(dataRoot: string, ref: string): Buffer {
  return fs.readFileSync(resolveStorage(dataRoot, ref));
}

function writeStored(dataRoot: string, assetId: string, versionId: string, bytes: Buffer): void {
  const file = resolveStorage(dataRoot, storageRef(assetId, versionId));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, bytes);
}

type AssetRow = {
  id: string;
  current_source_version_id: string | null;
  storage_ref: string;
  byte_size: number;
  checksum_sha256: string;
  original_name: string;
};

type VersionRow = {
  id: string;
  file_asset_id: string;
  version_number: number;
  content_role: string;
  task_id: string | null;
  storage_ref: string;
  byte_size: number;
  checksum_sha256: string;
};

export function storeNewSource(db: DatabaseSync, dataRoot: string, input: {
  name: string;
  bytes: Buffer;
  mediaType: string;
  actor: Actor;
  summary: string;
}): { assetId: string; versionId: string; checksum: string } {
  if (input.bytes.length > 20_000_000) throw new AppError(413, "file_too_large", "单个文件不能超过 20 MB");
  if (input.bytes.length === 0) throw new AppError(400, "empty_file", "不能保存空文件");
  const assetId = randomUUID();
  const versionId = randomUUID();
  const checksum = sha256(input.bytes);
  const ref = storageRef(assetId, versionId);
  writeStored(dataRoot, assetId, versionId, input.bytes);
  run(
    db,
    `INSERT INTO file_assets (id, storage_ref, original_name, media_type, byte_size, checksum_sha256, classification, created_by)
     VALUES (?, ?, ?, ?, ?, ?, 'internal', ?)`,
    assetId,
    ref,
    input.name,
    input.mediaType,
    input.bytes.length,
    checksum,
    input.actor.userId,
  );
  insertVersion(db, {
    id: versionId,
    assetId,
    number: 1,
    role: "source",
    taskId: null,
    ref,
    bytes: input.bytes,
    checksum,
    actor: input.actor,
    event: "source_change",
    parentId: null,
    summary: input.summary,
  });
  run(db, "UPDATE file_assets SET current_source_version_id = ? WHERE id = ?", versionId, assetId);
  return { assetId, versionId, checksum };
}

function insertVersion(db: DatabaseSync, input: {
  id: string;
  assetId: string;
  number: number;
  role: string;
  taskId: string | null;
  ref: string;
  bytes: Buffer;
  checksum: string;
  actor: Actor;
  event: string;
  parentId: string | null;
  summary: string;
}): void {
  run(
    db,
    `INSERT INTO file_versions (
      id, file_asset_id, version_number, content_role, task_id, parent_version_id, storage_ref,
      byte_size, checksum_sha256, actor_type, created_by, created_by_agent_id, source_event_type, change_summary_redacted
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    input.id,
    input.assetId,
    input.number,
    input.role,
    input.taskId,
    input.parentId,
    input.ref,
    input.bytes.length,
    input.checksum,
    input.actor.agentId ? "agent" : "user",
    input.actor.agentId ? null : input.actor.userId,
    input.actor.agentId ?? null,
    input.event,
    input.summary,
  );
}

function nextNumber(db: DatabaseSync, assetId: string): number {
  const row = get<{ n: number }>(db, "SELECT COALESCE(MAX(version_number), 0) AS n FROM file_versions WHERE file_asset_id = ?", assetId);
  return Number(row?.n ?? 0) + 1;
}

function requireAsset(db: DatabaseSync, assetId: string): AssetRow {
  const asset = get<AssetRow>(db, "SELECT id, current_source_version_id, storage_ref, byte_size, checksum_sha256, original_name FROM file_assets WHERE id = ?", assetId);
  if (!asset) throw new AppError(404, "file_not_found", "文件不存在");
  return asset;
}

function requireVersion(db: DatabaseSync, assetId: string, versionId: string): VersionRow {
  const version = get<VersionRow>(
    db,
    `SELECT id, file_asset_id, version_number, content_role, task_id, storage_ref, byte_size, checksum_sha256
     FROM file_versions WHERE id = ? AND file_asset_id = ?`,
    versionId,
    assetId,
  );
  if (!version) throw new AppError(404, "version_not_found", "版本不存在");
  return version;
}

export function assertFileReader(db: DatabaseSync, actor: Actor, assetId: string, versionId: string): void {
  const decision = authorize(db, actor, { action: "read", resourceType: "file_asset", resourceId: assetId }, { audit: false });
  if (decision.reasonCode === "explicit_deny" || decision.allowed) {
    if (!decision.allowed) throw new AppError(403, decision.reasonCode, "拒绝访问");
    return;
  }
  const linked = get<{ department_id: string }>(
    db,
    `SELECT t.owner_department_id AS department_id
     FROM handoff_deliverables h
     JOIN workflow_tasks t ON t.id = h.task_id
     WHERE h.file_version_id = ? OR instr(h.structured_payload_text, ?) > 0
     LIMIT 1`,
    versionId,
    versionId,
  );
  if (!linked) throw new AppError(403, decision.reasonCode, "拒绝访问");
  assertCan(db, actor, { action: "read", resourceType: "department_work", resourceId: linked.department_id });
}

export function readAuthorizedFile(db: DatabaseSync, dataRoot: string, actor: Actor, assetId: string, versionId: string): { name: string; bytes: Buffer } {
  assertFileReader(db, actor, assetId, versionId);
  const version = get<VersionRow>(
    db,
    "SELECT id, file_asset_id, version_number, content_role, task_id, storage_ref, byte_size, checksum_sha256 FROM file_versions WHERE id = ? AND file_asset_id = ?",
    versionId,
    assetId,
  );
  if (!version) throw new AppError(404, "version_not_found", "版本不存在");
  const asset = get<{ original_name: string }>(db, "SELECT original_name FROM file_assets WHERE id = ?", assetId);
  return { name: asset?.original_name ?? "file", bytes: readStored(dataRoot, version.storage_ref) };
}

function requireWorkflowTask(db: DatabaseSync, taskId: string): void {
  if (!get(db, "SELECT id FROM workflow_tasks WHERE id = ?", taskId)) {
    throw new AppError(404, "task_not_found", "任务不存在或已归档");
  }
}

export function createMirror(db: DatabaseSync, dataRoot: string, actor: Actor, assetId: string, taskId: string): string {
  assertCan(db, actor, { action: "update", resourceType: "file_asset", resourceId: assetId });
  requireWorkflowTask(db, taskId);
  return withTransaction(db, () => {
    const asset = requireAsset(db, assetId);
    if (!asset.current_source_version_id) throw new AppError(409, "source_missing", "还没有源版本");
    const source = requireVersion(db, assetId, asset.current_source_version_id);
    const versionId = randomUUID();
    const bytes = readStored(dataRoot, source.storage_ref);
    const ref = storageRef(assetId, versionId);
    writeStored(dataRoot, assetId, versionId, bytes);
    insertVersion(db, {
      id: versionId,
      assetId,
      number: nextNumber(db, assetId),
      role: "task_mirror",
      taskId,
      ref,
      bytes,
      checksum: sha256(bytes),
      actor,
      event: "initial_mirror",
      parentId: source.id,
      summary: "任务副本",
    });
    recordAudit(db, { actorType: "user", actorUserId: actor.userId, action: "file.mirror_created", resourceType: "file_asset", resourceId: assetId, decision: "completed", taskId, metadata: { versionId } });
    return versionId;
  });
}

export function saveProposal(db: DatabaseSync, dataRoot: string, actor: Actor, assetId: string, taskId: string, text: string): string {
  assertCan(db, actor, { action: "update", resourceType: "file_asset", resourceId: assetId });
  requireWorkflowTask(db, taskId);
  return withTransaction(db, () => {
    const mirror = get<{ id: string }>(
      db,
      "SELECT id FROM file_versions WHERE file_asset_id = ? AND task_id = ? AND content_role = 'task_mirror'",
      assetId,
      taskId,
    );
    const asset = requireAsset(db, assetId);
    const parentId = mirror?.id ?? asset.current_source_version_id;
    if (!parentId) throw new AppError(409, "source_missing", "还没有可修改的基线");
    const versionId = randomUUID();
    const bytes = Buffer.from(text, "utf8");
    const ref = storageRef(assetId, versionId);
    writeStored(dataRoot, assetId, versionId, bytes);
    insertVersion(db, {
      id: versionId,
      assetId,
      number: nextNumber(db, assetId),
      role: "proposal",
      taskId,
      ref,
      bytes,
      checksum: sha256(bytes),
      actor,
      event: actor.agentId ? "agent_edit" : "user_edit",
      parentId,
      summary: "提案版本",
    });
    recordAudit(db, { actorType: actor.agentId ? "agent" : "user", actorUserId: actor.agentId ? null : actor.userId, actorAgentId: actor.agentId ?? null, action: "file.proposal_saved", resourceType: "file_asset", resourceId: assetId, decision: "completed", taskId, metadata: { versionId } });
    return versionId;
  });
}

export function writeback(db: DatabaseSync, dataRoot: string, actor: Actor, assetId: string, proposalVersionId: string, expectedSourceVersionId: string): string {
  if (actor.agentId) throw new AppError(403, "agent_cannot_finalize", "拒绝访问");
  assertCan(db, actor, { action: "update", resourceType: "file_asset", resourceId: assetId });
  const preview = requireAsset(db, assetId);
  if (preview.current_source_version_id !== expectedSourceVersionId) {
    recordAudit(db, { actorType: "user", actorUserId: actor.userId, action: "file.conflict_detected", resourceType: "file_asset", resourceId: assetId, decision: "failed", metadata: { expectedSourceVersionId, current: preview.current_source_version_id } });
    throw new AppError(409, "conflict_detected", "源版本已变化，写回已取消");
  }
  return withTransaction(db, () => {
    const asset = requireAsset(db, assetId);
    if (asset.current_source_version_id !== expectedSourceVersionId) {
      throw new AppError(409, "conflict_detected", "源版本已变化，写回已取消");
    }
    const proposal = requireVersion(db, assetId, proposalVersionId);
    if (proposal.content_role !== "proposal") throw new AppError(409, "invalid_proposal", "只能写回提案版本");
    const approval = get<{ id: string }>(db,
      `SELECT id FROM file_change_approvals
       WHERE file_asset_id = ? AND proposal_version_id = ? AND expected_source_version_id = ?
         AND change_kind = 'writeback' AND status = 'approved' AND decided_by != ?
       ORDER BY decided_at DESC LIMIT 1`,
      assetId, proposalVersionId, expectedSourceVersionId, actor.userId,
    );
    if (!approval) throw new AppError(403, "file_review_required", "写回必须先由另一名员工批准这份提案和源版本");
    const source = requireVersion(db, assetId, expectedSourceVersionId);
    const sourceBytes = readStored(dataRoot, source.storage_ref);
    const proposalBytes = readStored(dataRoot, proposal.storage_ref);
    const backupId = randomUUID();
    const backupRef = storageRef(assetId, backupId);
    writeStored(dataRoot, assetId, backupId, sourceBytes);
    insertVersion(db, {
      id: backupId,
      assetId,
      number: nextNumber(db, assetId),
      role: "pre_writeback_backup",
      taskId: proposal.task_id,
      ref: backupRef,
      bytes: sourceBytes,
      checksum: sha256(sourceBytes),
      actor,
      event: "pre_writeback_backup",
      parentId: source.id,
      summary: "写回前备份",
    });
    const writtenId = randomUUID();
    const writtenRef = storageRef(assetId, writtenId);
    writeStored(dataRoot, assetId, writtenId, proposalBytes);
    insertVersion(db, {
      id: writtenId,
      assetId,
      number: nextNumber(db, assetId),
      role: "writeback",
      taskId: null,
      ref: writtenRef,
      bytes: proposalBytes,
      checksum: sha256(proposalBytes),
      actor,
      event: "writeback",
      parentId: backupId,
      summary: "受控写回",
    });
    run(
      db,
      `UPDATE file_assets
       SET current_source_version_id = ?, storage_ref = ?, byte_size = ?, checksum_sha256 = ?
       WHERE id = ?`,
      writtenId,
      writtenRef,
      proposalBytes.length,
      sha256(proposalBytes),
      assetId,
    );
    run(db, "UPDATE file_change_approvals SET status = 'consumed' WHERE id = ? AND status = 'approved'", approval.id);
    recordAudit(db, { actorType: "user", actorUserId: actor.userId, action: "file.writeback_completed", resourceType: "file_asset", resourceId: assetId, decision: "completed", taskId: proposal.task_id, metadata: { backupId, writtenId, expectedSourceVersionId } });
    return writtenId;
  });
}

export function restoreVersion(db: DatabaseSync, dataRoot: string, actor: Actor, assetId: string, versionId: string, expectedSourceVersionId: string): string {
  if (actor.agentId) throw new AppError(403, "agent_cannot_finalize", "拒绝访问");
  assertCan(db, actor, { action: "update", resourceType: "file_asset", resourceId: assetId });
  return withTransaction(db, () => {
    const asset = requireAsset(db, assetId);
    if (asset.current_source_version_id !== expectedSourceVersionId) throw new AppError(409, "conflict_detected", "源版本已变化，恢复已取消");
    const source = requireVersion(db, assetId, versionId);
    if (!["source", "writeback", "restore"].includes(source.content_role) || source.task_id) {
      throw new AppError(409, "restore_rejected", "只能恢复无任务绑定的源版本");
    }
    const approval = get<{ id: string }>(db,
      `SELECT id FROM file_change_approvals
       WHERE file_asset_id = ? AND proposal_version_id = ? AND expected_source_version_id = ?
         AND change_kind = 'restore' AND status = 'approved' AND decided_by != ?
       ORDER BY decided_at DESC LIMIT 1`,
      assetId, versionId, expectedSourceVersionId, actor.userId,
    );
    if (!approval) throw new AppError(403, "file_review_required", "恢复版本必须先由另一名员工批准目标版本和当前源版本");
    const bytes = readStored(dataRoot, source.storage_ref);
    const restoredId = randomUUID();
    const ref = storageRef(assetId, restoredId);
    writeStored(dataRoot, assetId, restoredId, bytes);
    insertVersion(db, {
      id: restoredId,
      assetId,
      number: nextNumber(db, assetId),
      role: "restore",
      taskId: null,
      ref,
      bytes,
      checksum: sha256(bytes),
      actor,
      event: "restore",
      parentId: asset.current_source_version_id,
      summary: "恢复先前版本",
    });
    run(
      db,
      `UPDATE file_assets SET current_source_version_id = ?, storage_ref = ?, byte_size = ?, checksum_sha256 = ? WHERE id = ?`,
      restoredId,
      ref,
      bytes.length,
      sha256(bytes),
      assetId,
    );
    run(db, "UPDATE file_change_approvals SET status = 'consumed' WHERE id = ? AND status = 'approved'", approval.id);
    recordAudit(db, { actorType: "user", actorUserId: actor.userId, action: "file.restored", resourceType: "file_asset", resourceId: assetId, decision: "completed", metadata: { restoredId, fromVersionId: versionId } });
    return restoredId;
  });
}

export function requestFileChangeReview(db: DatabaseSync, actor: Actor, assetId: string, versionId: string, expectedSourceVersionId: string, changeKind: "writeback" | "restore"): string {
  if (actor.agentId || !["employee", "super_admin"].includes(actor.principalClass)) throw new AppError(403, "file_review_employee_required", "只能由员工提交文件变更审核");
  assertCan(db, actor, { action: "update", resourceType: "file_asset", resourceId: assetId });
  const asset = requireAsset(db, assetId);
  if (asset.current_source_version_id !== expectedSourceVersionId) throw new AppError(409, "conflict_detected", "源版本已变化，请重新生成提案");
  const version = requireVersion(db, assetId, versionId);
  if ((changeKind === "writeback" && (version.content_role !== "proposal" || !version.task_id)) || (changeKind === "restore" && !["source", "writeback", "restore"].includes(version.content_role))) {
    throw new AppError(409, "invalid_review_target", "审核目标不是有效的文件版本");
  }
  const id = randomUUID();
  run(db,
    `INSERT INTO file_change_approvals (id, file_asset_id, proposal_version_id, expected_source_version_id, change_kind, requested_by, status)
     VALUES (?, ?, ?, ?, ?, ?, 'pending')`,
    id, assetId, versionId, expectedSourceVersionId, changeKind, actor.userId,
  );
  recordAudit(db, { actorType: "user", actorUserId: actor.userId, action: "file.review_requested", resourceType: "file_asset", resourceId: assetId, decision: "approval_required", taskId: version.task_id, metadata: { approvalId: id, versionId, expectedSourceVersionId, changeKind } });
  return id;
}

export function decideFileChangeReview(db: DatabaseSync, actor: Actor, approvalId: string, decision: "approve" | "reject", note: string): void {
  if (actor.agentId || !["employee", "super_admin"].includes(actor.principalClass)) throw new AppError(403, "file_review_employee_required", "只能由员工审批文件变更");
  withTransaction(db, () => {
    const approval = get<{ id: string; file_asset_id: string; requested_by: string; status: string; proposal_version_id: string; expected_source_version_id: string }>(
      db, "SELECT id, file_asset_id, requested_by, status, proposal_version_id, expected_source_version_id FROM file_change_approvals WHERE id = ?", approvalId,
    );
    if (!approval || approval.status !== "pending") throw new AppError(409, "file_review_closed", "审核申请不存在或已处理");
    if (approval.requested_by === actor.userId) throw new AppError(403, "file_review_self_approval", "提交人不能批准自己的文件变更");
    assertCan(db, actor, { action: "approve", resourceType: "file_asset", resourceId: approval.file_asset_id });
    const asset = requireAsset(db, approval.file_asset_id);
    if (asset.current_source_version_id !== approval.expected_source_version_id) throw new AppError(409, "conflict_detected", "源版本已变化，审核申请已失效");
    run(db,
      `UPDATE file_change_approvals SET status = ?, decided_by = ?, decided_at = ?, decision_note = ? WHERE id = ? AND status = 'pending'`,
      decision === "approve" ? "approved" : "rejected", actor.userId, isoNow(), note.slice(0, 500), approvalId,
    );
    recordAudit(db, { actorType: "user", actorUserId: actor.userId, action: decision === "approve" ? "file.review_approved" : "file.review_rejected", resourceType: "file_asset", resourceId: approval.file_asset_id, decision: decision === "approve" ? "completed" : "denied", metadata: { approvalId, versionId: approval.proposal_version_id, expectedSourceVersionId: approval.expected_source_version_id } });
  });
}

export function diffLines(before: string, after: string): Array<{ op: "same" | "add" | "del"; text: string }> {
  const left = before.split(/\r?\n/);
  const right = after.split(/\r?\n/);
  const n = left.length;
  const m = right.length;
  const scores: number[][] = Array.from({ length: n + 1 }, () => Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      const next = left[i] === right[j] ? (scores[i + 1]?.[j + 1] ?? 0) + 1 : Math.max(scores[i + 1]?.[j] ?? 0, scores[i]?.[j + 1] ?? 0);
      const row = scores[i];
      if (row) row[j] = next;
    }
  }
  const output: Array<{ op: "same" | "add" | "del"; text: string }> = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (left[i] === right[j]) {
      output.push({ op: "same", text: left[i] ?? "" });
      i += 1;
      j += 1;
    } else if ((scores[i + 1]?.[j] ?? 0) >= (scores[i]?.[j + 1] ?? 0)) {
      output.push({ op: "del", text: left[i] ?? "" });
      i += 1;
    } else {
      output.push({ op: "add", text: right[j] ?? "" });
      j += 1;
    }
  }
  while (i < n) output.push({ op: "del", text: left[i++] ?? "" });
  while (j < m) output.push({ op: "add", text: right[j++] ?? "" });
  return output;
}

export function currentPointer(db: DatabaseSync, assetId: string): string | null {
  return get<{ current_source_version_id: string | null }>(db, "SELECT current_source_version_id FROM file_assets WHERE id = ?", assetId)?.current_source_version_id ?? null;
}

export function listFileChangeReviews(db: DatabaseSync, actor: Actor, assetId: string): Array<Record<string, unknown>> {
  assertCan(db, actor, { action: "read", resourceType: "file_asset", resourceId: assetId });
  return all<Record<string, unknown>>(
    db,
    `SELECT id, proposal_version_id AS versionId, expected_source_version_id AS expectedSourceVersionId,
            change_kind AS changeKind, requested_by AS requestedBy, requested_at AS requestedAt,
            status, decided_by AS decidedBy, decided_at AS decidedAt, decision_note AS decisionNote
     FROM file_change_approvals WHERE file_asset_id = ? ORDER BY requested_at DESC`,
    assetId,
  );
}

export { isoNow };

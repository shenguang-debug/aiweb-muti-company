import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { AGENT, FILE_SHARED, VERSION_SHARED } from "../src/fixtures.ts";
import { findRepoRoot } from "../src/root.ts";
import { login, request, startHarness } from "./harness.ts";

type Action = { code: string; deliverableId?: string };
type Handoff = { id: string; deliverableType: string; reviewStatus: string; summary?: Record<string, unknown> };
type Step = { code: string; status: string; handoffs: Handoff[] };
type CaseView = {
  status: string;
  templateId: string;
  customerLabel: string;
  shellOnly: boolean;
  steps: Step[];
  actions: Action[];
};

function view(value: unknown): CaseView {
  return value as CaseView;
}

async function act(base: string, token: string, runId: string, code: string, extra: Record<string, unknown> = {}): Promise<CaseView> {
  const current = await request(base, token, "GET", `/api/cases/${runId}`);
  assert.equal(current.status, 200, current.text);
  const action = view(current.json).actions.find((item) => item.code === code);
  assert.ok(action, `缺少动作 ${code}`);
  const result = await request(base, token, "POST", `/api/cases/${runId}/actions`, {
    action: code,
    ...extra,
    ...(action.deliverableId ? { deliverableId: action.deliverableId } : {}),
  });
  assert.equal(result.status, 200, `${code} ${result.text}`);
  return view(result.json);
}

test("thirteen nodes close with human gates, and agents cannot pass them", async () => {
  const harness = await startHarness();
  try {
    const cs = await login(harness.base, "demo-cs");
    const sales = await login(harness.base, "demo-sales");
    const tech = await login(harness.base, "demo-tech");
    const member = await login(harness.base, "demo-tech-member");
    const finance = await login(harness.base, "demo-finance");
    const admin = await login(harness.base, "demo-super-admin");
    const it = await login(harness.base, "demo-it-readonly");
    const management = await login(harness.base, "demo-management-agent");
    const marker = "尾气后处理演示需求-壳层不可见";

    const created = await request(harness.base, cs, "POST", "/api/intakes", {
      customerLabel: "合成客户甲",
      requirementText: marker,
    });
    assert.equal(created.status, 201);
    const runId = (created.json as { runId: string }).runId;
    const templateId = view((await request(harness.base, cs, "GET", `/api/cases/${runId}`)).json).templateId;

    const hidden = await request(harness.base, sales, "GET", "/api/tasks");
    assert.equal((hidden.json as { cases: unknown[] }).cases.length, 0);
    assert.equal((await request(harness.base, it, "GET", `/api/cases/${runId}`)).status, 403);

    const structured = await request(harness.base, cs, "POST", `/api/cases/${runId}/actions`, {
      action: "structure_requirement",
      asAgentId: AGENT.cs,
      facts: "客户询问后处理演示",
      gaps: "缺少接口尺寸",
      unknowns: "参数未确认",
    });
    assert.equal(structured.status, 200, structured.text);
    const ceiling = await request(harness.base, sales, "POST", `/api/cases/${runId}/actions`, {
      action: "structure_requirement",
      asAgentId: AGENT.cs,
      facts: "越权",
      gaps: "越权",
      unknowns: "越权",
    });
    assert.equal(ceiling.status, 403);
    assert.equal((ceiling.json as { error: string }).error, "agent_exceeds_user_ceiling");

    await act(harness.base, sales, runId, "open_opportunity", {
      accountName: "合成客户甲档案",
      title: "尾气后处理演示商机",
      summary: "只使用合成摘要",
    });
    await act(harness.base, tech, runId, "draft_proposal", {
      summary: "方案仍待确认",
      assumptions: "假设未验证",
      risks: "参数未确认",
    });
    const memberDenied = await request(harness.base, member, "POST", `/api/cases/${runId}/actions`, {
      action: "confirm_proposal",
      deliverableId: view((await request(harness.base, tech, "GET", `/api/cases/${runId}`)).json).actions.find((item) => item.code === "confirm_proposal")?.deliverableId,
    });
    assert.equal(memberDenied.status, 403);
    const agentFinal = await request(harness.base, tech, "POST", `/api/cases/${runId}/actions`, {
      action: "confirm_proposal",
      asAgentId: AGENT.tech,
      deliverableId: (memberDenied.json as { error: string }).error ? view((await request(harness.base, tech, "GET", `/api/cases/${runId}`)).json).actions[0]?.deliverableId : "",
    });
    assert.equal(agentFinal.status, 403);
    assert.equal((agentFinal.json as { error: string }).error, "agent_cannot_finalize");
    await act(harness.base, tech, runId, "confirm_proposal");

    await act(harness.base, sales, runId, "draft_quote", { totalAmount: "12000.5000" });
    const cost = await act(harness.base, finance, runId, "cost_assist", {
      material: "1000.0000",
      labor: "2000.0000",
      overhead: "500.0000",
    });
    const costSummary = cost.steps.find((step) => step.code === "finance_cost")?.handoffs.at(-1)?.summary;
    assert.equal(costSummary?.total, "3500.0000");
    assert.equal(costSummary?.queryRowCount, 1);
    const rawSql = await request(harness.base, finance, "POST", "/api/preset-sql", { name: "intake_status", sql: "select * from internal_users", params: { intakeId: "x" } });
    assert.equal(rawSql.status, 400);
    assert.equal((rawSql.json as { error: string }).error, "raw_sql_rejected");
    const preset = await request(harness.base, finance, "POST", "/api/preset-sql", {
      name: "intake_status",
      params: { intakeId: (created.json as { intakeId: string }).intakeId },
    });
    assert.equal(preset.status, 200);
    assert.equal((preset.json as { count: number }).count, 1);
    const boundary = fs.readFileSync(path.join(findRepoRoot(), "infrastructure", "local", "demo-files", "synthetic-case-boundary.txt"), "utf8");
    assert.match(boundary, /SYNTHETIC-BOUNDARY-MARKER/);

    const adminDenied = await request(harness.base, admin, "POST", `/api/cases/${runId}/actions`, {
      action: "approve_quote",
      deliverableId: view((await request(harness.base, sales, "GET", `/api/cases/${runId}`)).json).actions.find((item) => item.code === "approve_quote")?.deliverableId,
    });
    assert.equal(adminDenied.status, 403);
    await act(harness.base, sales, runId, "approve_quote");
    await act(harness.base, cs, runId, "record_quote_confirmation");
    const orderDenied = await request(harness.base, admin, "POST", `/api/cases/${runId}/actions`, {
      action: "create_order",
      deliverableId: view((await request(harness.base, sales, "GET", `/api/cases/${runId}`)).json).actions.find((item) => item.code === "create_order")?.deliverableId,
    });
    assert.equal(orderDenied.status, 403);
    const ordered = await act(harness.base, sales, runId, "create_order");
    const quoteId = ordered.steps.find((step) => step.code === "sales_quote")?.handoffs.at(-1)?.id;
    const orderRow = harness.db.prepare("SELECT approved_quote_deliverable_id FROM sales_orders").get() as { approved_quote_deliverable_id: string };
    assert.equal(orderRow.approved_quote_deliverable_id, quoteId);

    await act(harness.base, tech, runId, "open_project");
    await act(harness.base, tech, runId, "draft_tech_files", { bomNote: "第一版BOM", specNote: "第一版说明", testNote: "第一版测试" });
    const rejected = await act(harness.base, tech, runId, "review_tech_reject");
    assert.equal(rejected.steps.find((step) => step.code === "tech_documents")?.status, "in_progress");
    assert.equal(rejected.steps.find((step) => step.code === "tech_review")?.status, "queued");
    assert.equal(rejected.steps.find((step) => step.code === "tech_documents")?.handoffs[0]?.reviewStatus, "rejected");
    await act(harness.base, tech, runId, "draft_tech_files", { bomNote: "第二版BOM", specNote: "第二版说明", testNote: "第二版测试" });
    const memberReview = await request(harness.base, member, "POST", `/api/cases/${runId}/actions`, {
      action: "review_tech_accept",
      deliverableId: view((await request(harness.base, tech, "GET", `/api/cases/${runId}`)).json).actions.find((item) => item.code === "review_tech_accept")?.deliverableId,
    });
    assert.equal(memberReview.status, 403);
    await act(harness.base, tech, runId, "review_tech_accept");
    await act(harness.base, tech, runId, "draft_delivery");
    const deliveryAgent = await request(harness.base, tech, "POST", `/api/cases/${runId}/actions`, {
      action: "confirm_delivery",
      asAgentId: AGENT.tech,
      deliverableId: view((await request(harness.base, tech, "GET", `/api/cases/${runId}`)).json).actions.find((item) => item.code === "confirm_delivery")?.deliverableId,
    });
    assert.equal((deliveryAgent.json as { error: string }).error, "agent_cannot_finalize");
    await act(harness.base, tech, runId, "confirm_delivery");
    const acceptanceAgent = await request(harness.base, cs, "POST", `/api/cases/${runId}/actions`, {
      action: "record_acceptance",
      asAgentId: AGENT.cs,
      decision: "accepted",
      summary: "Agent 不得记录验收",
      deliverableId: view((await request(harness.base, cs, "GET", `/api/cases/${runId}`)).json).actions.find((item) => item.code === "record_acceptance")?.deliverableId,
    });
    assert.equal((acceptanceAgent.json as { error: string }).error, "agent_cannot_finalize");
    const done = await act(harness.base, cs, runId, "record_acceptance", { decision: "accepted", summary: "内部人员记录的合成验收" });
    assert.equal(done.status, "completed");
    assert.equal(done.actions.length, 0);

    const shell = view((await request(harness.base, admin, "GET", `/api/cases/${runId}`)).json);
    assert.equal(shell.shellOnly, true);
    assert.equal(shell.customerLabel, "");
    assert.equal(JSON.stringify(shell).includes(marker), false);
    const managementView = await request(harness.base, management, "GET", `/api/cases/${runId}`);
    assert.equal(view(managementView.json).shellOnly, true);
    assert.equal(managementView.text.includes(marker), false);

    const draft = await request(harness.base, admin, "POST", "/api/admin/workflow/versions", {
      prompts: [{ code: "intake", deliveryStandardPrompt: "新版本只影响之后的案例", acceptanceStandardPrompt: "保持人工验收" }],
    });
    assert.equal(draft.status, 201, draft.text);
    const published = await request(harness.base, admin, "POST", `/api/admin/workflow/versions/${(draft.json as { templateId: string }).templateId}/publish`);
    assert.equal(published.status, 200);
    const still = view((await request(harness.base, cs, "GET", `/api/cases/${runId}`)).json);
    assert.equal(still.templateId, templateId);
    const next = await request(harness.base, cs, "POST", "/api/intakes", { customerLabel: "合成客户乙", requirementText: "新版本案例" });
    const nextView = view((await request(harness.base, cs, "GET", `/api/cases/${(next.json as { runId: string }).runId}`)).json);
    assert.notEqual(nextView.templateId, templateId);

    const search = await request(harness.base, tech, "GET", "/api/knowledge/search?q=SYNTHETIC-BOUNDARY-MARKER");
    assert.equal((search.json as { count: number }).count, 1);
    assert.equal((search.json as { results: Array<{ indexStatus: string }> }).results[0]?.indexStatus, "pending");
    const leaked = await request(harness.base, sales, "GET", `/api/knowledge/search?q=${encodeURIComponent("SYNTHETIC-UNSHARED-MARKER")}`);
    assert.equal((leaked.json as { count: number }).count, 0);
    assert.equal(leaked.text.includes("SYNTHETIC-UNSHARED-MARKER"), false);
    assert.equal(leaked.text.includes("未授权技术草稿"), false);
  } finally {
    await harness.close();
  }
});

test("a rejected quote stays immutable and the order points at the new approved version", async () => {
  const harness = await startHarness();
  try {
    const cs = await login(harness.base, "demo-cs");
    const sales = await login(harness.base, "demo-sales");
    const tech = await login(harness.base, "demo-tech");
    const finance = await login(harness.base, "demo-finance");
    const created = await request(harness.base, cs, "POST", "/api/intakes", { customerLabel: "合成客户丙", requirementText: "退回修订演示" });
    const runId = (created.json as { runId: string }).runId;
    await act(harness.base, cs, runId, "structure_requirement", { facts: "事实", gaps: "缺项", unknowns: "待确认" });
    await act(harness.base, sales, runId, "open_opportunity", { accountName: "档案丙", title: "商机丙", summary: "摘要" });
    await act(harness.base, tech, runId, "draft_proposal", { summary: "方案", assumptions: "假设", risks: "风险" });
    await act(harness.base, tech, runId, "confirm_proposal");
    await act(harness.base, sales, runId, "draft_quote", { totalAmount: "1000.0000" });
    await act(harness.base, finance, runId, "cost_assist", { material: "100.0000", labor: "100.0000", overhead: "100.0000" });
    const rejected = await act(harness.base, sales, runId, "reject_quote");
    const quotes = rejected.steps.find((step) => step.code === "sales_quote")?.handoffs ?? [];
    assert.equal(quotes[0]?.reviewStatus, "rejected");
    assert.equal(rejected.steps.find((step) => step.code === "sales_quote")?.status, "accepted");
    assert.equal(rejected.steps.find((step) => step.code === "quote_approval")?.status, "rejected");
    const revised = await act(harness.base, sales, runId, "revise_quote", { totalAmount: "1100.0000" });
    const versions = revised.steps.find((step) => step.code === "sales_quote")?.handoffs ?? [];
    assert.equal(versions.length, 2);
    assert.equal(versions[0]?.reviewStatus, "rejected");
    assert.equal(versions[1]?.reviewStatus, "pending");
    await act(harness.base, sales, runId, "approve_quote");
    await act(harness.base, cs, runId, "record_quote_confirmation");
    await act(harness.base, sales, runId, "create_order");
    const row = harness.db.prepare("SELECT approved_quote_deliverable_id FROM sales_orders").get() as { approved_quote_deliverable_id: string };
    assert.equal(row.approved_quote_deliverable_id, versions[1]?.id);
    assert.notEqual(row.approved_quote_deliverable_id, versions[0]?.id);
  } finally {
    await harness.close();
  }
});

test("file writeback stops on conflict and knowledge search does not reveal hidden files", async () => {
  const harness = await startHarness();
  try {
    const tech = await login(harness.base, "demo-tech");
    const techMember = await login(harness.base, "demo-tech-member");
    const sales = await login(harness.base, "demo-sales");
    const finance = await login(harness.base, "demo-finance");
    const cs = await login(harness.base, "demo-cs");
    const created = await request(harness.base, cs, "POST", "/api/intakes", { customerLabel: "文件客户", requirementText: "文件闭环" });
    const task = harness.db.prepare("SELECT id FROM workflow_tasks WHERE run_id = ? LIMIT 1").get((created.json as { runId: string }).runId) as { id: string };

    const download = await request(harness.base, tech, "GET", `/api/files/${FILE_SHARED}/versions/${VERSION_SHARED}`);
    assert.equal(download.status, 200);
    assert.match(download.text, /SYNTHETIC-BOUNDARY-MARKER/);
    const denied = await request(harness.base, sales, "GET", `/api/files/${FILE_SHARED}/versions/${VERSION_SHARED}`);
    assert.equal(denied.status, 403);
    assert.equal((denied.json as { error: string }).error, "explicit_deny");
    assert.equal(denied.text.includes("SYNTHETIC-BOUNDARY-MARKER"), false);
    const stranger = await request(harness.base, finance, "GET", `/api/files/${FILE_SHARED}/versions/${VERSION_SHARED}`);
    assert.equal(stranger.status, 403);

    const mirror = await request(harness.base, tech, "POST", `/api/files/${FILE_SHARED}/lifecycle`, { op: "mirror", taskId: task.id });
    assert.equal(mirror.status, 200, mirror.text);
    const proposal = await request(harness.base, tech, "POST", `/api/files/${FILE_SHARED}/lifecycle`, { op: "proposal", taskId: task.id, text: "提案正文\nSYNTHETIC\n" });
    assert.equal(proposal.status, 200, proposal.text);
    const proposalId = (proposal.json as { versionId: string }).versionId;
    const before = await request(harness.base, tech, "POST", `/api/files/${FILE_SHARED}/lifecycle`, { op: "pointer" });
    const conflict = await request(harness.base, tech, "POST", `/api/files/${FILE_SHARED}/lifecycle`, {
      op: "writeback",
      proposalVersionId: proposalId,
      expectedSourceVersionId: "00000000-0000-4000-8000-000000000000",
    });
    assert.equal(conflict.status, 409);
    const unchanged = await request(harness.base, tech, "POST", `/api/files/${FILE_SHARED}/lifecycle`, { op: "pointer" });
    assert.equal((unchanged.json as { versionId: string }).versionId, (before.json as { versionId: string }).versionId);
    const written = await request(harness.base, tech, "POST", `/api/files/${FILE_SHARED}/lifecycle`, {
      op: "writeback",
      proposalVersionId: proposalId,
      expectedSourceVersionId: (before.json as { versionId: string }).versionId,
    });
    assert.equal(written.status, 403);
    const requestReview = await request(harness.base, tech, "POST", `/api/files/${FILE_SHARED}/lifecycle`, {
      op: "request-review", changeKind: "writeback", versionId: proposalId,
      expectedSourceVersionId: (before.json as { versionId: string }).versionId,
    });
    assert.equal(requestReview.status, 200, requestReview.text);
    const approvalId = (requestReview.json as { approvalId: string }).approvalId;
    const selfApprove = await request(harness.base, tech, "POST", `/api/files/${FILE_SHARED}/lifecycle`, { op: "decide-review", approvalId, decision: "approve" });
    assert.equal(selfApprove.status, 403);
    const approve = await request(harness.base, techMember, "POST", `/api/files/${FILE_SHARED}/lifecycle`, { op: "decide-review", approvalId, decision: "approve", note: "合成样例复核" });
    assert.equal(approve.status, 200, approve.text);
    const replayApprove = await request(harness.base, techMember, "POST", `/api/files/${FILE_SHARED}/lifecycle`, { op: "decide-review", approvalId, decision: "approve", note: "重复提交" });
    assert.equal(replayApprove.status, 409);
    const writtenAfterReview = await request(harness.base, tech, "POST", `/api/files/${FILE_SHARED}/lifecycle`, {
      op: "writeback", proposalVersionId: proposalId,
      expectedSourceVersionId: (before.json as { versionId: string }).versionId,
    });
    assert.equal(writtenAfterReview.status, 200, writtenAfterReview.text);
    const diff = await request(harness.base, tech, "GET", `/api/files/${FILE_SHARED}/diff?from=${VERSION_SHARED}&to=${proposalId}`);
    assert.equal(diff.status, 200);
    assert.ok((diff.json as { diff: Array<{ op: string }> }).diff.some((line) => line.op === "add"));
    const afterWrite = await request(harness.base, tech, "POST", `/api/files/${FILE_SHARED}/lifecycle`, { op: "pointer" });
    const restoredDirect = await request(harness.base, tech, "POST", `/api/files/${FILE_SHARED}/lifecycle`, { op: "restore", versionId: VERSION_SHARED, expectedSourceVersionId: (afterWrite.json as { versionId: string }).versionId });
    assert.equal(restoredDirect.status, 403);
    const restoreRequest = await request(harness.base, tech, "POST", `/api/files/${FILE_SHARED}/lifecycle`, { op: "request-review", changeKind: "restore", versionId: VERSION_SHARED, expectedSourceVersionId: (afterWrite.json as { versionId: string }).versionId });
    assert.equal(restoreRequest.status, 200, restoreRequest.text);
    const restoreApprovalId = (restoreRequest.json as { approvalId: string }).approvalId;
    const approveRestore = await request(harness.base, techMember, "POST", `/api/files/${FILE_SHARED}/lifecycle`, { op: "decide-review", approvalId: restoreApprovalId, decision: "approve", note: "合成恢复检查" });
    assert.equal(approveRestore.status, 200, approveRestore.text);
    const restored = await request(harness.base, tech, "POST", `/api/files/${FILE_SHARED}/lifecycle`, { op: "restore", versionId: VERSION_SHARED, expectedSourceVersionId: (afterWrite.json as { versionId: string }).versionId });
    assert.equal(restored.status, 200, restored.text);
    const salesWrite = await request(harness.base, sales, "POST", `/api/files/${FILE_SHARED}/lifecycle`, { op: "proposal", taskId: task.id, text: "不允许" });
    assert.equal(salesWrite.status, 403);
  } finally {
    await harness.close();
  }
});

test("classification raises protection on chunks as well as parent records", async () => {
  const harness = await startHarness();
  try {
    const tech = await login(harness.base, "demo-tech");
    harness.db.prepare("UPDATE file_assets SET classification = 'sensitive' WHERE id = ?").run(FILE_SHARED);
    harness.db.prepare("UPDATE knowledge_documents SET classification = 'internal' WHERE file_asset_id = ?").run(FILE_SHARED);
    harness.db.prepare("UPDATE knowledge_chunks SET classification = 'internal' WHERE knowledge_document_id IN (SELECT id FROM knowledge_documents WHERE file_asset_id = ?)").run(FILE_SHARED);
    const classified = await request(harness.base, tech, "POST", "/api/files/classify", { assetId: FILE_SHARED, versionId: VERSION_SHARED });
    assert.equal(classified.status, 200, classified.text);
    assert.equal((classified.json as { classification: string }).classification, "sensitive");
    const document = harness.db.prepare("SELECT classification FROM knowledge_documents WHERE file_asset_id = ?").get(FILE_SHARED) as { classification: string };
    const chunks = harness.db.prepare("SELECT DISTINCT classification FROM knowledge_chunks WHERE knowledge_document_id IN (SELECT id FROM knowledge_documents WHERE file_asset_id = ?)").all(FILE_SHARED) as Array<{ classification: string }>;
    assert.equal(document.classification, "sensitive");
    assert.ok(chunks.length > 0 && chunks.every((row) => row.classification === "sensitive"));
    const hiddenSearch = await request(harness.base, tech, "GET", "/api/knowledge/search?q=SYNTHETIC-BOUNDARY-MARKER");
    assert.equal((hiddenSearch.json as { count: number }).count, 0);
  } finally {
    await harness.close();
  }
});

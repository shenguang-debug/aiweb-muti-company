import assert from "node:assert/strict";
import test from "node:test";
import { TOOL_EXCEL } from "../src/fixtures.ts";
import { login, request, startHarness } from "./harness.ts";

test("vector query stays inside the caller's grants until an admin publishes it", async () => {
  const harness = await startHarness();
  try {
    const cs = await login(harness.base, "demo-cs");
    const sales = await login(harness.base, "demo-sales");
    const admin = await login(harness.base, "demo-super-admin");
    const readonly = await login(harness.base, "demo-it-readonly");

    const created = await request(harness.base, cs, "POST", "/api/memory", {
      key: "粉尘",
      content: "高粉尘工况只记在客服。数值未确认。",
    });
    assert.equal(created.status, 201);
    const memoryId = (created.json as { id: string }).id;

    const found = await request(harness.base, cs, "POST", "/api/retrieval/query", { question: "高粉尘" });
    assert.equal(found.status, 200, found.text);
    const answer = found.json as { banner: string; mode: string; modelId: string; answer: string; hits: unknown[] };
    assert.match(answer.banner, /数值未确认/);
    assert.equal(answer.mode, "vector");
    assert.equal(answer.modelId, "local-ngram-v1");
    assert.match(answer.answer, /高粉尘/);
    assert.equal(answer.hits.length > 0, true);

    const hidden = await request(harness.base, sales, "POST", "/api/retrieval/query", { question: "高粉尘" });
    assert.equal(hidden.status, 200);
    assert.equal(hidden.text.includes("只记在客服"), false);

    const queued = await request(harness.base, cs, "POST", "/api/retrieval/promote", {
      memoryId,
      reason: "请管理员决定能否给其他部门看",
    });
    assert.equal(queued.status, 202);
    const still = await request(harness.base, sales, "POST", "/api/retrieval/query", { question: "高粉尘" });
    assert.equal(still.text.includes("只记在客服"), false);

    const blocked = await request(harness.base, readonly, "POST", `/api/access/queue/${(queued.json as { id: string }).id}/decide`, {
      decision: "approve",
      note: "只读不能批",
    });
    assert.equal(blocked.status, 403);

    const approved = await request(harness.base, admin, "POST", `/api/access/queue/${(queued.json as { id: string }).id}/decide`, {
      decision: "approve",
      note: "管理员确认可以共享这条摘录",
    });
    assert.equal(approved.status, 200, approved.text);
    const shared = await request(harness.base, sales, "POST", "/api/retrieval/query", { question: "高粉尘" });
    assert.match(shared.text, /高粉尘/);
    assert.match(shared.text, /数值未确认/);
  } finally {
    await harness.close();
  }
});

test("permission changes wait for an administrator and the gateway keeps its checks", async () => {
  const harness = await startHarness();
  try {
    const sales = await login(harness.base, "demo-sales");
    const admin = await login(harness.base, "demo-super-admin");
    const finance = await login(harness.base, "demo-finance");
    const readonly = await login(harness.base, "demo-it-readonly");

    const asked = await request(harness.base, sales, "POST", "/api/access/requests", {
      subjectUsername: "demo-sales",
      resourceType: "tool",
      resourceId: TOOL_EXCEL,
      action: "execute",
      effect: "allow",
      reason: "申请调用已关闭的成本模板",
    });
    assert.equal(asked.status, 202, asked.text);
    const before = await request(harness.base, sales, "POST", "/api/authorize", {
      action: "execute",
      resourceType: "tool",
      resourceId: TOOL_EXCEL,
    });
    assert.equal((before.json as { allowed: boolean }).allowed, false);

    const denied = await request(harness.base, readonly, "POST", `/api/access/queue/${(asked.json as { id: string }).id}/decide`, {
      decision: "approve",
      note: "不应成功",
    });
    assert.equal(denied.status, 403);

    const decided = await request(harness.base, admin, "POST", `/api/access/queue/${(asked.json as { id: string }).id}/decide`, {
      decision: "approve",
      note: "管理员授予这一次执行",
    });
    assert.equal(decided.status, 200, decided.text);
    const after = await request(harness.base, sales, "POST", "/api/authorize", {
      action: "execute",
      resourceType: "tool",
      resourceId: TOOL_EXCEL,
    });
    assert.equal((after.json as { allowed: boolean }).allowed, true);

    const risky = await request(harness.base, admin, "POST", "/api/admin/grants", {
      subjectUsername: "demo-finance",
      resourceType: "quote_review",
      action: "approve",
      reason: "高风险授权先进入队列",
    });
    assert.equal(risky.status, 202, risky.text);
    const grants = await request(harness.base, admin, "GET", "/api/admin/grants");
    assert.equal(grants.status, 200);
    const live = (grants.json as { grants: Array<{ username: string; action: string; resourceType: string; revokedAt: string | null }> }).grants;
    assert.equal(live.some((row) => row.username === "demo-finance" && row.action === "approve" && row.resourceType === "quote_review" && !row.revokedAt), false);
    assert.equal((await request(harness.base, readonly, "GET", "/api/admin/grants")).status, 403);

    const gateway = await request(harness.base, finance, "GET", "/api/tools/gateway");
    assert.equal(gateway.status, 200, gateway.text);
    const tools = (gateway.json as { tools: Array<{ code: string; callable: boolean; enabled: boolean }> }).tools;
    assert.equal(tools.find((tool) => tool.code === "preset_cost_query")?.callable, true);
    assert.equal(tools.find((tool) => tool.code === "fixed_cost_template")?.callable, false);
    assert.equal(tools.find((tool) => tool.code === "retrieval_query")?.callable, false);
  } finally {
    await harness.close();
  }
});

test("vector library is readable by every department", async () => {
  const harness = await startHarness();
  try {
    const finance = await login(harness.base, "demo-finance");
    const listed = await request(harness.base, finance, "GET", "/api/retrieval/library");
    assert.equal(listed.status, 200, listed.text);
    const body = listed.json as { banner: string; count: number; docs: Array<{ title: string; text: string }> };
    assert.match(body.banner, /数值未确认/);
    assert.equal(body.count > 0, true);
    const doc = body.docs.find((row) => row.title.includes("结晶风险"));
    assert.ok(doc);
    assert.match(doc.text, /结晶/);

    const found = await request(harness.base, finance, "POST", "/api/retrieval/query", { question: "结晶风险" });
    assert.equal(found.status, 200, found.text);
    assert.match(found.text, /结晶风险/);
  } finally {
    await harness.close();
  }
});

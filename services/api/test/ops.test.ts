import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { USER } from "../src/fixtures.ts";
import { createMemoryForKernel } from "../src/memory.ts";
import { assertMcpUrl, DEPT_CODES, judgeFinal, kernelCaller, listOps, mergeDepartmentMemory, openFinalRound, parseMemoryJudgment, submitFeedback } from "../src/ops.ts";
import { listVectorLibrary } from "../src/vector-library.ts";
import { startHarness } from "./harness.ts";

test("memory review only keeps judgments the model named", () => {
  const id = "11111111-1111-4111-8111-111111111111";
  const other = "22222222-2222-4222-8222-222222222222";
  const libraries = [{ id: "kb_manual", name: "产品与工况手册" }];
  const parsed = parseMemoryJudgment(`${id}\t重要\t产品与工况手册\n不是记忆\t不重要\t报价\n${other}\t也许\t未分类`, [id, other], libraries);
  assert.equal(parsed.get(id)?.importance, "重要");
  assert.equal(parsed.get(id)?.knowledgeId, "kb_manual");
  assert.equal(parsed.has(other), false);
});

test("mcp addresses stay on https or loopback", () => {
  assert.equal(assertMcpUrl("https://example.test/mcp").protocol, "https:");
  assert.equal(assertMcpUrl("http://127.0.0.1:9/mcp").hostname, "127.0.0.1");
  assert.throws(() => assertMcpUrl("http://example.test/mcp"));
  assert.throws(() => assertMcpUrl("https://example.test/mcp?token=1"));
});

test("management merges department memory into that department knowledge base", async () => {
  const harness = await startHarness();
  try {
    createMemoryForKernel(harness.db, "cs", "客服", { key: "工况备忘", content: "只记在客服的一句" });
    assert.throws(() => mergeDepartmentMemory(harness.db, kernelCaller(false, "cs", "客服"), "cs", harness.root));
    const merged = mergeDepartmentMemory(harness.db, { owner: true, dept: "cs", label: "管理员", userId: USER.super }, "cs", harness.root);
    assert.equal(merged.file, "kb_dept_cs.db");
    assert.equal(merged.count, 1);
    assert.equal(listVectorLibrary(harness.root, { deptCode: "finance", owner: false }).some((doc) => doc.title === "工况备忘"), false);
    assert.equal(listVectorLibrary(harness.root, { deptCode: "cs", owner: false }).some((doc) => doc.text.includes("只记在客服")), true);
    const staff = kernelCaller(false, "cs", "客服");
    submitFeedback(harness.db, staff, "按钮没反应", "点下去没有结果，也不要安装东西");
    assert.equal(listOps(harness.db, staff).feedback.some((item) => item.title === "按钮没反应"), true);
    assert.equal(listOps(harness.db, kernelCaller(false, "finance", "财务")).feedback.length, 0);
    const batch = randomUUID();
    openFinalRound(harness.db, kernelCaller(false, "delivery", "交付"), batch, "P1", "承运=未确认；到达=未确认");
    let delivered = false;
    for (const dept of DEPT_CODES) {
      delivered = judgeFinal(harness.db, kernelCaller(false, dept, dept), batch, "accept", "").delivered;
    }
    assert.equal(delivered, true);
  } finally {
    await harness.close();
  }
});

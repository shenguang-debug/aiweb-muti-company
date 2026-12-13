import assert from "node:assert/strict";
import test from "node:test";
import { USER } from "../src/fixtures.ts";
import { kernelCaller, listPluginSandbox, sandboxRoster, testPluginSandbox } from "../src/ops.ts";
import { startHarness } from "./harness.ts";

test("plugin sandbox keeps a copy and does not execute the plugin", async () => {
  const previous = process.env.SANDBOX_MIRROR_ENGINE;
  process.env.SANDBOX_MIRROR_ENGINE = "node";
  const harness = await startHarness();
  try {
    const owner = { owner: true, dept: "", label: "管理员", userId: USER.super };
    const staff = kernelCaller(false, "cs", "客服");
    await assert.rejects(() => testPluginSandbox(harness.db, staff, harness.dataRoot, "cs", "text"));
    await assert.rejects(() => testPluginSandbox(harness.db, owner, harness.dataRoot, "cs", "made-up"), /不在既有固定插件清单里/);
    const saved = await testPluginSandbox(harness.db, owner, harness.dataRoot, "cs", "text");
    assert.equal(saved.executed, false);
    assert.equal(saved.published, false);
    assert.equal(saved.engine, "node");
    assert.equal(saved.network, "local");
    assert.equal(saved.copy, "it-cs-text.txt");
    assert.equal(saved.scope.includes("文本"), true);
    const listed = listPluginSandbox(harness.db, owner, harness.dataRoot);
    assert.equal(listed.copies.some((copy) => copy.plugin === "text" && copy.dept === "cs" && copy.executed === false), true);
    assert.throws(() => listPluginSandbox(harness.db, staff, harness.dataRoot));
    assert.match(sandboxRoster([]), /查询成功，结果为空/);
    assert.match(sandboxRoster([saved]), /it-cs-text\.txt/);
    assert.match(sandboxRoster([saved]), /未执行/);
  } finally {
    if (previous === undefined) delete process.env.SANDBOX_MIRROR_ENGINE;
    else process.env.SANDBOX_MIRROR_ENGINE = previous;
    await harness.close();
  }
});

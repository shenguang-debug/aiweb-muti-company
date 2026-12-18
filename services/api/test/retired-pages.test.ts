import assert from "node:assert/strict";
import test from "node:test";
import { ownerHome, retiredTarget } from "../src/static-site.ts";

test("旧的文件台和入口页跳到现用地址", () => {
  assert.equal(retiredTarget("/ide"), "/workspace/agent/?pane=files");
  assert.equal(retiredTarget("/ide/"), "/workspace/agent/?pane=files");
  assert.equal(retiredTarget("/ide/files"), "/workspace/agent/?pane=files");
  assert.equal(retiredTarget("/workspace/ide"), "/workspace/agent/?pane=files");
  assert.equal(retiredTarget("/workspace/ide/"), "/workspace/agent/?pane=files");
  assert.equal(retiredTarget("/workspace/access"), "/workspace/");
  assert.equal(retiredTarget("/workspace/access/"), "/workspace/");
  assert.equal(retiredTarget("/workspace/"), null);
  assert.equal(retiredTarget("/workspace/agent/"), null);
  assert.equal(retiredTarget("/customer/"), null);
  assert.equal(retiredTarget("/studio"), "/workspace/admin/");
  assert.equal(retiredTarget("/studio/"), "/workspace/admin/");
  assert.equal(retiredTarget("/studio/agents"), "/workspace/admin/");
  assert.equal(retiredTarget("/workspace/admin/"), null);
});

test("管理员访问 /workspace/ 下非管理台页面时回到管理台", () => {
  assert.equal(ownerHome("/workspace"), true);
  assert.equal(ownerHome("/workspace/"), true);
  assert.equal(ownerHome("/workspace/index.html"), true);
  assert.equal(ownerHome("/workspace/orders/"), true);
  assert.equal(ownerHome("/workspace/agent/"), true);
  assert.equal(ownerHome("/workspace/admin"), false);
  assert.equal(ownerHome("/workspace/admin/"), false);
  assert.equal(ownerHome("/workspace/admin/index.html"), false);
  assert.equal(ownerHome("/customer/"), false);
});

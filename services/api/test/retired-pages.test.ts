import assert from "node:assert/strict";
import test from "node:test";
import { retiredTarget } from "../src/static-site.ts";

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
});

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { listSandbox, rollbackSandbox, saveSandbox } from "../src/file-mirror.ts";
import { login, request, startHarness } from "./harness.ts";

process.env.SANDBOX_MIRROR_ENGINE = "node";

test("回滚不删除后面的记录，从选中节点开新分支并记录更改人", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "mirror-branch-"));
  try {
    const box = randomUUID();
    const id = randomUUID();
    const authors = ["甲", "乙", "甲", "乙", "甲"];
    for (let index = 0; index < 5; index++) {
      await saveSandbox(root, { box, id, folder: "user", name: "分支演示.md", text: `第 ${index + 1} 版`, author: authors[index] });
    }
    const rolled = await rollbackSandbox(root, { box, id, version: 2 });
    assert.equal(rolled.file.versions.length, 5, "回滚不删除后面的节点");
    assert.equal(rolled.file.head, 2);
    assert.deepEqual(rolled.file.versions.map((version) => version.author), authors);
    assert.deepEqual(rolled.file.versions.map((version) => version.label), [1, 2, 3, 4, 5].map((n) => `分支演示.md.${String(n).padStart(3, "0")}`));
    const copyDir = path.join(root, box, "tree", "user", id);
    assert.equal(fs.readdirSync(copyDir).length, 5, "第 4、5 版文件仍在");

    const first = await saveSandbox(root, { box, id, folder: "user", name: "分支演示.md", text: "从第 3 版开的分支 1", author: "丙" });
    assert.equal(first.file.versions.length, 6);
    assert.equal(first.file.head, 5);
    assert.equal(first.file.versions[5].parent, 2);
    assert.equal(first.file.versions[5].branch, "分支1");
    assert.equal(first.file.versions[5].author, "丙");
    assert.equal(first.file.versions[5].label, "分支演示.md.006");
    assert.equal(first.file.versions[3].text, "第 4 版");
    assert.equal(first.file.versions[4].text, "第 5 版");

    await rollbackSandbox(root, { box, id, version: 2 });
    const second = await saveSandbox(root, { box, id, folder: "user", name: "分支演示.md", text: "从第 3 版开的分支 2", author: "丁" });
    assert.equal(second.file.versions.length, 7);
    assert.equal(second.file.head, 6);
    assert.equal(second.file.versions[6].parent, 2);
    assert.equal(second.file.versions[6].branch, "分支2");
    assert.equal(second.file.versions[6].author, "丁");

    await rollbackSandbox(root, { box, id, version: 3 });
    const again = await saveSandbox(root, { box, id, folder: "user", name: "分支演示.md", text: "从第 4 版再开一条新分支", author: "甲" });
    assert.equal(again.file.versions.length, 8);
    assert.equal(again.file.head, 7);
    assert.equal(again.file.versions[7].parent, 3);
    assert.equal(again.file.versions[7].branch, "分支3");
    assert.equal(again.file.versions[7].label, "分支演示.md.008");
    assert.equal(fs.readdirSync(copyDir).length, 8, "所有节点文件都保留");

    const listed = listSandbox(root, box)[0];
    assert.equal(listed.head, 7);
    assert.deepEqual(listed.versions.map((version) => version.parent), [null, 0, 1, 2, 3, 2, 2, 3]);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("管理员能看到所有沙箱文件的总节点和更改人，普通员工被拒绝", async () => {
  const harness = await startHarness();
  try {
    const admin = await login(harness.base, "demo-super-admin");
    const tech = await login(harness.base, "demo-tech");
    const box = randomUUID();
    const id = randomUUID();
    for (const text of ["第一版", "第二版", "第三版"]) {
      const saved = await request(harness.base, tech, "POST", "/api/sandbox/mirror", {
        op: "save",
        box,
        id,
        folder: "user",
        name: "总节点.md",
        text,
      });
      assert.equal(saved.status, 200, saved.text);
    }
    const rolled = await request(harness.base, tech, "POST", "/api/sandbox/mirror", { op: "rollback", box, id, version: 0 });
    assert.equal(rolled.status, 200, rolled.text);
    assert.equal((rolled.json as { file: { versions: unknown[]; head: number } }).file.versions.length, 3);
    assert.equal((rolled.json as { file: { head: number } }).file.head, 0);

    const denied = await request(harness.base, tech, "GET", "/api/sandbox/nodes");
    assert.equal(denied.status, 403);

    const listed = await request(harness.base, admin, "GET", "/api/sandbox/nodes");
    assert.equal(listed.status, 200, listed.text);
    const files = (listed.json as { files: Array<{ id: string; box: string; head: number; versions: Array<{ author: string; label: string; parent: number | null }> }> }).files;
    const file = files.find((item) => item.id === id);
    assert.ok(file, "管理员列表里缺少这份副本");
    assert.equal(file.box, box);
    assert.equal(file.head, 0);
    assert.equal(file.versions.length, 3);
    assert.deepEqual(file.versions.map((version) => version.author), ["demo-tech", "demo-tech", "demo-tech"]);
    assert.deepEqual(file.versions.map((version) => version.parent), [null, 0, 1]);
  } finally {
    await harness.close();
  }
});

test("巨大复杂节点的量化测试：大正文、多节点、多分支不丢节点", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "mirror-huge-"));
  try {
    const box = randomUUID();
    const id = randomUUID();
    const lines = (count: number, tag: string) => Array.from({ length: count }, (_, index) => `${tag} 第 ${index + 1} 行 ${"内容".repeat(6)}`).join("\n");
    const total = 24;
    for (let index = 0; index < total; index++) {
      const huge = index === 12;
      const text = huge ? lines(6000, `巨大节点 ${index}`) : lines(120 + index * 10, `版本 ${index}`);
      const saved = await saveSandbox(root, { box, id, folder: "user", name: "复杂节点.md", text, author: `员工${index % 4}` });
      assert.equal(saved.file.versions.length, index + 1);
    }
    const rolled = await rollbackSandbox(root, { box, id, version: 8 });
    assert.equal(rolled.file.versions.length, total);
    assert.equal(rolled.file.head, 8);
    for (let index = 0; index < 6; index++) {
      const saved = await saveSandbox(root, { box, id, folder: "user", name: "复杂节点.md", text: lines(40 + index, `分支 ${index}`), author: `分支员工${index}` });
      assert.equal(saved.file.versions.length, total + index + 1);
      assert.equal(saved.file.head, total + index);
      assert.equal(saved.file.versions[total + index].parent, index === 0 ? 8 : total + index - 1);
      assert.equal(saved.file.versions[total + index].branch, "分支1");
    }
    const started = Date.now();
    const files = listSandbox(root, box);
    const listMs = Date.now() - started;
    assert.equal(files.length, 1);
    const file = files[0];
    assert.equal(file.versions.length, total + 6);
    assert.equal(file.head, total + 5);
    assert.equal(file.versions[12].text.split("\n").length, 6000);
    assert.equal(file.versions[12].author, `员工${12 % 4}`);
    assert.equal(file.versions.every((version) => typeof version.author === "string" && version.author.length > 0), true);
    assert.equal(file.versions.every((version) => version.parent === null || (version.parent >= 0 && version.parent < file.versions.length)), true);
    assert.ok(listMs < 10_000, `30 个含巨大节点的版本列表耗时 ${listMs}ms`);
    const indexSize = fs.statSync(path.join(root, box, "index.json")).size;
    assert.ok(indexSize < 1_000_000, `索引体积 ${indexSize} 字节`);
    assert.equal(fs.readdirSync(path.join(root, box, "tree", "user", id)).length, total + 6);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

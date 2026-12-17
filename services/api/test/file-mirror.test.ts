import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { saveSandbox } from "../src/file-mirror.ts";
import { packOffice } from "../src/office-pack.ts";
import { login, request, startHarness } from "./harness.ts";

process.env.SANDBOX_MIRROR_ENGINE = "node";

const script = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "infrastructure", "sandbox", "mirror-file.mjs");

test("mirror script writes only a version inside the sandbox tree", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "mirror-script-"));
  const source = path.join(root, "source.md");
  fs.writeFileSync(source, "源文件不要动");
  const id = randomUUID();
  const rel = `user/${id}/笔记.md.001`;
  const ok = spawnSync(process.execPath, [script, path.join(root, "tree")], {
    input: JSON.stringify({ rel, text: "副本" }),
    encoding: "utf8",
  });
  assert.equal(ok.status, 0);
  assert.equal(JSON.parse(ok.stdout).ok, true);
  assert.equal(fs.readFileSync(path.join(root, "tree", "user", id, "笔记.md.001"), "utf8"), "副本");
  assert.equal(fs.readFileSync(source, "utf8"), "源文件不要动");

  const escaped = spawnSync(process.execPath, [script, path.join(root, "tree")], {
    input: JSON.stringify({ rel: "../source.md", text: "改源文件" }),
    encoding: "utf8",
  });
  assert.equal(JSON.parse(escaped.stdout).ok, false);
  assert.equal(fs.readFileSync(source, "utf8"), "源文件不要动");
  fs.rmSync(root, { recursive: true, force: true });
});

test("svg, dxf and step copies can be mirrored and edited in the sandbox", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vector-mirror-"));
  const box = randomUUID();
  for (const [source, copy, first, second] of [
    ["装配示意.svg", "装配示意.sandbox.svg", "<svg><!-- v1 --></svg>", "<svg><!-- v2 --></svg>"],
    ["零件草图.dxf", "零件草图.sandbox.dxf", "0\nSECTION\n2\nENTITIES\n0\nENDSEC\n0\nEOF\n", "0\nSECTION\n2\nHEADER\n0\nENDSEC\n0\nEOF\n"],
    ["支架.step", "支架.sandbox.step", "ISO-10303-21;END-ISO-10303-21;", "ISO-10303-21;/* rev */END-ISO-10303-21;"],
  ]) {
    const id = randomUUID();
    const saved = await saveSandbox(root, { box, id, folder: "user", name: copy, orderId: "", sourceName: source, text: first });
    assert.equal(saved.engine, "node");
    const edited = await saveSandbox(root, { box, id, folder: "user", name: copy, orderId: "", sourceName: source, text: second });
    assert.equal(edited.file.versions.length, 2);
    assert.equal(edited.file.versions.at(-1)?.text, second);
  }
  fs.rmSync(root, { recursive: true, force: true });
});

test("sandbox save and rollback stay on the copy", async () => {
  const harness = await startHarness();
  try {
    const tech = await login(harness.base, "demo-tech");
    const sales = await login(harness.base, "demo-sales");
    const box = randomUUID();
    const id = randomUUID();
    const source = path.join(harness.dataRoot, "source.md");
    fs.writeFileSync(source, "源文件不要动");
    const anonymous = await request(harness.base, null, "POST", "/api/sandbox/mirror", { op: "save", box, folder: "user", name: "x.md", text: "anonymous" });
    assert.equal(anonymous.status, 401);
    const saved = await request(harness.base, tech, "POST", "/api/sandbox/mirror", {
      op: "save",
      box,
      id,
      folder: "user",
      name: "客户需求.sandbox.md",
      orderId: "P20261126102000",
      sourceName: "客户需求.md",
      text: "第一版",
    });
    assert.equal(saved.status, 200, saved.text);
    const oversized = await request(harness.base, tech, "POST", "/api/sandbox/mirror", { op: "save", box, id: randomUUID(), folder: "user", name: "large.txt", text: "x".repeat(1_000_001) });
    assert.equal(oversized.status, 413);
    const crossBox = await request(harness.base, sales, "GET", `/api/sandbox/mirror?box=${box}`);
    assert.equal(crossBox.status, 403);
    const again = await request(harness.base, tech, "POST", "/api/sandbox/mirror", {
      op: "save",
      box,
      id,
      folder: "user",
      name: "客户需求.sandbox.md",
      orderId: "P20261126102000",
      sourceName: "客户需求.md",
      text: "第二版",
    });
    assert.equal(again.status, 200, again.text);
    const rolled = await request(harness.base, tech, "POST", "/api/sandbox/mirror", {
      op: "rollback",
      box,
      id,
      version: 0,
    });
    assert.equal(rolled.status, 200, rolled.text);
    type FileView = {
      head: number;
      versions: Array<{ text: string; engine: string; label: string; parent: number | null; author: string; branch: string }>;
    };
    const file = (rolled.json as { file: FileView }).file;
    assert.equal(file.head, 0);
    assert.deepEqual(file.versions.map((item) => item.text), ["第一版", "第二版"]);
    assert.deepEqual(file.versions.map((item) => item.label), ["客户需求.sandbox.md.001", "客户需求.sandbox.md.002"]);
    assert.equal(file.versions.every((item) => item.engine === "node"), true);
    assert.equal(file.versions.every((item) => item.author === "demo-tech"), true);
    assert.deepEqual(file.versions.map((item) => item.parent), [null, 0]);
    assert.deepEqual(file.versions.map((item) => item.branch), ["主线", "主线"]);
    const copyDir = path.join(harness.dataRoot, "sandbox-mirrors", box, "tree", "user", id);
    assert.equal(fs.existsSync(path.join(copyDir, "客户需求.sandbox.md.001")), true);
    assert.equal(fs.existsSync(path.join(copyDir, "客户需求.sandbox.md.002")), true);
    assert.equal(fs.readFileSync(source, "utf8"), "源文件不要动");
    const rolledAgain = await request(harness.base, tech, "POST", "/api/sandbox/mirror", {
      op: "rollback",
      box,
      id,
      version: 0,
    });
    assert.equal(rolledAgain.status, 200, rolledAgain.text);
    assert.equal((rolledAgain.json as { file: FileView }).file.versions.length, 2);
    assert.equal((rolledAgain.json as { file: FileView }).file.head, 0);
    const third = await request(harness.base, tech, "POST", "/api/sandbox/mirror", {
      op: "save",
      box,
      id,
      folder: "user",
      name: "客户需求.sandbox.md",
      orderId: "P20261126102000",
      sourceName: "客户需求.md",
      text: "第三版",
    });
    assert.equal(third.status, 200, third.text);
    const branched = (third.json as { file: FileView }).file;
    assert.equal(branched.head, 2);
    assert.deepEqual(
      branched.versions.map((item) => [item.label, item.text]),
      [
        ["客户需求.sandbox.md.001", "第一版"],
        ["客户需求.sandbox.md.002", "第二版"],
        ["客户需求.sandbox.md.003", "第三版"],
      ],
    );
    assert.deepEqual(branched.versions.map((item) => item.parent), [null, 0, 0]);
    assert.deepEqual(branched.versions.map((item) => item.branch), ["主线", "主线", "分支1"]);
    assert.equal(branched.versions[2].author, "demo-tech");
    assert.equal(fs.existsSync(path.join(copyDir, "客户需求.sandbox.md.002")), true);
    assert.equal(fs.existsSync(path.join(copyDir, "客户需求.sandbox.md.003")), true);
    const outside = await request(harness.base, tech, "POST", "/api/sandbox/mirror", {
      op: "save",
      box,
      folder: "user",
      name: "../session.key",
      text: "nope",
    });
    assert.equal(outside.status, 400);
    assert.equal(fs.existsSync(path.join(harness.dataRoot, "session.key")), false);
    const classified = await request(harness.base, tech, "POST", "/api/sandbox/mirror", { op: "classify", box, id });
    assert.equal(classified.status, 200, classified.text);
    assert.equal((classified.json as { classification: string; suggestion: string }).classification, "internal");
    const secretId = randomUUID();
    const secretFile = await request(harness.base, tech, "POST", "/api/sandbox/mirror", { op: "save", box, id: secretId, folder: "user", name: "notes.txt", text: "password=NOT-A-REAL-PASSWORD" });
    assert.equal(secretFile.status, 200, secretFile.text);
    const secretClass = await request(harness.base, tech, "POST", "/api/sandbox/mirror", { op: "classify", box, id: secretId });
    assert.equal((secretClass.json as { classification: string; suggestion: string }).classification, "secret");
    assert.equal((secretClass.json as { suggestion: string }).suggestion, "secret");
  } finally {
    await harness.close();
  }
});

test("source examples return real format content for mirroring", async () => {
  const harness = await startHarness();
  try {
    const tech = await login(harness.base, "demo-tech");
    const anonymous = await request(harness.base, null, "GET", `/api/sandbox/source?name=${encodeURIComponent("客户需求.md")}`);
    assert.equal(anonymous.status, 401);
    const md = await request(harness.base, tech, "GET", `/api/sandbox/source?name=${encodeURIComponent("客户需求.md")}`);
    assert.equal(md.status, 200, md.text);
    assert.match((md.json as { text: string }).text, /^# 客户需求/);
    const csv = await request(harness.base, tech, "GET", `/api/sandbox/source?name=${encodeURIComponent("供应商比价_示例.csv")}`);
    assert.match((csv.json as { text: string }).text, /^物料编码,物料名称/);
    const dxf = await request(harness.base, tech, "GET", `/api/sandbox/source?name=${encodeURIComponent("零件草图_示例.dxf")}`);
    assert.equal(dxf.status, 200, dxf.text);
    assert.match((dxf.json as { text: string }).text, /AC1009/);
    assert.match((dxf.json as { text: string }).text, /\nCIRCLE\n/);
    const step = await request(harness.base, tech, "GET", `/api/sandbox/source?name=${encodeURIComponent("支架_示例.step")}`);
    assert.equal(step.status, 200, step.text);
    assert.match((step.json as { text: string }).text, /ISO-10303-21/);
    assert.match((step.json as { text: string }).text, /CARTESIAN_POINT/);
    const docx = await request(harness.base, tech, "GET", `/api/sandbox/source?name=${encodeURIComponent("项目报告_示例.docx")}`);
    assert.equal(docx.status, 200, docx.text);
    assert.match((docx.json as { text: string }).text, /清排智造 项目报告/);
    const pdf = await request(harness.base, tech, "GET", `/api/sandbox/source?name=${encodeURIComponent("产品说明书_示例.pdf")}`);
    assert.equal(pdf.status, 200, pdf.text);
    assert.match((pdf.json as { text: string }).text, /Qingpai Zhizao/);
    const missing = await request(harness.base, tech, "GET", `/api/sandbox/source?name=${encodeURIComponent("不存在_示例.md")}`);
    assert.equal(missing.status, 404);
    const outside = await request(harness.base, tech, "GET", `/api/sandbox/source?name=${encodeURIComponent("../README.md")}`);
    assert.equal(outside.status, 400);
  } finally {
    await harness.close();
  }
});

test("office files pack as zip and pdf copies stay read only", async () => {
  for (const ext of ["docx", "xlsx", "pptx"]) {
    const bytes = packOffice(ext, "第一行\t第二列\n下一行");
    assert.equal(bytes.subarray(0, 2).toString(), "PK");
  }
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "office-mirror-"));
  const box = randomUUID();
  const id = randomUUID();
  const first = await saveSandbox(root, {
    box,
    id,
    folder: "user",
    name: "手册.sandbox.pdf",
    orderId: "",
    sourceName: "手册.pdf",
    text: "可复制",
  });
  assert.equal(first.file.versions.length, 1);
  await assert.rejects(
    () => saveSandbox(root, { box, id, folder: "user", name: "手册.sandbox.pdf", text: "改写" }),
    /PDF/,
  );
  fs.rmSync(root, { recursive: true, force: true });
});

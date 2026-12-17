import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { listSandbox, officeFile, rollbackSandbox, saveSandbox, setSandboxClassification } from "../src/file-mirror.ts";
import { login, request, startHarness } from "./harness.ts";

process.env.SANDBOX_MIRROR_ENGINE = "node";

test("大量文件并发保存时接口不丢文件，读写交错也不报错", async () => {
  const harness = await startHarness();
  try {
    const tech = await login(harness.base, "demo-tech");
    const box = randomUUID();
    const count = 60;
    const writes = Array.from({ length: count }, (_, index) =>
      request(harness.base, tech, "POST", "/api/sandbox/mirror", {
        op: "save",
        box,
        folder: "user",
        name: `批量上传_${String(index).padStart(3, "0")}.md`,
        text: `# 文件 ${index}\n内容-${index}`,
      }),
    );
    const reads = Promise.all(
      Array.from({ length: 8 }, async () => {
        await new Promise((resolve) => setTimeout(resolve, Math.random() * 80));
        return request(harness.base, tech, "GET", `/api/sandbox/mirror?box=${box}`);
      }),
    );
    const [saved, listedDuringWrites] = await Promise.all([Promise.all(writes), reads]);
    assert.equal(saved.every((item) => item.status === 200), true, saved.find((item) => item.status !== 200)?.text);
    assert.equal(listedDuringWrites.every((item) => item.status === 200), true);
    for (const item of listedDuringWrites) assert.equal(Array.isArray((item.json as { files?: unknown[] }).files), true);

    const listed = await request(harness.base, tech, "GET", `/api/sandbox/mirror?box=${box}`);
    assert.equal(listed.status, 200, listed.text);
    const files = (listed.json as { files: Array<{ name: string; versions: Array<{ text: string; label: string }> }> }).files;
    assert.equal(files.length, count);
    const byName = new Map(files.map((file) => [file.name, file]));
    for (let index = 0; index < count; index++) {
      const name = `批量上传_${String(index).padStart(3, "0")}.md`;
      const file = byName.get(name);
      assert.ok(file, `缺少 ${name}`);
      assert.equal(file.versions.length, 1);
      assert.equal(file.versions[0].text, `# 文件 ${index}\n内容-${index}`);
      assert.equal(file.versions[0].label, `${name}.001`);
    }
    assert.equal(new Set(files.map((file) => file.name)).size, count);
  } finally {
    await harness.close();
  }
});

test("大量多格式文件保存后列表、分类、导出和回滚互不影响", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "mirror-many-"));
  try {
    const box = randomUUID();
    const formats: Array<[string, string]> = [
      ["md", "# 标题\n正文"],
      ["txt", "纯文本记录"],
      ["json", '{"name":"示例","qty":6}'],
      ["csv", "名称,数量\n箱式侧抽,6"],
      ["svg", "<svg><!-- 示意图 --></svg>"],
      ["dxf", "0\nSECTION\n2\nENTITIES\n0\nENDSEC\n0\nEOF\n"],
      ["step", "ISO-10303-21;END-ISO-10303-21;"],
      ["docx", "标题\t值\n校验\t通过"],
      ["xlsx", "项目\t数量\n箱式侧抽\t6"],
      ["pptx", "演示标题\n第一页"],
      ["pdf", "PDF 只读正文"],
    ];
    const count = 132;
    const inputs = Array.from({ length: count }, (_, index) => {
      const [ext, sample] = formats[index % formats.length];
      return {
        box,
        folder: "user" as const,
        name: `大量文件_${String(index).padStart(3, "0")}_${"长".repeat(index % 9 + 1)}.${ext}`,
        sourceName: `源文件_${index}.${ext}`,
        text: `${sample}\n序号=${index}`,
      };
    });
    const results = await Promise.all(inputs.map((input) => saveSandbox(root, input)));
    assert.equal(results.length, count);
    assert.equal(results.every((item) => item.engine === "node"), true);

    const started = Date.now();
    const files = listSandbox(root, box);
    const listMs = Date.now() - started;
    assert.equal(files.length, count);
    assert.equal(new Set(files.map((file) => file.id)).size, count);
    assert.equal(files.every((file) => file.versions.length === 1), true);
    assert.equal(files.every((file) => file.classification === "internal"), true);
    assert.ok(listMs < 10_000, `132 个文件列表耗时 ${listMs}ms`);

    const byName = new Map(files.map((file) => [file.name, file]));
    for (const [index, input] of inputs.entries()) {
      const file = byName.get(input.name);
      assert.ok(file, `列表缺少 ${input.name}`);
      assert.equal(file.id, results[index].file.id);
      assert.equal(file.versions[0].text, input.text);
      assert.equal(file.versions[0].label, `${input.name}.001`);
    }

    const targetInput = inputs.find((input) => input.name.endsWith(".docx"))!;
    const target = results[inputs.indexOf(targetInput)].file;
    const edited = await saveSandbox(root, { box, id: target.id, folder: "user", name: target.name, sourceName: target.sourceName, text: "标题\t值\n第二版\t已修改" });
    assert.equal(edited.file.versions.length, 2);
    const packed = officeFile(root, box, target.id);
    assert.equal(packed.bytes.subarray(0, 2).toString(), "PK");

    const pdfInput = inputs.find((input) => input.name.endsWith(".pdf"))!;
    const pdf = results[inputs.indexOf(pdfInput)].file;
    await assert.rejects(() => saveSandbox(root, { box, id: pdf.id, folder: "user", name: pdf.name, sourceName: pdf.sourceName, text: "改写 PDF" }), /PDF/);

    const rolled = await rollbackSandbox(root, { box, id: target.id, version: 0 });
    assert.equal(rolled.file.head, 0);
    assert.deepEqual(rolled.file.versions.map((version) => version.text), [targetInput.text, "标题\t值\n第二版\t已修改"]);
    const afterRollback = listSandbox(root, box);
    assert.equal(afterRollback.length, count);
    assert.equal(afterRollback.find((file) => file.id === target.id)?.versions.length, 2);
    assert.equal(afterRollback.find((file) => file.id === target.id)?.head, 0);

    await setSandboxClassification(root, box, target.id, { classification: "sensitive", suggestion: "sensitive", engine: "rules" });
    const classified = listSandbox(root, box).find((file) => file.id === target.id);
    assert.equal(classified?.classification, "sensitive");
    assert.equal(classified?.classificationSuggestion, "sensitive");
    assert.equal(listSandbox(root, box).filter((file) => file.id !== target.id).every((file) => file.classification === "internal"), true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("同一文件高并发保存版本不丢失，达到 100 版后继续保存被拒绝", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "mirror-many-versions-"));
  try {
    const box = randomUUID();
    const id = randomUUID();
    const inputs = Array.from({ length: 100 }, (_, index) => ({
      box,
      id,
      folder: "user" as const,
      name: "并发版本.md",
      text: `第 ${index + 1} 版`,
    }));
    const saved = await Promise.all(inputs.map((input) => saveSandbox(root, input)));
    assert.equal(saved.length, 100);
    assert.equal(saved.every((item, index) => item.file.versions.length === index + 1), true);

    const files = listSandbox(root, box);
    assert.equal(files.length, 1);
    assert.equal(files[0].versions.length, 100);
    assert.deepEqual(files[0].versions.map((version) => version.label), Array.from({ length: 100 }, (_, index) => `并发版本.md.${String(index + 1).padStart(3, "0")}`));
    assert.deepEqual(files[0].versions.map((version) => version.text), inputs.map((input) => input.text));

    await assert.rejects(() => saveSandbox(root, { box, id, folder: "user", name: "并发版本.md", text: "第 101 版" }), /100 版/);
    assert.equal(listSandbox(root, box)[0].versions.length, 100);

    const rolled = await rollbackSandbox(root, { box, id, version: 49 });
    assert.equal(rolled.file.versions.length, 100);
    assert.equal(rolled.file.head, 49);
    assert.equal(rolled.file.versions[49].text, "第 50 版");
    assert.equal(rolled.file.versions.at(-1)?.text, "第 100 版");
    const copyDir = path.join(root, box, "tree", "user", id);
    assert.equal(fs.readdirSync(copyDir).length, 100);
    await assert.rejects(() => saveSandbox(root, { box, id, folder: "user", name: "并发版本.md", text: "第 101 版" }), /100 版/);
    assert.equal(listSandbox(root, box)[0].versions.length, 100);
    assert.equal(listSandbox(root, box)[0].head, 49);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

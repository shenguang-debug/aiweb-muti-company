import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { packOffice } from "../src/office-pack.ts";
import { extractUpload, MAX_UPLOAD_BYTES } from "../src/upload-extract.ts";
import { login, request, startHarness } from "./harness.ts";

process.env.SANDBOX_MIRROR_ENGINE = "node";

const PDF_SAMPLE = Buffer.from(
  "%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /Contents 5 0 R >>\nendobj\n5 0 obj\n<< /Length 80 >>\nstream\nBT /F1 18 Tf 72 760 Td (Qingpai Manual \\(Sample\\)) Tj ET\nendstream\nendobj\n%%EOF\n",
  "latin1",
);

test("上传抽取支持文本、真实 OOXML 三件套和 PDF，并拒绝伪装或空文件", () => {
  const text = extractUpload("笔记.md", Buffer.from("\uFEFF# 标题\n正文 & <示例>", "utf8"));
  assert.equal(text, "# 标题\n正文 & <示例>");

  const docxText = "项目报告\n第一行\t单元格 A & B < C";
  assert.equal(extractUpload("项目报告.docx", packOffice("docx", docxText)), docxText);

  const xlsxText = "项目\t数量\n箱式侧抽\t6\n合计\t6";
  assert.equal(extractUpload("报价明细.xlsx", packOffice("xlsx", xlsxText)), xlsxText);

  const pptxText = "方案汇报\n第一页要点\n\n第二页";
  assert.equal(extractUpload("方案汇报.pptx", packOffice("pptx", pptxText)), pptxText);

  const pdfText = extractUpload("说明书.pdf", PDF_SAMPLE);
  assert.match(pdfText, /Qingpai Manual \(Sample\)/);

  assert.throws(() => extractUpload("伪装.md", Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00, 0x01])), /和扩展名对不上/);
  assert.throws(() => extractUpload("伪装.docx", Buffer.from("not a zip")), /Office/);
  assert.throws(() => extractUpload("伪装.pdf", Buffer.from("not a pdf")), /PDF/);
  assert.throws(() => extractUpload("空.txt", Buffer.alloc(0)), /空的/);
  assert.throws(() => extractUpload("../越权.md", Buffer.from("正文")), /不带路径/);
  assert.throws(() => extractUpload("脚本.exe", Buffer.from("正文")), /只接受/);
  assert.throws(() => extractUpload("过大.txt", Buffer.alloc(MAX_UPLOAD_BYTES + 1, 0x61)), /1 MB/);
});

test("上传用户文件接口支持一次多选多种真实格式，部分失败时返回已成功文件", async () => {
  const harness = await startHarness();
  try {
    const tech = await login(harness.base, "demo-tech");
    const box = randomUUID();
    const orderId = "P20261126102000";
    const upload = (name: string, bytes: Buffer) => ({ name, data: bytes.toString("base64") });
    const payload = {
      op: "upload",
      box,
      orderId,
      files: [
        upload("客户需求_示例.md", Buffer.from("# 客户需求\n工况：室内", "utf8")),
        upload("设备参数_示例.json", Buffer.from('{"型号":"QP-6","数量":6}', "utf8")),
        upload("供应商比价_示例.csv", Buffer.from("供应商,金额\n甲,待确认\n乙,待确认", "utf8")),
        upload("项目报告_示例.docx", packOffice("docx", "项目报告\n校验：通过")),
        upload("报价明细_示例.xlsx", packOffice("xlsx", "项目\t金额\n箱式侧抽\t待确认")),
        upload("方案汇报_示例.pptx", packOffice("pptx", "方案汇报\n第一页\n\n第二页")),
        upload("产品说明书_示例.pdf", PDF_SAMPLE),
        upload("脚本.exe", Buffer.from("MZ")),
      ],
    };
    const posted = await request(harness.base, tech, "POST", "/api/sandbox/mirror", payload);
    assert.equal(posted.status, 200, posted.text);
    const body = posted.json as {
      files: Array<{ id: string; name: string; folder: string; sourceName: string; orderId: string; classification?: string; versions: Array<{ text: string; label: string }> }>;
      failed: Array<{ name: string; message: string }>;
    };
    assert.equal(body.files.length, 7);
    assert.equal(body.failed.length, 1);
    assert.equal(body.failed[0].name, "脚本.exe");
    assert.match(body.failed[0].message, /只接受/);
    const byName = new Map(body.files.map((file) => [file.name, file]));
    assert.equal(byName.get("客户需求_示例.md")?.folder, "user");
    assert.equal(byName.get("客户需求_示例.md")?.sourceName, "");
    assert.equal(byName.get("客户需求_示例.md")?.orderId, orderId);
    assert.equal(byName.get("客户需求_示例.md")?.versions[0].text, "# 客户需求\n工况：室内");
    assert.equal(byName.get("客户需求_示例.md")?.versions[0].label, "客户需求_示例.md.001");
    assert.equal(byName.get("项目报告_示例.docx")?.versions[0].text, "项目报告\n校验：通过");
    assert.equal(byName.get("报价明细_示例.xlsx")?.versions[0].text, "项目\t金额\n箱式侧抽\t待确认");
    assert.equal(byName.get("方案汇报_示例.pptx")?.versions[0].text, "方案汇报\n第一页\n\n第二页");
    assert.match(byName.get("产品说明书_示例.pdf")?.versions[0].text ?? "", /Qingpai Manual/);
    for (const file of body.files) assert.ok(file.classification, `${file.name} 没有分类`);

    const listed = await request(harness.base, tech, "GET", `/api/sandbox/mirror?box=${box}`);
    assert.equal(listed.status, 200, listed.text);
    const files = (listed.json as { files: Array<{ name: string }> }).files;
    assert.equal(files.length, 7);
    assert.deepEqual(new Set(files.map((file) => file.name)), new Set(body.files.map((file) => file.name)));

    const allBad = await request(harness.base, tech, "POST", "/api/sandbox/mirror", {
      op: "upload",
      box,
      files: [{ name: "伪装.docx", data: Buffer.from("plain").toString("base64") }],
    });
    assert.equal(allBad.status, 400);
    assert.match((allBad.json as { message?: string }).message ?? "", /伪装\.docx/);

    const empty = await request(harness.base, tech, "POST", "/api/sandbox/mirror", { op: "upload", box, files: [] });
    assert.equal(empty.status, 400);
    assert.match((empty.json as { message?: string }).message ?? "", /先选择/);

    const tooMany = await request(harness.base, tech, "POST", "/api/sandbox/mirror", {
      op: "upload",
      box,
      files: Array.from({ length: 21 }, (_, index) => ({ name: `${index}.md`, data: Buffer.from("x").toString("base64") })),
    });
    assert.equal(tooMany.status, 400);
    assert.match((tooMany.json as { message?: string }).message ?? "", /最多上传 20/);
  } finally {
    await harness.close();
  }
});

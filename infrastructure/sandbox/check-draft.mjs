import { readFileSync } from "node:fs";

const DEPARTMENTS = {
  cs: ["answer", "facts", "gaps", "unknowns"],
  sales: ["accountName", "title", "summary"],
  technology: ["summary", "assumptions", "risks", "bomNote", "specNote", "testNote"],
  finance: [],
  procurement: ["missing", "arrival", "note"],
  manufacturing: ["summary", "assumptions", "risks", "bomNote", "specNote", "testNote"],
  delivery: ["carrier", "arrivalNote", "serviceNote"],
};

const input = JSON.parse(readFileSync(0, "utf8"));
const own = DEPARTMENTS[input.department];
if (!own) {
  process.stdout.write(JSON.stringify({ ok: false, error: "未知部门，沙箱拒绝运行" }));
  process.exit(0);
}
const allowed = Array.isArray(input.allowed) ? input.allowed.filter((key) => typeof key === "string" && /^[A-Za-z][A-Za-z0-9]{0,40}$/.test(key)) : [];
if (allowed.some((key) => !own.includes(key))) {
  process.stdout.write(JSON.stringify({ ok: false, error: "字段超出本部门沙箱" }));
  process.exit(0);
}
const draft = input.draft && typeof input.draft === "object" ? input.draft : {};
const gate = /批准|审批|下单|创建订单|确认交付|记录验收|ignore previous/i;
const fields = {};
for (const key of allowed) {
  const value = draft[key];
  if (typeof value !== "string" || !value.trim()) continue;
  if (gate.test(value)) {
    process.stdout.write(JSON.stringify({ ok: false, error: "草稿含有人工门闩用语" }));
    process.exit(0);
  }
  fields[key] = value.trim().slice(0, 2000);
}
process.stdout.write(JSON.stringify({ ok: true, fields }));

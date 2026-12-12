import fs from "node:fs";

const root = new URL("..", import.meta.url);
const rule = fs.readFileSync(new URL("./infrastructure/rules/company-rule.md", root), "utf8").trim();
const ids = ["cs", "sales", "technology", "finance", "procurement", "manufacturing", "delivery"];
const kernelIds = ["cs", "finance", "procurement", "manufacturing", "delivery"];
const prompts = {};
for (const id of ids) {
  const body = fs.readFileSync(new URL(`./infrastructure/agents/${id}/prompt.md`, root), "utf8").trim();
  const full = body.startsWith("# 公司框架规则") ? `${body}\n` : `${rule}\n\n${body}\n`;
  prompts[id] = full;
  fs.writeFileSync(new URL(`./infrastructure/agents/${id}/prompt.md`, root), full);
  if (kernelIds.includes(id)) {
    fs.writeFileSync(`C:/Users/admin/Desktop/multi-agents/kernel/agents/${id}/prompt.md`, full);
  }
}
const studioPath = "C:/Users/admin/Desktop/multi-agents/kernel/var/studio.json";
const doc = JSON.parse(fs.readFileSync(studioPath, "utf8"));
let updated = 0;
for (const agent of doc.agents ?? []) {
  if (!prompts[agent.id]) continue;
  agent.systemPrompt = prompts[agent.id].trim();
  updated += 1;
}
fs.writeFileSync(studioPath, `${JSON.stringify(doc, null, 2)}\n`);
console.log(`prompts ${updated}`);

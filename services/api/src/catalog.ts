import type { DatabaseSync } from "node:sqlite";
import { recordAudit } from "./audit.ts";
import type { Actor } from "./authz.ts";
import { sha256 } from "./crypto.ts";
import { all, get, run } from "./db.ts";
import { AppError } from "./errors.ts";
import { DEPT, GRANT_FROM, USER } from "./fixtures.ts";

export const MEMORY_BANNER = "参考摘录，不是本案例已确认的产品参数、成本、报价或验收标准。数值未确认。";

export const WORK_DEPT = {
  procurement: "10000000-0000-4000-8000-000000000007",
  manufacturing: "10000000-0000-4000-8000-000000000008",
  delivery: "10000000-0000-4000-8000-000000000009",
  warehouse: "10000000-0000-4000-8000-00000000000b",
} as const;

export const KERNEL_BRIDGE = "20000000-0000-4000-8000-000000000099";

const WORK_USER = {
  procurement: "20000000-0000-4000-8000-00000000000a",
  manufacturing: "20000000-0000-4000-8000-00000000000b",
  delivery: "20000000-0000-4000-8000-00000000000c",
  warehouse: "20000000-0000-4000-8000-00000000000e",
} as const;

const PLUGINS = [
  ["text", "文本预览"],
  ["image", "图片预览"],
  ["pdf", "PDF 预览"],
  ["office", "办公文档预览"],
  ["data", "表格预览"],
  ["cad", "图纸预览"],
] as const;

const SKILLS: Array<[string, string, string]> = [
  ["selection-lookup", "选型速查", "机型与排量对应直筒、U 型或箱式。数字未确认。"],
  ["customer-note", "对客说明", "只转述已授权摘录。"],
  ["requirement-brief", "需求摘要", "写给下一部门的交接草稿，由人提交。"],
  ["office-output", "办公输出", "结论、依据、表格、下一步。不生成文件。"],
  ["cost-note", "成本说明", "材料、人工、间接费用分列。金额由人填。"],
  ["credit-note", "信用说明", "只列缺口，不自动放行。"],
  ["kit-check", "齐套检查", "缺料与到货建议，写成草稿。"],
  ["compare-note", "比价说明", "只引用已授权摘录，不确认供应商。"],
  ["proposal-draft", "方案草稿", "摘要、假设、风险。"],
  ["tech-draft", "技术文件草稿", "BOM、规格、测试说明三栏，由人提交。"],
  ["ship-note", "发运说明", "承运、到达和签收字段的草稿。"],
  ["aftersales-note", "售后初判", "现象与已做检查，不承诺修好。"],
];

const RULE_TEXT = "报价审批、订单确认、交付复核、验收记录必须由人完成。Skill、规则和插件开关不能扩大权限。";

const STEP_COPY: Record<string, { delivery: string; reject: string }> = {
  intake: { delivery: "只记录客户原话和已知工况，不写价格、交期或验收结论。", reject: "打回：把未确认数字写成了报价，或缺少客户与工况。" },
  cs_structure: { delivery: "整理机型、排量、数量、工况。缺项要写明。", reject: "打回：缺机型、排量、数量或工况，或把摘录数字当成报价。" },
  sales_opportunity: { delivery: "建立档案和商机草稿。不创建已确认订单。", reject: "打回：商机里写了未经人确认的价格或交期。" },
  tech_proposal: { delivery: "技术方案只作为草稿，等人确认。", reject: "打回：草稿被写成了已通过的技术结论。" },
  sales_quote: { delivery: "报价版本由人提交。Agent 不生成金额。", reject: "打回：金额不是人填的，或没有对应的报价版本。" },
  finance_cost: { delivery: "成本分列由人填写。不写毛利百分比当结论。", reject: "打回：出现模型生成的金额，或信用结论缺失。" },
  quote_approval: { delivery: "报价审批停在人工门闩。", reject: "打回：没有被授权的人批准就进入了下一步。" },
  order_record: { delivery: "订单必须引用同一客户、同一商机下已由人批准的报价版本。", reject: "打回：订单没有对应的已批准报价。" },
  tech_project: { delivery: "技术任务只接收已确认的订单范围。", reject: "打回：任务范围超出已确认订单。" },
  tech_documents: { delivery: "BOM、规格和测试说明是草稿，由人提交。", reject: "打回：把参考摘录里的背压或转化率写成了验收标准。" },
  tech_review: { delivery: "技术成果审查由被授权的人决定。", reject: "打回：没有人工审查记录。" },
  delivery_pack: { delivery: "交付包只整理已审查的文件。不确认交付。", reject: "打回：包内文件没有审查记录，或把签收写成了验收。" },
  acceptance: { delivery: "客户验收由内部人员记录。Agent 不能代记。", reject: "打回：验收没有人记录，或记录人不是被授权员工。" },
};

export function ensureCatalog(db: DatabaseSync): void {
  run(
    db,
    `INSERT OR IGNORE INTO departments (id, code, name, department_type, is_seeded)
     VALUES (?, 'procurement', '采购', 'business', 1),
            (?, 'manufacturing', '制造', 'business', 1),
            (?, 'delivery', '交付', 'business', 1),
            (?, 'warehouse', '仓储', 'business', 1)`,
    WORK_DEPT.procurement,
    WORK_DEPT.manufacturing,
    WORK_DEPT.delivery,
    WORK_DEPT.warehouse,
  );
  run(
    db,
    `INSERT OR IGNORE INTO internal_users (id, username, display_name, email, principal_class, status)
     VALUES (?, 'kernel-bridge', '内核员工镜像', 'kernel-bridge@example.invalid', 'employee', 'active')`,
    KERNEL_BRIDGE,
  );
  const departmentUsers = [
    [WORK_USER.procurement, "demo-procurement", "合成采购员工", "demo-procurement@example.invalid", WORK_DEPT.procurement],
    [WORK_USER.manufacturing, "demo-manufacturing", "合成制造员工", "demo-manufacturing@example.invalid", WORK_DEPT.manufacturing],
    [WORK_USER.delivery, "demo-delivery", "合成交付员工", "demo-delivery@example.invalid", WORK_DEPT.delivery],
    [WORK_USER.warehouse, "demo-warehouse-desk", "合成仓储员工", "demo-warehouse-desk@example.invalid", WORK_DEPT.warehouse],
  ] as const;
  for (const [userId, username, displayName, email, departmentId] of departmentUsers) {
    run(
      db,
      `INSERT OR IGNORE INTO internal_users (id, username, display_name, email, principal_class, status)
       VALUES (?, ?, ?, ?, 'employee', 'active')`,
      userId,
      username,
      displayName,
      email,
    );
    const member = get<{ user_id: string }>(db, "SELECT user_id FROM department_memberships WHERE department_id = ? AND user_id = ?", departmentId, userId);
    if (!member) {
      run(
        db,
        `INSERT INTO department_memberships (department_id, user_id, membership_role, valid_from)
         VALUES (?, ?, 'member', ?)`,
        departmentId,
        userId,
        GRANT_FROM,
      );
    }
  }
  for (const [key, name] of PLUGINS) {
    run(
      db,
      `INSERT OR IGNORE INTO fixed_plugin_settings (plugin_key, approved_version, enabled, capability_scope, configured_by)
       VALUES (?, '1', 1, ?, ?)`,
      key,
      JSON.stringify([name]),
      USER.super,
    );
  }
  SKILLS.forEach(([code, name, description], index) => {
    const id = `81000000-0000-4000-8000-${(index + 1).toString(16).padStart(12, "0")}`;
    run(
      db,
      `INSERT OR IGNORE INTO skills (
        id, code, version, name, description, trust_level, manifest, content_digest, marketplace_status, status
      ) VALUES (?, ?, '1', ?, ?, 'reviewed', ?, ?, 'draft', 'enabled')`,
      id,
      code,
      name,
      description,
      JSON.stringify({ executes: false, grants: false }),
      sha256(`${code}\n${description}`),
    );
  });
  run(
    db,
    `INSERT OR IGNORE INTO system_rule_configs (
      id, code, version, name, description, rule_classification, rule_definition_text, content_digest, status, created_by, updated_by
    ) VALUES (?, 'human_gates', '1', '人工门闩', ?, 'internal', ?, ?, 'enabled', ?, ?)`,
    "82000000-0000-4000-8000-000000000001",
    RULE_TEXT,
    RULE_TEXT,
    sha256(RULE_TEXT),
    USER.super,
    USER.super,
  );
  for (const [code, copy] of Object.entries(STEP_COPY)) {
    run(
      db,
      `UPDATE workflow_steps
       SET delivery_standard_prompt = ?, acceptance_standard_prompt = ?
       WHERE code = ? AND delivery_standard_prompt = '提示词不是权限。只处理当前节点所需的合成资料。'`,
      copy.delivery,
      copy.reject,
      code,
    );
  }
  const retrievalSchema = JSON.stringify({
    type: "object",
    additionalProperties: false,
    required: ["question"],
    properties: { question: { type: "string" } },
  });
  const outputSchema = JSON.stringify({ type: "object", additionalProperties: false });
  run(
    db,
    `INSERT OR IGNORE INTO tools (
      id, code, version, name, risk_level, approval_mode, input_schema, output_schema, permission_scopes, content_digest, timeout_ms, rate_per_minute, idempotent
    ) VALUES (?, 'retrieval_query', '1', '授权范围向量检索', 'read_only', 'none', ?, ?, '[]', ?, 3000, 30, 1)`,
    "80000000-0000-4000-8000-000000000003",
    retrievalSchema,
    outputSchema,
    sha256(retrievalSchema),
  );
  const excelSchema = JSON.stringify({
    type: "object",
    additionalProperties: false,
    properties: {
      intakeId: { type: "string" },
      material: { type: "string" },
      labor: { type: "string" },
      overhead: { type: "string" },
    },
  });
  run(db, "UPDATE tools SET input_schema = ? WHERE code = 'fixed_cost_template'", excelSchema);
  for (const departmentId of [DEPT.customer_service, DEPT.sales, DEPT.technology, DEPT.finance, WORK_DEPT.procurement, WORK_DEPT.manufacturing, WORK_DEPT.delivery, WORK_DEPT.warehouse]) {
    run(
      db,
      `INSERT OR IGNORE INTO department_tool_bindings (department_id, tool_id, visible, enabled, configured_by)
       VALUES (?, '80000000-0000-4000-8000-000000000003', 1, 1, ?)`,
      departmentId,
      USER.super,
    );
  }
}

export function listCatalog(db: DatabaseSync): {
  plugins: Array<{ key: string; version: string; enabled: boolean; scope: string }>;
  skills: Array<{ code: string; name: string; description: string; status: string }>;
  connectors: Array<{ code: string; name: string; status: string }>;
  rules: Array<{ code: string; name: string; description: string; status: string }>;
} {
  const plugins = all<{ plugin_key: string; approved_version: string; enabled: number; capability_scope: string }>(
    db,
    "SELECT plugin_key, approved_version, enabled, capability_scope FROM fixed_plugin_settings ORDER BY plugin_key",
  ).map((row) => ({ key: row.plugin_key, version: row.approved_version, enabled: row.enabled === 1, scope: row.capability_scope }));
  const skills = all<{ code: string; name: string; description: string; status: string }>(
    db,
    "SELECT code, name, description, status FROM skills WHERE status != 'retired' ORDER BY name",
  );
  const connectors = all<{ code: string; name: string; status: string }>(
    db,
    "SELECT code, name, status FROM mcp_connectors WHERE status != 'retired' ORDER BY code",
  );
  const rules = all<{ code: string; name: string; description: string; status: string }>(
    db,
    "SELECT code, name, description, status FROM system_rule_configs WHERE status = 'enabled' AND rule_classification IN ('public', 'internal') ORDER BY code",
  );
  return { plugins, skills, connectors, rules };
}

export function setPluginEnabled(db: DatabaseSync, actor: Actor, key: string, enabled: boolean): { key: string; enabled: boolean } {
  if (actor.agentId || actor.principalClass !== "super_admin") {
    throw new AppError(403, "plugin_admin_only", "只有管理员能改固定插件开关。不能新增插件。");
  }
  const row = get<{ plugin_key: string }>(db, "SELECT plugin_key FROM fixed_plugin_settings WHERE plugin_key = ?", key);
  if (!row) throw new AppError(404, "plugin_list_absent", "不在既有固定插件清单里。不能补造。");
  run(
    db,
    "UPDATE fixed_plugin_settings SET enabled = ?, configured_by = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE plugin_key = ?",
    enabled ? 1 : 0,
    actor.userId,
    key,
  );
  recordAudit(db, {
    actorType: "user",
    actorUserId: actor.userId,
    action: "plugin.switch",
    resourceType: "fixed_plugin",
    decision: "allowed",
    metadata: { key, enabled },
  });
  return { key, enabled };
}

export function baseline(): Record<string, unknown> {
  return {
    bind: "127.0.0.1",
    sandbox: ["network none", "read-only root", "cap-drop ALL", "no-new-privileges", "pids-limit 64", "memory 128m", "cpus 0.5"],
    fallback: "容器 3 秒内不应答时，同一脚本在本机运行，隔离弱于容器。",
    gates: ["quote.approve", "order.confirm", "delivery.review", "acceptance.record"],
    gateway: {
      skillExecutes: false,
      pluginHostExecutes: false,
      mcpExternalDial: "allowlist",
      timeoutMsDefault: 3000,
      ratePerMinuteDefault: 30,
      schemaChecked: true,
      replayPersisted: true,
      approvalQueue: true,
    },
    retrieval: "知识库全文全员可读，用本地字符片段排序，没有调用云端模型。管理员可以把部门记忆合并进该部门知识库。公司索引仍要管理员批准。",
    approval: "权限、工具调用和公司索引由管理员批准。子管理员和管理 Agent 不能批。",
  };
}

export function kernelDepartmentId(deptCode: string): string | null {
  if (deptCode === "cs") return DEPT.customer_service;
  if (deptCode === "finance") return DEPT.finance;
  if (deptCode === "procurement") return WORK_DEPT.procurement;
  if (deptCode === "manufacturing") return WORK_DEPT.manufacturing;
  if (deptCode === "delivery") return WORK_DEPT.delivery;
  if (deptCode === "tech" || deptCode === "rd") return DEPT.technology;
  if (deptCode === "warehouse") return WORK_DEPT.warehouse;
  return null;
}

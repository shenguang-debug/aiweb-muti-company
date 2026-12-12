import type { DatabaseSync } from "node:sqlite";
import { authorize, type Actor } from "./authz.ts";
import { AGENT, DEPT } from "./fixtures.ts";

const BANNER = "参考摘录，不是本案例已确认的产品参数、成本、报价或验收标准。";

type Step = {
  id: string;
  name: string;
  agentId: string;
  departmentId: string;
  kind: "task" | "approval" | "sql" | "auto";
  instructions: string;
  inputs: string;
  outputs: string;
  approval: boolean;
  handoffTo: string;
  handoffRequired: string;
  handoffAccept: string;
  handoffNote: string;
  execution: "human-case" | "refused";
};

type Profile = {
  id: string;
  name: string;
  role: string;
  purpose: string;
  departmentId: string;
  openAgentId: string;
  model: { kind: string; baseUrl: string; name: string; temperature: number; timeoutMs: number };
  memory: { maxFacts: number; maxTurns: number; autoWrite: false };
  tools: Array<{ name: string; enabled: boolean; note: string }>;
  skills: Array<{ name: string; desc: string }>;
  rules: string[];
  context: { replayTurns: number; charCap: number; retrieve: string };
};

const CLOSED_TOOLS = [
  { name: "memory.write", enabled: false, note: "不自动写入长期记忆。" },
  { name: "memory.search", enabled: true, note: "只检索已授权摘录，不扫全库。" },
  { name: "calc", enabled: false, note: "清单保留。当前回合不执行。" },
  { name: "now", enabled: false, note: "清单保留。当前回合不执行。" },
  { name: "text.stats", enabled: false, note: "清单保留。当前回合不执行。" },
  { name: "bills.write", enabled: false, note: "不能写订单或报价。" },
  { name: "sql", enabled: false, note: "不执行工作流里的 SQL。" },
];

const PROFILES: Profile[] = [
  {
    id: "cs",
    name: "客服 · 销售",
    role: "对客咨询与接单",
    purpose: "对客答疑、选型说明、整理需求。报价、下单、交付和验收停在人工。",
    departmentId: DEPT.customer_service,
    openAgentId: AGENT.cs,
    model: { kind: "offline", baseUrl: "http://127.0.0.1:11434", name: "gemma4:kb", temperature: 0.3, timeoutMs: 90000 },
    memory: { maxFacts: 200, maxTurns: 20, autoWrite: false },
    tools: CLOSED_TOOLS,
    skills: [
      { name: "选型速查", desc: "机型与排量对应直筒、U 型或箱式。数字未确认。" },
      { name: "对客说明", desc: "只转述已授权摘录。" },
      { name: "需求摘要", desc: "写给下一部门的交接草稿，由人提交。" },
      { name: "办公输出", desc: "结论、依据、表格、下一步。不生成文件。" },
    ],
    rules: [
      "结论放前面。不编价格、库存与交期。",
      "资料里没有的数字转人工，不当成报价。",
      "客户说下单也只留下需求，不创建订单。",
    ],
    context: { replayTurns: 8, charCap: 1200, retrieve: "当前部门已授权摘录，最多两条。" },
  },
  {
    id: "finance",
    name: "财务",
    role: "核价与信用说明",
    purpose: "起草成本拆分说明。金额、毛利和信用结论由人填写，Agent 不生成金额。",
    departmentId: DEPT.finance,
    openAgentId: AGENT.finance,
    model: { kind: "offline", baseUrl: "http://127.0.0.1:11434", name: "gemma4:kb", temperature: 0.2, timeoutMs: 90000 },
    memory: { maxFacts: 200, maxTurns: 20, autoWrite: false },
    tools: CLOSED_TOOLS,
    skills: [
      { name: "成本说明", desc: "材料、人工、间接费用分列。金额由人填。" },
      { name: "信用说明", desc: "只列缺口，不自动放行。" },
      { name: "办公输出", desc: "结论、依据、表格、下一步。" },
    ],
    rules: [
      "不生成报价金额，也不写毛利百分比当结论。",
      "参考摘录里的毛利、额度数字不是本案门槛。",
      "审批报价是人工门闩。",
    ],
    context: { replayTurns: 8, charCap: 1200, retrieve: "财务已授权摘录。" },
  },
  {
    id: "procurement",
    name: "采购",
    role: "齐套与到货说明",
    purpose: "按参考资料起草齐套与缺料说明。不能下单，也不能把参考价当成成交价。",
    departmentId: DEPT.sales,
    openAgentId: AGENT.sales,
    model: { kind: "offline", baseUrl: "http://127.0.0.1:11434", name: "gemma4:kb", temperature: 0.2, timeoutMs: 90000 },
    memory: { maxFacts: 200, maxTurns: 20, autoWrite: false },
    tools: CLOSED_TOOLS,
    skills: [
      { name: "齐套检查", desc: "缺料与到货建议，写成草稿。" },
      { name: "比价说明", desc: "只引用已授权摘录，不确认供应商。" },
      { name: "办公输出", desc: "结论、依据、表格、下一步。" },
    ],
    rules: [
      "不能创建采购单或订单。",
      "参考摘录里的价差、缓冲天数不是本案规则。",
      "报价仍要人在案例里提交。",
    ],
    context: { replayTurns: 8, charCap: 1200, retrieve: "销售已授权摘录。" },
  },
  {
    id: "manufacturing",
    name: "制造",
    role: "方案、文件与评审草稿",
    purpose: "起草技术方案和文件说明。台架数字、转段和放行都是人工门闩。",
    departmentId: DEPT.technology,
    openAgentId: AGENT.tech,
    model: { kind: "offline", baseUrl: "http://127.0.0.1:11434", name: "gemma4:kb", temperature: 0.2, timeoutMs: 90000 },
    memory: { maxFacts: 200, maxTurns: 20, autoWrite: false },
    tools: CLOSED_TOOLS,
    skills: [
      { name: "方案草稿", desc: "摘要、假设、风险。" },
      { name: "技术文件草稿", desc: "BOM、规格、测试说明三栏，由人提交。" },
      { name: "办公输出", desc: "结论、依据、表格、下一步。" },
    ],
    rules: [
      "不把参考摘录里的背压、转化率写成验收结论。",
      "技术评审通过与否由被授权的人决定。",
      "Agent 不能放行转段。",
    ],
    context: { replayTurns: 8, charCap: 1200, retrieve: "技术已授权摘录。" },
  },
  {
    id: "delivery",
    name: "交付与售后",
    role: "发运与售后草稿",
    purpose: "起草发运和售后说明。确认交付、记录验收仍由人完成。",
    departmentId: DEPT.technology,
    openAgentId: AGENT.tech,
    model: { kind: "offline", baseUrl: "http://127.0.0.1:11434", name: "gemma4:kb", temperature: 0.3, timeoutMs: 90000 },
    memory: { maxFacts: 200, maxTurns: 20, autoWrite: false },
    tools: CLOSED_TOOLS,
    skills: [
      { name: "发运说明", desc: "承运、到达和签收字段的草稿。" },
      { name: "售后初判", desc: "现象与已做检查，不承诺修好。" },
      { name: "办公输出", desc: "结论、依据、表格、下一步。" },
    ],
    rules: [
      "不能确认交付，也不能记录验收。",
      "响应时限来自参考摘录，不是本案承诺。",
      "对客回复要回到客服节点，由人发出。",
    ],
    context: { replayTurns: 8, charCap: 1200, retrieve: "技术已授权摘录。" },
  },
];

function step(partial: Omit<Step, "execution"> & { execution?: Step["execution"] }): Step {
  return { execution: partial.kind === "sql" ? "refused" : "human-case", ...partial };
}

const WORKFLOWS: Array<{ id: string; name: string; source: string; installed: boolean; reason: string; steps: Step[] }> = [
  {
    id: "order-intake",
    name: "接单到交付",
    source: "kernel/agents/workflows/order-intake.json",
    installed: true,
    reason: "只展示顺序。真正往下走的是案例里的十三节点，由人提交。",
    steps: [
      step({ id: "s1", name: "需求摘要", agentId: "cs", departmentId: DEPT.customer_service, kind: "task", instructions: "整理客户、机型、数量、工况和期望交期。", inputs: "客户原话", outputs: "需求摘要", approval: false, handoffTo: "finance", handoffRequired: "customer|客户\nmodel|机型\nqty|数量\nduty|工况", handoffAccept: "customer\nmodel\nqty", handoffNote: "交给财务前先由人确认摘要。" }),
      step({ id: "s2", name: "财务结论", agentId: "finance", departmentId: DEPT.finance, kind: "approval", instructions: "人填写金额与信用结论。Agent 不生成金额。", inputs: "需求摘要", outputs: "财务结论", approval: true, handoffTo: "procurement", handoffRequired: "amount|金额\ncredit|信用结论", handoffAccept: "amount\ncredit", handoffNote: "金额必须是人提交的四位小数。" }),
      step({ id: "s3", name: "齐套结论", agentId: "procurement", departmentId: DEPT.sales, kind: "task", instructions: "缺料与到货建议。不能下单。", inputs: "财务结论", outputs: "齐套结论", approval: false, handoffTo: "manufacturing", handoffRequired: "missing|缺料\narrival|到货建议", handoffAccept: "missing\narrival", handoffNote: "齐套不是采购订单。" }),
      step({ id: "s4", name: "排产计划", agentId: "manufacturing", departmentId: DEPT.technology, kind: "task", instructions: "开工、完工和风险写成草稿。", inputs: "齐套结论", outputs: "排产计划", approval: false, handoffTo: "delivery", handoffRequired: "start|开工\nfinish|完工\nrisk|风险", handoffAccept: "start\nfinish\nrisk", handoffNote: "日期是草稿，不是承诺交期。" }),
      step({ id: "s5", name: "交付交接单", agentId: "delivery", departmentId: DEPT.technology, kind: "task", instructions: "承运、到达和售后联系人。确认交付仍是人工。", inputs: "排产计划", outputs: "交付交接单", approval: true, handoffTo: "cs", handoffRequired: "carrier|承运\narrival|预计到达", handoffAccept: "carrier\narrival", handoffNote: "签收和验收不由 Agent 记录。" }),
    ],
  },
  {
    id: "aftersales",
    name: "售后处理",
    source: "kernel/agents/workflows/aftersales.json",
    installed: true,
    reason: "三条草稿。不创建工单，也不承诺修好。",
    steps: [
      step({ id: "s1", name: "故障初判", agentId: "delivery", departmentId: DEPT.technology, kind: "task", instructions: "现象、故障码、已做检查。", inputs: "客户描述", outputs: "故障初判", approval: false, handoffTo: "manufacturing", handoffRequired: "symptom|现象\ncode|故障码\nchecked|已做检查", handoffAccept: "symptom\nchecked", handoffNote: "初判不是维修结论。" }),
      step({ id: "s2", name: "处理方案", agentId: "manufacturing", departmentId: DEPT.technology, kind: "task", instructions: "步骤、零件和停机说明，写成草稿。", inputs: "故障初判", outputs: "处理方案", approval: false, handoffTo: "cs", handoffRequired: "steps|步骤\nparts|零件\ndowntime|停机说明", handoffAccept: "steps", handoffNote: "零件不是采购单。" }),
      step({ id: "s3", name: "对客回复", agentId: "cs", departmentId: DEPT.customer_service, kind: "task", instructions: "按已授权说明写回复。不报价。", inputs: "处理方案", outputs: "对客回复", approval: true, handoffTo: "cs", handoffRequired: "reply|回复", handoffAccept: "reply", handoffNote: "发出前由客服确认。" }),
    ],
  },
  {
    id: "wf_quote_to_delivery",
    name: "询价到交付",
    source: "studio.json workflows",
    installed: true,
    reason: "保留步骤、交接必填和接收标准。SQL 步骤不执行。参考数字不是验收标准。",
    steps: [
      step({ id: "st_intake", name: "接单与选型", agentId: "cs", departmentId: DEPT.customer_service, kind: "task", instructions: "确认车型、排量、数量与交付地。参考口径：非道路优先箱式，中重卡 U 型，轻卡直筒。不编价格与交期。", inputs: "客户原话、车型、排量", outputs: "结构倾向 + 需求单", approval: false, handoffTo: "finance", handoffRequired: "customer|客户\nmodel|机型\ndisplacement|排量\nstructure|结构倾向\nbudget|目标预算\ndueAt|期望交期", handoffAccept: "customer\nmodel\ndisplacement>0\nstructure\nbudget>0", handoffNote: "缺机型、排量、预算任一不收。预算不是成交价。" }),
      step({ id: "st_snapshot", name: "写入订单快照", agentId: "cs", departmentId: DEPT.customer_service, kind: "sql", instructions: "原配置要写入 order_snapshots。本平台不执行这段 SQL。", inputs: "运行号、客户", outputs: "不写入", approval: false, handoffTo: "finance", handoffRequired: "customer|客户", handoffAccept: "customer", handoffNote: "无账单快照。金额不从这里产生。" }),
      step({ id: "st_quote", name: "核价与信用", agentId: "finance", departmentId: DEPT.finance, kind: "approval", instructions: "原配置要求成本、毛利、税率三行，并带有毛利和额度门槛。那些数字是参考摘录，不是本案门槛。审批由人完成。", inputs: "需求单", outputs: "报价版本", approval: true, handoffTo: "procurement", handoffRequired: "quoteId|报价单号\nprice|报价\nleadTime|交期\ncredit|信用结论", handoffAccept: "quoteId\nprice\nleadTime\ncredit", handoffNote: "价格和信用未通过就停在财务。" }),
      step({ id: "st_bom", name: "采购齐套", agentId: "procurement", departmentId: DEPT.sales, kind: "task", instructions: "原配置提到载体、衬垫、尿素喷嘴和两家比价。这里只做说明草稿，不能下单。", inputs: "报价版本", outputs: "齐套说明", approval: false, handoffTo: "manufacturing", handoffRequired: "bomId|BOM 版本\nsupplier|供应商说明\narrivalAt|到货建议\nmissing|缺件说明", handoffAccept: "bomId\nmissing", handoffNote: "缺件不必装成 0 才能看草稿。" }),
      step({ id: "st_trial", name: "实验批与台架", agentId: "manufacturing", departmentId: DEPT.technology, kind: "task", instructions: "原配置写了实验批套数、台架项数、背压和转化率。这些是参考摘录，不是本案验收标准。", inputs: "齐套说明", outputs: "测试说明草稿", approval: false, handoffTo: "manufacturing", handoffRequired: "batchId|批次说明\nbenchReport|测试说明", handoffAccept: "benchReport", handoffNote: "不根据参考阈值自动停线。" }),
      step({ id: "st_release", name: "转段放行", agentId: "manufacturing", departmentId: DEPT.technology, kind: "approval", instructions: "放行由被授权的人决定。Agent 不能放行。", inputs: "测试说明", outputs: "评审结论", approval: true, handoffTo: "delivery", handoffRequired: "releaseId|评审号\napprovedBy|确认人", handoffAccept: "releaseId\napprovedBy", handoffNote: "没有人工确认就不交给交付。" }),
      step({ id: "st_ship", name: "发运与签收", agentId: "delivery", departmentId: DEPT.technology, kind: "task", instructions: "排运和签收字段可以起草。确认交付和记录验收仍是人工。", inputs: "评审结论", outputs: "发运草稿", approval: true, handoffTo: "cs", handoffRequired: "waybill|运单说明\nsignedBy|签收说明", handoffAccept: "waybill", handoffNote: "签收文本不是验收记录。" }),
    ],
  },
  {
    id: "wf_agent_selfcheck",
    name: "Agent 自检",
    source: "studio.json workflows",
    installed: false,
    reason: "原流程含 SQL 写入且不停在人工门闩。本平台不安装这条运行链。",
    steps: [],
  },
  {
    id: "daily-summary",
    name: "部门日报",
    source: "kernel/agents/workflows/daily-summary.json",
    installed: false,
    reason: "原配置由管理员 Agent 汇总各部门对话并写回记忆。本平台不安装。",
    steps: [],
  },
];

function canRead(db: DatabaseSync, actor: Actor, departmentId: string): boolean {
  if (actor.principalClass === "super_admin" && !actor.agentId) return true;
  return authorize(db, actor, { action: "read", resourceType: "department_work", resourceId: departmentId }, { audit: false }).allowed;
}

export function deskFor(db: DatabaseSync, actor: Actor): { banner: string; profiles: Profile[]; workflows: typeof WORKFLOWS } {
  const profiles = PROFILES.filter((profile) => canRead(db, actor, profile.departmentId));
  const workflows = WORKFLOWS.map((workflow) => ({
    ...workflow,
    steps: workflow.steps.map((item) => canRead(db, actor, item.departmentId)
      ? item
      : { ...item, instructions: "细则在对方部门。", handoffRequired: "", handoffAccept: "", handoffNote: "" }),
  }));
  return { banner: BANNER, profiles, workflows };
}

import type { FlowStage } from './types';

/**
 * 默认流程：订单确认 → 技术分析 → 采购确认 → 资金确定 → 货物登记 → 样件制造 → 技术测试 → 批量生产 → 交付发运。
 * 每个环节可以改名、换负责部门、映射到订单状态、决定是否要审批。
 */
export const DEFAULT_FLOW: FlowStage[] = [
  {
    id: 'intake',
    name: '订单确认',
    desc: '确认客户、机型、数量、工况与交期，建立订单',
    owner: 'cs',
    status: 'unpaid',
    approval: false,
    topic: 'order.draft',
  },
  {
    id: 'tech',
    name: '技术分析',
    desc: '零件明细、CAD 数模与 BOM 分析，输出技术方案',
    owner: 'tech',
    status: 'making',
    approval: false,
    topic: 'tech.analysis',
  },
  {
    id: 'procurement',
    name: '采购确认',
    desc: '按 BOM 比价、锁交期，提交采购预算审批',
    owner: 'procurement',
    status: 'making',
    approval: true,
    topic: 'bom.explode',
  },
  {
    id: 'finance',
    name: '资金确定',
    desc: '核价、信用额度与资金安排，超限挂审批',
    owner: 'finance',
    status: 'making',
    approval: true,
    topic: 'quote.approved',
  },
  {
    id: 'warehouse',
    name: '货物登记',
    desc: '物料入库、生产领料与去向登记，数量以实点为准',
    owner: 'warehouse',
    status: 'making',
    approval: false,
    topic: 'goods.register',
  },
  {
    id: 'trial',
    name: '样件制造',
    desc: '技术交数模、仓储领料，完成试制样件',
    owner: 'manufacturing',
    status: 'making',
    approval: true,
    topic: 'trial.start',
  },
  {
    id: 'test',
    name: '技术测试',
    desc: '台架与性能验证；不通过退回制造重跑，通过转批量生产',
    owner: 'tech',
    status: 'making',
    approval: true,
    topic: 'tech.test',
  },
  {
    id: 'mass',
    name: '批量生产',
    desc: '爬坡、良率、出厂检验与装箱',
    owner: 'manufacturing',
    status: 'making',
    approval: true,
    topic: 'line.release',
  },
  {
    id: 'ship',
    name: '交付发运',
    desc: '排运、在途跟踪、现场安装、签收与售后',
    owner: 'delivery',
    status: 'ready',
    approval: true,
    topic: 'pod.received',
  },
];

export const DEPT_REQUIREMENT: Record<string, { deliver: string; reject: string; next: string; fields: Array<{ key: string; label: string }> }> = {
  cs: {
    deliver: "交出客户、机型、数量、工况。不写价格。交给技术前要人确认摘要。",
    reject: "缺客户、机型、数量或工况，或把未确认数字写成了报价。",
    next: "tech",
    fields: [
      { key: "customer", label: "客户" },
      { key: "model", label: "机型" },
      { key: "qty", label: "数量" },
      { key: "duty", label: "工况" },
    ],
  },
  tech: {
    deliver: "零件明细、数模说明和测试记录写成草稿。不写未确认的尺寸、材料和验收标准。",
    reject: "写了未确认的尺寸、材料或验收标准，或替人写成了通过 / 不通过。",
    next: "procurement",
    fields: [
      { key: "parts", label: "零件明细" },
      { key: "model", label: "数模" },
      { key: "test", label: "测试记录" },
    ],
  },
  finance: {
    deliver: "金额和信用结论由人填写。Agent 不生成金额。",
    reject: "金额不是人填的，或没有信用结论。",
    next: "warehouse",
    fields: [
      { key: "amount", label: "金额" },
      { key: "credit", label: "信用" },
    ],
  },
  procurement: {
    deliver: "缺料和到货建议写成草稿。齐套不是采购订单。",
    reject: "把齐套写成了采购订单，或把参考价当成成交价。",
    next: "finance",
    fields: [
      { key: "missing", label: "缺料" },
      { key: "arrival", label: "到货" },
    ],
  },
  manufacturing: {
    deliver: "开工、完工和风险写成草稿。日期不是承诺交期。",
    reject: "日期被写成了承诺交期，或没有人工确认就交给交付。",
    next: "delivery",
    fields: [
      { key: "start", label: "开工" },
      { key: "finish", label: "完工" },
      { key: "risk", label: "风险" },
    ],
  },
  delivery: {
    deliver: "承运和到达可以起草。签收和验收不由 Agent 记录。",
    reject: "签收被当成了验收记录，或没有人确认交付。",
    next: "cs",
    fields: [
      { key: "carrier", label: "承运" },
      { key: "arrival", label: "到达" },
    ],
  },
  warehouse: {
    deliver: "入库、领料、退库和调拨由人填写物料、数量和去向。没有实点就写未实点，不改库存。",
    reject: "写成了已经出库、已经调整库存，或报了没有实点的库存数量。",
    next: "manufacturing",
    fields: [
      { key: "item", label: "物料" },
      { key: "qty", label: "数量" },
      { key: "where", label: "去向" },
    ],
  },
  hr: {
    deliver: "事项和说明由人填写。这里不通过、不驳回。",
    reject: "把查看写成了已经通过或已经驳回。",
    next: "cs",
    fields: [
      { key: "item", label: "事项" },
      { key: "note", label: "说明" },
    ],
  },
};

export const APPROVAL_LABEL: Record<string, string> = {
  credit: '信用复核',
  po: '采购付款',
  release: '转段放行',
  ship: '发货放行',
};

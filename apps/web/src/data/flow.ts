import type { FlowStage } from './types';

/**
 * 默认流程：订单 → 财务 → 采购 → 制造（实验到量产）→ 交付。
 * 每个环节可以改名、换负责部门、映射到订单状态、决定是否要审批。
 */
export const DEFAULT_FLOW: FlowStage[] = [
  {
    id: 'intake',
    name: '接单与选型',
    desc: '确认机型、排量与数量，建立订单',
    owner: 'cs',
    status: 'unpaid',
    approval: false,
    topic: 'order.draft',
  },
  {
    id: 'finance',
    name: '核价与信用',
    desc: '成本、毛利、额度复核，超限挂审批',
    owner: 'finance',
    status: 'unpaid',
    approval: true,
    topic: 'quote.approved',
  },
  {
    id: 'procurement',
    name: '采购与齐套',
    desc: 'BOM 展开、两家以上比价、锁交期',
    owner: 'procurement',
    status: 'making',
    approval: false,
    topic: 'bom.explode',
  },
  {
    id: 'trial',
    name: '实验批与台架',
    desc: '3 套试制，台架 12 项验证',
    owner: 'manufacturing',
    status: 'making',
    approval: true,
    topic: 'trial.start',
  },
  {
    id: 'mass',
    name: '量产与质检',
    desc: '爬坡、良率、出厂检验与装箱',
    owner: 'manufacturing',
    status: 'ready',
    approval: true,
    topic: 'line.release',
  },
  {
    id: 'ship',
    name: '发运与签收',
    desc: '排运、在途跟踪、现场安装、签收',
    owner: 'delivery',
    status: 'done',
    approval: true,
    topic: 'pod.received',
  },
];

export const DEPT_REQUIREMENT: Record<string, { deliver: string; reject: string; next: string; fields: Array<{ key: string; label: string }> }> = {
  cs: {
    deliver: "交出客户、机型、数量、工况。不写价格。交给财务前要人确认摘要。",
    reject: "缺客户、机型、数量或工况，或把未确认数字写成了报价。",
    next: "finance",
    fields: [
      { key: "customer", label: "客户" },
      { key: "model", label: "机型" },
      { key: "qty", label: "数量" },
      { key: "duty", label: "工况" },
    ],
  },
  finance: {
    deliver: "金额和信用结论由人填写。Agent 不生成金额。",
    reject: "金额不是人填的，或没有信用结论。",
    next: "procurement",
    fields: [
      { key: "amount", label: "金额" },
      { key: "credit", label: "信用" },
    ],
  },
  procurement: {
    deliver: "缺料和到货建议写成草稿。齐套不是采购订单。",
    reject: "把齐套写成了采购订单，或把参考价当成成交价。",
    next: "manufacturing",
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
  quality: {
    deliver: "对象和意见由人填写。这不是放行，也不写通过或不合格。",
    reject: "写成了通过、不合格，或把意见当成了转段放行。",
    next: "manufacturing",
    fields: [
      { key: "target", label: "对象" },
      { key: "note", label: "意见" },
    ],
  },
  warehouse: {
    deliver: "物料和去向由人填写。没有实点就写未实点。不改库存。",
    reject: "写成了已经出库，或报了没有实点的库存数量。",
    next: "manufacturing",
    fields: [
      { key: "item", label: "物料" },
      { key: "where", label: "去向" },
    ],
  },
  rd: {
    deliver: "订单和说明由人填写。不写未确认的尺寸、材料和验收标准。",
    reject: "写了未确认的尺寸、材料或验收标准。",
    next: "manufacturing",
    fields: [
      { key: "order", label: "订单" },
      { key: "note", label: "说明" },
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

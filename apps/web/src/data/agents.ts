export type AgentId = "cs" | "finance" | "procurement" | "manufacturing" | "delivery";

export type Skill = { name: string; desc: string; calls: number };
export type DataSet = { name: string; desc: string; rows: string };

export type Agent = {
  id: AgentId;
  name: string;
  short: string;
  role: string;
  dept: string;
  color: string;
  soft: string;
  initial: string;
  tagline: string;
  purpose: string;
  model: string;
  rules: string[];
  skills: Skill[];
  datasets: DataSet[];
  handoffTo: AgentId[];
  topics: string[];
  sla: string;
  /** 该 Agent 对外提供的接口动作，页面据此生成文档 */
  actions: { name: string; method: "POST" | "GET"; path: string; desc: string }[];
  token: string;
  sample: string;
};

export const AGENTS: Agent[] = [
  {
    id: "cs",
    name: "客服 · 销售",
    short: "客服",
    role: "对客咨询与接单",
    dept: "客服 / 销售",
    color: "#1f6f5c",
    soft: "#e7f1ec",
    initial: "客",
    tagline: "接住客户的第一句话",
    purpose:
      "对客答疑、选型建议、建立订单草稿；报价、账期与货期交财务复核，故障报修转交付派单。",
    model: "deepseek-chat · 温度 0.3",
    rules: [
      "结论放第一句，每轮最多三句；不复述客户刚说过的机型。",
      "不编价格、库存与货期；资料里没有数字就转财务，并请客户留下需求。",
      "只有客户明确说「下单」才建订单草稿，不主动盘问姓名电话。",
    ],
    skills: [
      { name: "选型速查", desc: "机型 + 排量 → 直筒 / U 型 / 箱式", calls: 1284 },
      { name: "对客 FAQ", desc: "质保、再生、结晶、压差口径", calls: 642 },
      { name: "建单草稿", desc: "生成订单草稿并挂到看板", calls: 96 },
      { name: "会话摘要", desc: "每轮结束写给下一个部门", calls: 431 },
    ],
    datasets: [
      { name: "catalog.json", desc: "三款总成外形与模块", rows: "12 条" },
      { name: "kb/柴油/24-选型速查", desc: "口语 → 结构倾向", rows: "18 条" },
      { name: "kb/业务/rule1.md", desc: "销售规范与人设", rows: "1 份" },
      { name: "chats.sqlite", desc: "对客会话（只读本会话）", rows: "8.4k 行" },
    ],
    handoffTo: ["finance", "delivery"],
    topics: ["quote.request", "order.draft", "service.request"],
    sla: "首次响应 < 3 分钟",
    actions: [
      { name: "对话", method: "POST", path: "/chat", desc: "发送一条客户或同事消息，返回答复与可选交接" },
      { name: "在建订单", method: "GET", path: "/orders", desc: "按当前 Agent 权限返回在办订单" },
      { name: "交接", method: "POST", path: "/handoff", desc: "把会话与订单摘要交给下游部门" },
    ],
    token: "qp_cs_7f3c2a",
    sample: "矿卡 10L，高粉尘，40 套怎么选？",
  },
  {
    id: "finance",
    name: "财务",
    short: "财务",
    role: "核价、账期与放行",
    dept: "财务",
    color: "#9a6a1f",
    soft: "#f7efdf",
    initial: "财",
    tagline: "每一笔报价都算得清",
    purpose:
      "核价、毛利校验、客户信用额度复核、开票与回款对账；超额度或低于毛利下限的单据必须人工审批。",
    model: "deepseek-chat · 温度 0.2",
    rules: [
      "报价必须带成本、毛利、税率三行，不给区间模糊数。",
      "首单客户额度超过 20 万，自动生成信用复核审批。",
      "毛利低于 18% 一律驳回，并注明可调整项。",
    ],
    skills: [
      { name: "核价单", desc: "成本 + 运费 + 税率 → 单价", calls: 512 },
      { name: "信用复核", desc: "额度、账期、历史回款", calls: 87 },
      { name: "开票计划", desc: "按节点开票与收款提醒", calls: 143 },
      { name: "毛利预警", desc: "低于阈值自动挂起", calls: 39 },
    ],
    datasets: [
      { name: "bills.sqlite", desc: "订单金额与状态", rows: "1.2k 行" },
      { name: "信用额度表", desc: "客户额度与账期", rows: "96 家" },
      { name: "成本卡", desc: "载体、衬垫、封装工时", rows: "42 项" },
    ],
    handoffTo: ["procurement", "cs"],
    topics: ["quote.approved", "credit.check", "invoice.plan"],
    sla: "核价 < 2 小时",
    actions: [
      { name: "对话", method: "POST", path: "/chat", desc: "核价、毛利、额度与开票口径" },
      { name: "在建订单", method: "GET", path: "/orders", desc: "返回待核价与待放行的订单" },
      { name: "交接", method: "POST", path: "/handoff", desc: "核价通过后交给采购" },
    ],
    token: "qp_fin_4b8d10",
    sample: "P20261126003 的毛利和额度怎么样？",
  },
  {
    id: "procurement",
    name: "采购",
    short: "采购",
    role: "比价、齐套与交期",
    dept: "采购",
    color: "#2f6ea8",
    soft: "#e8f0f8",
    initial: "采",
    tagline: "料齐了，产线才敢承诺",
    purpose:
      "按 BOM 展开询价、供应商比价、锁交期、来料检验；缺料风险提前 72 小时报制造。",
    model: "deepseek-chat · 温度 0.2",
    rules: [
      "同规格至少两家比价，价差超过 8% 需写明原因。",
      "载体、衬垫、尿素喷嘴三类关键件不许单一供应商。",
      "交期承诺要留 5 个工作日缓冲。",
    ],
    skills: [
      { name: "BOM 展开", desc: "总成 → 模块 → 关键件", calls: 388 },
      { name: "供应商比价", desc: "三家报价与到货表现", calls: 276 },
      { name: "齐套检查", desc: "缺料清单与替代料", calls: 214 },
      { name: "来料检验", desc: "抽检与不合格处理", calls: 95 },
    ],
    datasets: [
      { name: "供应商库", desc: "载体 / 衬垫 / 喷嘴 / 壳体", rows: "58 家" },
      { name: "物料库", desc: "DEMO 料号与替代件", rows: "310 项" },
      { name: "PO 台账", desc: "在途与到货", rows: "74 单" },
    ],
    handoffTo: ["manufacturing", "finance"],
    topics: ["bom.explode", "po.request", "shortage.alert"],
    sla: "齐套确认 < 1 天",
    actions: [
      { name: "对话", method: "POST", path: "/chat", desc: "齐套、比价与替代料" },
      { name: "在建订单", method: "GET", path: "/orders", desc: "返回待齐套的订单" },
      { name: "交接", method: "POST", path: "/handoff", desc: "齐套后把 BOM 与到货日交给制造" },
    ],
    token: "qp_pro_9c2e55",
    sample: "P20261125002 还缺什么料？",
  },
  {
    id: "manufacturing",
    name: "制造",
    short: "制造",
    role: "实验批到量产",
    dept: "制造",
    color: "#a8562f",
    soft: "#f8ece6",
    initial: "造",
    tagline: "先跑通三套，再谈四十套",
    purpose:
      "实验批试制、台架与背压验证、量产爬坡、良率与 8D；转段必须人工放行。",
    model: "deepseek-chat · 温度 0.2",
    rules: [
      "实验批未通过台架 12 项，不进量产。",
      "背压超过 18 kPa 或转化率低于 92%，立即停线。",
      "每批留 2 套样件做 PEMS 复核。",
    ],
    skills: [
      { name: "试制排程", desc: "实验批 3 套 → 台架", calls: 167 },
      { name: "台架验证", desc: "背压、转化率、结晶", calls: 203 },
      { name: "量产爬坡", desc: "节拍、良率、瓶颈", calls: 121 },
      { name: "8D 报告", desc: "异常闭环与再发防止", calls: 46 },
    ],
    datasets: [
      { name: "工艺库", desc: "封装、焊接、衬垫装配", rows: "36 份" },
      { name: "台架数据", desc: "WHSC / WHTC 结果", rows: "128 组" },
      { name: "质量台账", desc: "不良与返修", rows: "219 条" },
    ],
    handoffTo: ["delivery", "procurement"],
    topics: ["trial.start", "line.release", "quality.hold"],
    sla: "转段评审 < 4 小时",
    actions: [
      { name: "对话", method: "POST", path: "/chat", desc: "试制、台架与产能" },
      { name: "在建订单", method: "GET", path: "/orders", desc: "返回已开线与待转段订单" },
      { name: "交接", method: "POST", path: "/handoff", desc: "量产后交给交付排运" },
    ],
    token: "qp_mfg_2d7a91",
    sample: "P20261124001 的台架结果和节拍？",
  },
  {
    id: "delivery",
    name: "交付",
    short: "交付",
    role: "发运、安装与售后",
    dept: "交付",
    color: "#5b5fa8",
    soft: "#ececf8",
    initial: "交",
    tagline: "装上车，才算交付",
    purpose:
      "排运、发运跟踪、现场安装指导、签收与售后工单；客户侧进度同步到外部门户。",
    model: "deepseek-chat · 温度 0.3",
    rules: [
      "发运前必须有质检放行和装箱单。",
      "矿卡、农机订单默认安排现场安装指导。",
      "售后工单 24 小时内首次响应，不承诺「一定修好」。",
    ],
    skills: [
      { name: "排运计划", desc: "整车 / 零担 / 专线", calls: 254 },
      { name: "发运跟踪", desc: "承运商节点回传", calls: 712 },
      { name: "安装指导", desc: "现场 checklist 与视频", calls: 88 },
      { name: "售后工单", desc: "故障初判与派工", calls: 176 },
    ],
    datasets: [
      { name: "物流台账", desc: "承运商与在途", rows: "63 单" },
      { name: "工单库", desc: "报修与处理状态", rows: "157 条" },
      { name: "安装档案", desc: "车型与接口尺寸", rows: "45 份" },
    ],
    handoffTo: ["cs", "manufacturing"],
    topics: ["ship.plan", "service.ticket", "pod.received"],
    sla: "发运确认 < 8 小时",
    actions: [
      { name: "对话", method: "POST", path: "/chat", desc: "发运、安装与售后工单" },
      { name: "在建订单", method: "GET", path: "/orders", desc: "返回待发运与售后中的订单" },
      { name: "交接", method: "POST", path: "/handoff", desc: "签收或报修结果回传客服" },
    ],
    token: "qp_del_6e0b38",
    sample: "P20261120004 发到哪了？",
  },
];

export const agentById = (id: string) => AGENTS.find((a) => a.id === id);

export const HANDLE: Record<string, string> = {
  cs: "cs@qingpai.demo",
  finance: "finance@qingpai.demo",
  procurement: "buy@qingpai.demo",
  manufacturing: "plant@qingpai.demo",
  delivery: "delivery@qingpai.demo",
};

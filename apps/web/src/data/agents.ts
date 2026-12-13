export type AgentId =
  | "cs"
  | "finance"
  | "procurement"
  | "manufacturing"
  | "delivery"
  | "quality"
  | "warehouse"
  | "hr"
  | "rd";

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
      { name: "选型速查", desc: "机型 + 排量 → 直筒 / U 型 / 箱式", calls: 0 },
      { name: "对客 FAQ", desc: "质保、再生、结晶、压差口径", calls: 0 },
      { name: "建单草稿", desc: "生成订单草稿并挂到看板", calls: 0 },
      { name: "会话摘要", desc: "每轮结束写给下一个部门", calls: 0 },
    ],
    datasets: [
      { name: "catalog.json", desc: "三款总成外形与模块", rows: "只读" },
      { name: "kb/柴油/24-选型速查", desc: "口语 → 结构倾向", rows: "只读" },
      { name: "kb/业务/rule1.md", desc: "销售规范与人设", rows: "只读" },
      { name: "chats.sqlite", desc: "对客会话（只读本会话）", rows: "只读" },
    ],
    handoffTo: ["finance", "delivery"],
    topics: ["quote.request", "order.draft", "service.request"],
    sla: "价格和交期交给财务，这里不报分钟数",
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
      "金额、毛利、税率没有人确认之前，只写待财务确认。",
      "额度是否超限由人看账，不要报目录价或编一个额度。",
      "助手不能通过核价，也不能把摘录里的数字写成报价。",
    ],
    skills: [
      { name: "核价单", desc: "成本 + 运费 + 税率 → 单价", calls: 0 },
      { name: "信用复核", desc: "额度、账期、历史回款", calls: 0 },
      { name: "开票计划", desc: "按节点开票与收款提醒", calls: 0 },
      { name: "毛利预警", desc: "低于阈值自动挂起", calls: 0 },
    ],
    datasets: [
      { name: "bills.sqlite", desc: "订单金额与状态", rows: "只读" },
      { name: "信用额度表", desc: "客户额度与账期", rows: "只读" },
      { name: "成本卡", desc: "载体、衬垫、封装工时", rows: "只读" },
    ],
    handoffTo: ["procurement", "cs"],
    topics: ["quote.approved", "credit.check", "invoice.plan"],
    sla: "核价由人确认",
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
      "按 BOM 展开询价、供应商比价、锁交期、来料检验。缺料告诉制造，不报提前多少小时。",
    model: "deepseek-chat · 温度 0.2",
    rules: [
      "同规格至少两家比价，价差超过 8% 需写明原因。",
      "载体、衬垫、尿素喷嘴三类关键件不许单一供应商。",
      "交期承诺要留 5 个工作日缓冲。",
    ],
    skills: [
      { name: "BOM 展开", desc: "总成 → 模块 → 关键件", calls: 0 },
      { name: "供应商比价", desc: "三家报价与到货表现", calls: 0 },
      { name: "齐套检查", desc: "缺料清单与替代料", calls: 0 },
      { name: "来料检验", desc: "抽检与不合格处理", calls: 0 },
    ],
    datasets: [
      { name: "供应商库", desc: "载体 / 衬垫 / 喷嘴 / 壳体", rows: "只读" },
      { name: "物料库", desc: "DEMO 料号与替代件", rows: "只读" },
      { name: "PO 台账", desc: "在途与到货", rows: "只读" },
    ],
    handoffTo: ["manufacturing", "finance"],
    topics: ["bom.explode", "po.request", "shortage.alert"],
    sla: "齐套由人确认",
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
      { name: "试制排程", desc: "实验批 3 套 → 台架", calls: 0 },
      { name: "台架验证", desc: "背压、转化率、结晶", calls: 0 },
      { name: "量产爬坡", desc: "节拍、良率、瓶颈", calls: 0 },
      { name: "8D 报告", desc: "异常闭环与再发防止", calls: 0 },
    ],
    datasets: [
      { name: "工艺库", desc: "封装、焊接、衬垫装配", rows: "只读" },
      { name: "台架数据", desc: "WHSC / WHTC 结果", rows: "只读" },
      { name: "质量台账", desc: "不良与返修", rows: "只读" },
    ],
    handoffTo: ["delivery", "procurement"],
    topics: ["trial.start", "line.release", "quality.hold"],
    sla: "转段由人放行",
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
      "售后先初判，客户同意后才建工单。不承诺一定修好，也不报响应时限。",
    ],
    skills: [
      { name: "排运计划", desc: "整车 / 零担 / 专线", calls: 0 },
      { name: "发运跟踪", desc: "承运商节点回传", calls: 0 },
      { name: "安装指导", desc: "现场 checklist 与视频", calls: 0 },
      { name: "售后工单", desc: "故障初判与派工", calls: 0 },
    ],
    datasets: [
      { name: "物流台账", desc: "承运商与在途", rows: "只读" },
      { name: "工单库", desc: "报修与处理状态", rows: "只读" },
      { name: "安装档案", desc: "车型与接口尺寸", rows: "只读" },
    ],
    handoffTo: ["cs", "manufacturing"],
    topics: ["ship.plan", "service.ticket", "pod.received"],
    sla: "发运由人确认",
    actions: [
      { name: "对话", method: "POST", path: "/chat", desc: "发运、安装与售后工单" },
      { name: "在建订单", method: "GET", path: "/orders", desc: "返回待发运与售后中的订单" },
      { name: "交接", method: "POST", path: "/handoff", desc: "签收或报修结果回传客服" },
    ],
    token: "qp_del_6e0b38",
    sample: "P20261120004 发到哪了？",
  },
  {
    id: "quality",
    name: "质量",
    short: "质量",
    role: "检验意见，不代替放行",
    dept: "质量",
    color: "#1c6b52",
    soft: "#e7f1ec",
    initial: "质",
    tagline: "意见给人看，放行仍由人决定",
    purpose: "对照已有记录写检验意见。不写通过、不合格，也不代替转段或发货放行。",
    model: "deepseek-chat · 温度 0.2",
    rules: [
      "没有检验记录就写待确认。",
      "助手不写通过或不合格。",
      "放行仍走审批台，由人决定。",
    ],
    skills: [
      { name: "检验意见", desc: "把现象和待确认项写成草稿", calls: 0 },
      { name: "故障对照", desc: "只查已有故障词，不新增结论", calls: 0 },
    ],
    datasets: [{ name: "故障词库", desc: "已导入的故障名称", rows: "只读" }],
    handoffTo: ["manufacturing", "delivery"],
    topics: ["quality.note"],
    sla: "意见当天可交",
    actions: [
      { name: "对话", method: "POST", path: "/chat", desc: "起草检验意见" },
      { name: "在建订单", method: "GET", path: "/orders", desc: "查看相关订单" },
      { name: "交接", method: "POST", path: "/handoff", desc: "把意见交给制造或交付" },
    ],
    token: "qp_qa_4b1e20",
    sample: "这张单的检验意见还缺什么？",
  },
  {
    id: "warehouse",
    name: "仓储",
    short: "仓储",
    role: "领料登记，不改库存",
    dept: "仓储",
    color: "#6a5a32",
    soft: "#f4efe4",
    initial: "仓",
    tagline: "先登记，数量以实点为准",
    purpose: "登记领料的物料和去向。没有实点就不写数量，也不改库存。",
    model: "deepseek-chat · 温度 0.2",
    rules: [
      "没有实点就写未实点。",
      "领料登记不是出库单。",
      "不报库存数量。",
    ],
    skills: [
      { name: "领料登记", desc: "记下物料和去向", calls: 0 },
      { name: "零件对照", desc: "只查已有零件名称", calls: 0 },
    ],
    datasets: [{ name: "零件表", desc: "已有名称。单价未确认的不报金额", rows: "只读" }],
    handoffTo: ["manufacturing", "procurement"],
    topics: ["draw.note"],
    sla: "登记后交给制造",
    actions: [
      { name: "对话", method: "POST", path: "/chat", desc: "起草领料说明" },
      { name: "在建订单", method: "GET", path: "/orders", desc: "查看相关订单" },
      { name: "交接", method: "POST", path: "/handoff", desc: "把领料登记交给制造" },
    ],
    token: "qp_wh_8c3d11",
    sample: "这张领料要交到哪个部门？",
  },
  {
    id: "hr",
    name: "人事",
    short: "人事",
    role: "查看申请，不代替审批",
    dept: "人事",
    color: "#3d5c6e",
    soft: "#e7eef2",
    initial: "人",
    tagline: "申请在这里看，通过仍由管理员",
    purpose: "查看请假、报销、领料、用印和权限申请。晋升、调岗、离职要管理员通过才会改账号。",
    model: "deepseek-chat · 温度 0.2",
    rules: [
      "助手不通过、不驳回人事申请。",
      "报销不生成费用，领料不改库存。",
      "申请人只是署名，不会因此拿到审批权。",
    ],
    skills: [
      { name: "申请队列", desc: "按类型列出待处理申请", calls: 0 },
      { name: "职务变更", desc: "只说明晋升、调岗、离职会改账号", calls: 0 },
    ],
    datasets: [],
    handoffTo: ["finance", "warehouse"],
    topics: ["affair.note"],
    sla: "当天可查看",
    actions: [
      { name: "对话", method: "POST", path: "/chat", desc: "说明申请状态" },
      { name: "交接", method: "POST", path: "/handoff", desc: "把需要别的部门看的申请交出去" },
    ],
    token: "qp_hr_2a9f44",
    sample: "现在有哪些还没处理的申请？",
  },
  {
    id: "rd",
    name: "研发",
    short: "研发",
    role: "变更说明，不写未确认参数",
    dept: "研发",
    color: "#3f4f86",
    soft: "#eceef8",
    initial: "研",
    tagline: "说明交给制造，参数仍要人确认",
    purpose: "把变更说明交给制造。不写未确认的尺寸、材料和验收标准。",
    model: "deepseek-chat · 温度 0.2",
    rules: [
      "未确认的尺寸、材料和验收标准不写。",
      "变更说明不是已发布的图纸。",
      "制造是否采用，由人决定。",
    ],
    skills: [
      { name: "变更说明", desc: "写下要制造注意的点", calls: 0 },
      { name: "目录对照", desc: "只查产品目录里已有的名称", calls: 0 },
    ],
    datasets: [{ name: "产品目录", desc: "已有名称。演示参考价不是报价", rows: "只读" }],
    handoffTo: ["manufacturing", "quality"],
    topics: ["change.note"],
    sla: "说明当天可交",
    actions: [
      { name: "对话", method: "POST", path: "/chat", desc: "起草变更说明" },
      { name: "在建订单", method: "GET", path: "/orders", desc: "查看相关订单" },
      { name: "交接", method: "POST", path: "/handoff", desc: "把说明交给制造" },
    ],
    token: "qp_rd_7e2c55",
    sample: "这张单要补一句变更说明",
  },
];

export const agentById = (id: string) => AGENTS.find((a) => a.id === id);

export const HANDLE: Record<string, string> = {
  cs: "cs@qingpai.demo",
  finance: "finance@qingpai.demo",
  procurement: "buy@qingpai.demo",
  manufacturing: "plant@qingpai.demo",
  delivery: "delivery@qingpai.demo",
  quality: "quality@qingpai.demo",
  warehouse: "warehouse@qingpai.demo",
  hr: "hr@qingpai.demo",
  rd: "rd@qingpai.demo",
};

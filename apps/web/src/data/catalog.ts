export type Product = {
  sku: string;
  name: string;
  alias: string;
  price: number;
  summary: string;
  fit: string;
  tags: string[];
  pros: string;
};

export const PRODUCTS: Product[] = [
  {
    sku: "EGP-INLINE",
    name: "筒式集成",
    alias: "直筒 / 直排",
    price: 21500,
    summary: "一根圆筒，DOC、DPF、混合器、SCR 沿轴线排开，结构直观、成本最低。",
    fit: "2–8L · 轻卡与城市配送",
    tags: ["轴向最长", "径向占位小", "整段拆装"],
    pros: "底盘规整时最好装，紧耦合布置起燃快。",
  },
  {
    sku: "EGP-U",
    name: "U 型集成",
    alias: "两筒折返",
    price: 24300,
    summary: "两根筒并排折返，DOC+DPF 一筒、SCR+ASC 一筒，夹角按车架调。",
    fit: "8–10L · 中重卡与工程车",
    tags: ["轴向更短", "绕开车架", "夹角可调"],
    pros: "底盘紧凑或不规则时的默认选择，不要退回直筒。",
  },
  {
    sku: "EGP-BOX",
    name: "箱式 / 侧抽",
    alias: "箱体封装",
    price: 22400,
    summary: "箱体收拢各段，DPF 可从侧面抽出清灰或更换，不必拆整台总成。",
    fit: "8L 以上 · 矿卡、挖机、收割机",
    tags: ["侧抽维护", "高粉尘工况", "维保工时低"],
    pros: "非道路、农机与矿卡优先；径向占位最大、成本最高。",
  },
];

export const productBySku = (sku: string) => PRODUCTS.find((p) => p.sku === sku);

export const MODULES = [
  { code: "DOC", name: "氧化催化", desc: "氧化 CO/HC 与可溶有机物，提高 NO₂ 帮助再生。" },
  { code: "DPF", name: "颗粒捕集", desc: "壁流过滤碳烟，需要再生；灰分不能靠烧掉。" },
  { code: "MIXER", name: "尿素混合器", desc: "让尿素雾化、蒸发、混合均匀，减少结晶。" },
  { code: "SCR", name: "选择性还原", desc: "在合适排温下用氨还原 NOx。" },
  { code: "ASC", name: "氨逃逸催化", desc: "把多余氨处理掉，降低二次排放。" },
];

export const FLOW = [
  { key: "intake", name: "订单确认", desc: "机型 + 排量定外形，客户可门户自助建单，客服核对录入", owner: "客服" },
  { key: "tech", name: "技术分析", desc: "接口、背压、再生与匹配风险先算清，出技术方案", owner: "技术" },
  { key: "procurement", name: "采购确认", desc: "BOM 展开、三家比价、锁交期，付款挂审批", owner: "采购" },
  { key: "finance", name: "资金确定", desc: "成本、毛利、额度一次核清，信用复核挂审批", owner: "财务" },
  { key: "warehouse", name: "货物登记", desc: "来料清点、批次登记、齐套入位", owner: "仓储" },
  { key: "trial", name: "样件制造", desc: "按图试制样件，工艺参数留档，转段由人放行", owner: "制造" },
  { key: "test", name: "技术测试", desc: "台架背压、转化率与一致性验证，测试报告签认", owner: "技术" },
  { key: "mass", name: "批量生产", desc: "量产排班、一次合格率与关键件追溯", owner: "制造" },
  { key: "ship", name: "交付发运", desc: "排运、在途节点、现场安装、签收与售后工单", owner: "交付" },
];

export const FAQ = [
  {
    q: "箱式、U 型和直筒怎么选？",
    a: "先看怎么装上车：矿卡、收割机、挖机这类非道路与高粉尘场景优先箱式侧抽；8–10L 的中重卡道路车倾向 U 型；2–8L 轻卡、底盘规整时用直筒。底部空间紧张不等于要选直筒——直筒轴向最长。",
  },
  {
    q: "再生灯老是亮，能不能加尿素解决？",
    a: "一般不是。再生灯与压差、碳载有关，尿素主要管氮氧化物。先看压差读数和最近几次再生是否完成，再判断是碳烟多、灰分堵，还是传感器或压差管的问题。",
  },
  {
    q: "灰分清了还是没劲？",
    a: "灰分不能靠再生烧掉，需要专业清灰或按手册评估滤芯。如果清灰后压差仍高，要排查压差管接反、堵塞或传感器读数异常。",
  },
  {
    q: "报价和交期多久能给？",
    a: "选型可以先给结构倾向。价格与交期由人工核价，这里不报回复时限。留下机型和排量，客服会把需求交给财务。",
  },
  {
    q: "订单进度在哪里看？",
    a: "登录客户账号后，在「订单进度」能看到待支付、制造中、待交付、售后中、完成交付五个状态，以及每一次交接记录与物流节点。",
  },
];

// 共享类型与格式化工具。所有页面与脚本都用这一份口径。

export type OrderStatus = 'unpaid' | 'making' | 'ready' | 'aftersales' | 'done';

export type StatusMeta = {
  id: OrderStatus;
  name: string;
  short: string;
  desc: string;
  tone: string;
};

export const STATUSES: StatusMeta[] = [
  { id: 'unpaid', name: '待支付', short: '待支付', desc: '订单已建，等待定金或全款', tone: 'amber' },
  { id: 'making', name: '制造中', short: '制造中', desc: '采购齐套、试制与量产排程', tone: 'blue' },
  { id: 'ready', name: '待交付', short: '待交付', desc: '已下线质检，等待发运与签收', tone: 'violet' },
  { id: 'aftersales', name: '售后中', short: '售后中', desc: '已签收，处理质保、维修与备件', tone: 'red' },
  { id: 'done', name: '完成交付', short: '完成交付', desc: '签收完成，售后已关闭', tone: 'green' },
];

export const statusMeta = (id: OrderStatus): StatusMeta =>
  STATUSES.find((s) => s.id === id) ?? STATUSES[0];

export const statusIndex = (id: OrderStatus) => STATUSES.findIndex((s) => s.id === id);

export type FlowStage = {
  id: string;
  name: string;
  desc: string;
  owner: string;
  status: OrderStatus;
  approval: boolean;
  topic: string;
};

export type OrderEvent = {
  at: number;
  title: string;
  by: string;
  note?: string;
  status?: OrderStatus;
};

export type Shipment = { carrier: string; no: string; status: string; eta: string; at: number };
export type Doc = { name: string; kind: string };

export type Order = {
  id: string;
  customer: string;
  customerId: string;
  contact: string;
  phone: string;
  product: string;
  productName: string;
  qty: number;
  amount: number;
  unitPrice: number;
  scenario: string;
  displacement: string;
  status: OrderStatus;
  stageId: string;
  progress: number;
  createdAt: number;
  dueAt: number;
  owner: string;
  acceptedBy?: string;
  servedBy?: string;
  risk?: string;
  paidAt?: number;
  source: 'portal' | 'workspace';
  events: OrderEvent[];
  shipments: Shipment[];
  docs: Doc[];
  workOrders?: WorkOrder[];
};

export type WorkOrder = {
  orderId: string;
  billId: string;
  staffId?: string;
  creationTime?: string;
  completionTime?: string;
  processAmount?: string;
  processContent: string;
  remark?: string;
  status: string;
  productSku?: string;
  acceptedBy?: string;
  repairer?: string;
  service?: string;
  lockedPart?: { partNo?: string; name?: string; module?: string } | null;
  relatedParts?: Array<{ partNo?: string; name?: string }>;
  identity?: Record<string, unknown> | null;
};

export type ApprovalType = 'credit' | 'po' | 'release' | 'ship';

export type Approval = {
  id: string;
  orderId: string;
  title: string;
  type: ApprovalType;
  amount: number | null;
  requester: string;
  need: string;
  basis: string[];
  status: 'pending' | 'approved' | 'rejected';
  at: number;
  decidedAt?: number;
  note?: string;
  /** 通过后要推进到的流程环节 */
  stageId?: string;
};

export type A2AEvent = {
  id: string;
  at: number;
  from: string;
  to: string;
  topic: string;
  orderId: string;
  summary: string;
  status: 'delivered' | 'waiting' | 'done';
};

export type MessageCard =
  | { kind: 'quote'; rows: { label: string; value: string }[] }
  | { kind: 'table'; head: string[]; rows: string[][] }
  | { kind: 'order'; orderId: string; rows: { k: string; v: string }[] }
  | { kind: 'approval'; approvalId: string; title: string; amount: string; need: string };

export type Message = {
  id: string;
  agentId: string;
  role: 'agent' | 'staff' | 'customer' | 'system';
  at: number;
  text: string;
  brief?: { title: string; lines: string[] };
  chips?: string[];
  handoff?: { from: string; to: string; topic: string; orderId?: string; summary?: string };
  approvalId?: string;
  orderId?: string;
  card?: MessageCard;
};

export type CustomAgent = {
  id: string;
  name: string;
  role: string;
  purpose: string;
  initial: string;
  color: string;
  soft: string;
  createdAt: number;
  enabled: boolean;
};

export type PortalFile = {
  id: string;
  name: string;
  kind: 'image' | 'file' | 'order';
  detail?: string;
};

export type PortalMessage = {
  id: string;
  at: number;
  role: 'customer' | 'agent' | 'staff';
  channel: 'sales' | 'after';
  text: string;
  orderId?: string;
  files?: PortalFile[];
  card?: { kind: 'order-form' } | { kind: 'order-ok'; orderId: string };
};

export type Session = {
  role: 'employee' | 'customer';
  id: string;
  deptId?: string;
  name: string;
  company?: string;
  title?: string;
  contact?: string;
  phone?: string;
  at: number;
};

export type AppState = {
  v: number;
  orders: Order[];
  approvals: Approval[];
  events: A2AEvent[];
  messages: Record<string, Message[]>;
  portal: Record<string, PortalMessage[]>;
  custom: CustomAgent[];
  flow: FlowStage[];
  policy: Record<ApprovalType, 'always' | 'ask' | 'never'>;
  createdAt: number;
};

export const money = (n: number) => '¥' + Math.round(n).toLocaleString('zh-CN');

export const number = (n: number) => Math.round(n).toLocaleString('zh-CN');

const cn = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const partsOf = (ts: number) => {
  const out: Record<string, string> = {};
  for (const p of cn.formatToParts(ts)) out[p.type] = p.value;
  return out;
};

export const shortDate = (ts: number) => {
  const p = partsOf(ts);
  return `${p.month}-${p.day}`;
};

export const clock = (ts: number) => {
  const p = partsOf(ts);
  return `${p.hour}:${p.minute}`;
};

export const dateTime = (ts: number) => `${shortDate(ts)} ${clock(ts)}`;

export const timeAgo = (ts: number) => {
  const diff = Date.now() - ts;
  if (diff < 60_000) return '刚刚';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`;
  if (diff < 7 * 86_400_000) return `${Math.floor(diff / 86_400_000)} 天前`;
  return shortDate(ts);
};

export const idNow = (prefix = '') => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    prefix +
    d.getFullYear() +
    pad(d.getMonth() + 1) +
    pad(d.getDate()) +
    pad(d.getHours()) +
    pad(d.getMinutes()) +
    pad(d.getSeconds())
  );
};

export const uid = (prefix = 'x') =>
  prefix + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);

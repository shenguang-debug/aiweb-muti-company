/** 人事和日常事务。通过之前不改账号；金额和证件只保留申请原文。 */

export const AFFAIR_KINDS = [
  { id: "promote", group: "人事", label: "晋升", fields: ["nextTitle", "nextAgent", "note"], item: "事项", start: "开始", end: "结束" },
  { id: "transfer", group: "人事", label: "调岗", fields: ["nextTitle", "nextAgent", "note"], item: "事项", start: "开始", end: "结束" },
  { id: "resign", group: "人事", label: "离职", fields: ["note"], item: "事项", start: "开始", end: "结束" },
  { id: "cert", group: "人事", label: "资质", fields: ["item", "end", "note"], item: "证件名称", start: "开始", end: "登记的到期日" },
  { id: "leave", group: "出勤", label: "请假", fields: ["start", "end", "cover", "note"], item: "事项", start: "开始", end: "结束" },
  { id: "lieu", group: "出勤", label: "调休", fields: ["start", "end", "cover", "note"], item: "事项", start: "开始", end: "结束" },
  { id: "overtime", group: "出勤", label: "加班", fields: ["start", "end", "note"], item: "事项", start: "开始", end: "结束" },
  { id: "punch", group: "出勤", label: "补卡", fields: ["start", "note"], item: "事项", start: "哪一天", end: "结束" },
  { id: "trip", group: "出勤", label: "出差", fields: ["start", "end", "place", "cover", "note"], item: "事项", start: "开始", end: "结束" },
  { id: "expense", group: "事务", label: "报销", fields: ["item", "amount", "note"], item: "事由", start: "开始", end: "结束" },
  { id: "visit", group: "事务", label: "接待", fields: ["start", "item", "place", "note"], item: "来访人", start: "来访日期", end: "结束" },
  { id: "draw", group: "事务", label: "领料", fields: ["item", "note"], item: "要领的物料", start: "开始", end: "结束" },
  { id: "seal", group: "事务", label: "用印", fields: ["item", "note"], item: "文件名称", start: "开始", end: "结束" },
  { id: "access", group: "事务", label: "权限", fields: ["item", "note"], item: "要开的权限", start: "开始", end: "结束" },
];

export const AFFAIR_NOTE =
  "先记成待处理。通过之后才会改职务、调动部门或停用离职账号。报销金额、加班、补卡、领料、资质、用印和权限只保留申请原文：不生成费用，不算出勤小时，不改库存，也不当作证书已核验或合同、沙箱已放行。申请人只是这次申请的署名，不会因此拿到审批权。";

const STATUS = { pending: "待处理", approved: "已通过", rejected: "已驳回" };

export function affairKind(id) {
  return AFFAIR_KINDS.find((item) => item.id === id) || AFFAIR_KINDS[4];
}

export function affairStatus(id) {
  return STATUS[id] || id || "—";
}

export function affairLine(row) {
  const bits = [];
  if (row.nextTitle) bits.push(`职务改为 ${row.nextTitle}`);
  if (row.nextAgentName) bits.push(`调到 ${row.nextAgentName}`);
  if (row.start) bits.push(row.end ? `${row.start} 至 ${row.end}` : row.start);
  if (row.place) bits.push(row.place);
  if (row.item) bits.push(row.item);
  if (row.kind === "expense" && row.amount) bits.push(`申请金额 ${row.amount}（未确认）`);
  if (row.cover) bits.push(`申请人 ${row.cover}`);
  if (row.note) bits.push(row.note);
  return bits.join(" · ") || "没有补充说明";
}

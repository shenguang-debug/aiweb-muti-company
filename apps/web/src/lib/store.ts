import type {
  AppState,
  Approval,
  ApprovalType,
  FlowStage,
  Message,
  Order,
  OrderStatus,
  PortalMessage,
  Session,
} from '../data/types';
import { SEED, DEMO_ACCOUNTS } from '../data/seed';
import { AGENTS } from '../data/agents';
import { APPROVAL_LABEL } from '../data/flow';
import { money, uid, idNow, statusMeta } from '../data/types';

const KEY = 'qp.state.v4';
const SESSION_KEY = 'qp.session.v1';

export const state = {
  load(): AppState {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AppState;
        if (parsed && parsed.v === 4 && Array.isArray(parsed.orders)) {
          if (!Array.isArray(parsed.custom)) parsed.custom = [];
          return parsed;
        }
      }
    } catch {
      /* 损坏的数据直接重建 */
    }
    const fresh: AppState = JSON.parse(JSON.stringify(SEED));
    localStorage.setItem(KEY, JSON.stringify(fresh));
    return fresh;
  },
  save(s: AppState) {
    localStorage.setItem(KEY, JSON.stringify(s));
  },
  reset(): AppState {
    const fresh: AppState = JSON.parse(JSON.stringify(SEED));
    localStorage.setItem(KEY, JSON.stringify(fresh));
    return fresh;
  },
};

export const auth = {
  get(): Session | null {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? (JSON.parse(raw) as Session) : null;
    } catch {
      return null;
    }
  },
  set(s: Session) {
    localStorage.setItem(SESSION_KEY, JSON.stringify(s));
  },
  clear() {
    localStorage.removeItem(SESSION_KEY);
  },
  login(role: 'employee' | 'customer', id: string, password: string): Session | null {
    if (role === 'employee') {
      const a = DEMO_ACCOUNTS.employee.find((x) => x.id === id);
      if (!a || a.password !== password) return null;
      const s: Session = { role: 'employee', id: a.id, name: a.name, title: a.title, at: Date.now() };
      this.set(s);
      return s;
    }
    const c = DEMO_ACCOUNTS.customer.find((x) => x.id === id);
    if (!c || c.password !== password) return null;
    const s: Session = {
      role: 'customer',
      id: c.id,
      name: c.name,
      company: c.company,
      contact: c.contact,
      phone: c.phone,
      at: Date.now(),
    };
    this.set(s);
    return s;
  },
  /** 页面守卫：未登录或身份不符就跳登录页，并记住回来地址 */
  guard(role: 'employee' | 'customer'): Session | null {
    const s = this.get();
    if (s && s.role === role) return s;
    const next = encodeURIComponent(location.pathname + location.search);
    location.replace(`/login/?role=${role}&next=${next}`);
    return null;
  },
};

export const people = {
  agent(state: AppState, id: string) {
    const base = AGENTS.find((a) => a.id === id);
    if (base) return { id: base.id, name: base.name, short: base.short, color: base.color, soft: base.soft, initial: base.initial, role: base.role };
    const custom = state.custom.find((c) => c.id === id);
    if (custom) return { id: custom.id, name: custom.name, short: custom.name, color: custom.color, soft: custom.soft, initial: custom.initial, role: custom.role };
    return { id, name: id, short: id, color: '#59616a', soft: '#eef0f1', initial: '·', role: '未分配' };
  },
  agentList(state: AppState) {
    const base = AGENTS.map((a) => ({ id: a.id, name: a.name, short: a.short, color: a.color, soft: a.soft, initial: a.initial, role: a.role }));
    const extra = state.custom.filter((c) => c.enabled).map((c) => ({ id: c.id, name: c.name, short: c.name, color: c.color, soft: c.soft, initial: c.initial, role: c.role }));
    return [...base, ...extra];
  },
};

export const flow = {
  index(s: AppState, stageId: string) {
    return s.flow.findIndex((x) => x.id === stageId);
  },
  stage(s: AppState, stageId: string) {
    return s.flow.find((x) => x.id === stageId);
  },
  next(s: AppState, stageId: string): FlowStage | undefined {
    const i = s.flow.findIndex((x) => x.id === stageId);
    return i >= 0 ? s.flow[i + 1] : undefined;
  },
  approvalType(stage: FlowStage): ApprovalType {
    if (stage.id === 'finance' || /信用|核价/.test(stage.name)) return 'credit';
    if (stage.id === 'procurement' || /采购|齐套/.test(stage.name)) return 'po';
    if (stage.id === 'ship' || /发运|发货|签收/.test(stage.name)) return 'ship';
    return 'release';
  },
  progress(s: AppState, stageId: string) {
    const i = s.flow.findIndex((x) => x.id === stageId);
    if (i < 0) return 0;
    return Math.min(100, Math.round(((i + 1) / s.flow.length) * 100));
  },
};

const addEvent = (s: AppState, ev: AppState['events'][number]) => {
  s.events.unshift(ev);
};

const pushMessage = (s: AppState, agentId: string, msg: Message) => {
  if (!s.messages[agentId]) s.messages[agentId] = [];
  s.messages[agentId].push(msg);
};

export const ordersApi = {
  advanceTo(s: AppState, order: Order, stageId: string, byName: string, note?: string) {
    const target = flow.stage(s, stageId);
    if (!target) return;
    const before = flow.stage(s, order.stageId);
    order.stageId = target.id;
    order.status = target.status;
    order.owner = target.owner;
    order.progress = flow.progress(s, target.id);
    order.events.push({
      at: Date.now(),
      title: `进入「${target.name}」`,
      by: byName,
      note: note ?? target.desc,
      status: target.status,
    });
    const toName = people.agent(s, target.owner).name;
    addEvent(s, {
      id: uid('a'),
      at: Date.now(),
      from: before?.owner ?? target.owner,
      to: target.owner,
      topic: target.topic,
      orderId: order.id,
      summary: `${order.id}：${note ?? target.desc}`,
      status: 'delivered',
    });
    pushMessage(s, target.owner, {
      id: uid('m'),
      agentId: target.owner,
      role: 'system',
      at: Date.now(),
      text: `${order.id} 已进入「${target.name}」，由${byName}推进。${note ? `\n${note}` : ''}`,
      orderId: order.id,
    });
    return toName;
  },

  /** 推进到下一环节；需要审批时先生成审批，不直接跳过 */
  advance(s: AppState, order: Order, byName: string): { ok: boolean; message: string; approval?: Approval } {
    const i = flow.index(s, order.stageId);
    const next = s.flow[i + 1];
    if (!next) return { ok: false, message: '已经是流程最后一个环节。' };
    const pending = s.approvals.find((a) => a.orderId === order.id && a.status === 'pending');
    if (pending) return { ok: false, message: `还有待审批 ${pending.id}，先处理审批再推进。` };

    if (next.approval) {
      const type = flow.approvalType(next);
      const mode = s.policy[type];
      if (mode === 'never') return { ok: false, message: `「${APPROVAL_LABEL[type]}」设为从不允许，不能进入下一环节。` };
      const already = s.approvals.find((a) => a.orderId === order.id && a.stageId === next.id && a.status === 'pending');
      if (already) return { ok: false, message: `已提交审批 ${already.id}，等待人工处理。` };

      const approval: Approval = {
        id: 'AP-' + String(1045 + s.approvals.length),
        orderId: order.id,
        title: `${next.name} · ${APPROVAL_LABEL[type]}`,
        type,
        amount: type === 'credit' || type === 'po' ? order.amount : null,
        requester: next.owner,
        need: `${order.customer} ${order.productName} ${order.qty} 套，申请进入「${next.name}」`,
        basis: [
          `${order.id} · 当前状态 ${statusMeta(order.status).name}`,
          `金额 ${money(order.amount)}`,
          `流程环节：${s.flow.map((x) => x.name).join(' → ')}`,
        ],
        status: 'pending',
        at: Date.now(),
        stageId: next.id,
      };
      s.approvals.unshift(approval);
      order.events.push({
        at: Date.now(),
        title: `提交${APPROVAL_LABEL[type]}审批`,
        by: byName,
        note: `${approval.id} · 目标环节「${next.name}」`,
      });
      addEvent(s, {
        id: uid('a'),
        at: Date.now(),
        from: order.owner,
        to: next.owner,
        topic: next.topic,
        orderId: order.id,
        summary: `${approval.id} 等待审批：${order.id} 进入「${next.name}」`,
        status: 'waiting',
      });
      pushMessage(s, next.owner, {
        id: uid('m'),
        agentId: next.owner,
        role: 'system',
        at: Date.now(),
        text: `${order.id} 申请进入「${next.name}」，已提交 ${APPROVAL_LABEL[type]}审批 ${approval.id}。`,
        orderId: order.id,
      });
      return { ok: true, message: `已提交审批 ${approval.id}，通过后进入「${next.name}」。`, approval };
    }

    ordersApi.advanceTo(s, order, next.id, byName);
    return { ok: true, message: `已进入「${next.name}」。` };
  },

  decide(s: AppState, approval: Approval, decision: 'approved' | 'rejected', byName: string, note?: string) {
    approval.status = decision;
    approval.decidedAt = Date.now();
    approval.note = note || approval.note;
    const order = s.orders.find((o) => o.id === approval.orderId);
    if (order) {
      order.events.push({
        at: Date.now(),
        title: `${approval.title} ${decision === 'approved' ? '已通过' : '已驳回'}`,
        by: byName,
        note: note || approval.note,
      });
      if (decision === 'approved' && approval.stageId) {
        ordersApi.advanceTo(s, order, approval.stageId, byName, `${approval.id} 已通过，放行进入下一环节`);
      }
    }
    pushMessage(s, approval.requester, {
      id: uid('m'),
      agentId: approval.requester,
      role: 'system',
      at: Date.now(),
      text: `${approval.id} ${approval.title} ${decision === 'approved' ? '已通过' : '已驳回'}（${byName}）。${note ? `\n${note}` : ''}`,
      orderId: approval.orderId,
    });
  },

  setStatus(s: AppState, order: Order, status: OrderStatus, byName: string, note?: string) {
    order.status = status;
    const label = status === 'unpaid' ? '待支付' : status === 'making' ? '制造中' : status === 'ready' ? '待交付' : status === 'aftersales' ? '售后中' : '完成交付';
    if (status === 'done') {
      order.progress = 100;
      const last = s.flow[s.flow.length - 1];
      if (last) {
        order.stageId = last.id;
        order.owner = last.owner;
      }
    }
    if (status === 'aftersales' && order.progress < 90) order.progress = 95;
    order.events.push({ at: Date.now(), title: `状态更新为「${label}」`, by: byName, note, status });
    pushMessage(s, order.owner, {
      id: uid('m'),
      agentId: order.owner,
      role: 'system',
      at: Date.now(),
      text: `${order.id} 状态更新为「${label}」（${byName}）。`,
      orderId: order.id,
    });
  },

  create(s: AppState, input: { customer: string; customerId: string; contact: string; phone: string; sku: string; productName: string; qty: number; unitPrice: number; scenario: string; displacement: string; source: 'portal' | 'workspace'; by: string }): Order {
    const first = s.flow[0];
    const amount = input.unitPrice * input.qty;
    const order: Order = {
      id: idNow('P'),
      customer: input.customer,
      customerId: input.customerId,
      contact: input.contact,
      phone: input.phone,
      product: input.sku,
      productName: input.productName,
      qty: input.qty,
      amount,
      unitPrice: input.unitPrice,
      scenario: input.scenario || '待补充',
      displacement: input.displacement || '待补充',
      status: first?.status ?? 'unpaid',
      stageId: first?.id ?? 'intake',
      progress: 5,
      createdAt: Date.now(),
      dueAt: Date.now() + 26 * 86_400_000,
      owner: first?.owner ?? 'cs',
      source: input.source,
      events: [
        {
          at: Date.now(),
          title: input.source === 'portal' ? '客户门户建单' : '订单创建',
          by: input.by,
          note: `${input.scenario || '需求待补充'} · ${input.qty} 套`,
          status: 'unpaid',
        },
      ],
      shipments: [],
      docs: [{ name: '客户需求.md', kind: '订单' }],
    };
    s.orders.unshift(order);
    addEvent(s, {
      id: uid('a'),
      at: Date.now(),
      from: 'cs',
      to: 'finance',
      topic: 'order.draft',
      orderId: order.id,
      summary: `新订单 ${order.id}，${order.customer} ${order.productName} ${order.qty} 套，请核价`,
      status: 'delivered',
    });
    return order;
  },
};

export const portal = {
  thread(s: AppState, customerId: string): PortalMessage[] {
    if (!s.portal[customerId]) s.portal[customerId] = [];
    return s.portal[customerId];
  },
  ensureGreeting(s: AppState, session: Session) {
    const list = portal.thread(s, session.id);
    if (list.length) return list;
    list.push({
      id: uid('pm'),
      at: Date.now(),
      role: 'agent',
      channel: 'sales',
      text: `你好，${session.company ?? session.name}。我是清排智造的销售助手，可以先按车型和排量给结构倾向；报价与交期由财务人工核价。`,
    });
    return list;
  },
};

export const stats = {
  counts(s: AppState) {
    const out: Record<OrderStatus, number> = { unpaid: 0, making: 0, ready: 0, aftersales: 0, done: 0 };
    for (const o of s.orders) out[o.status]++;
    return out;
  },
  pending(s: AppState) {
    return s.approvals.filter((a) => a.status === 'pending');
  },
  openOrders(s: AppState) {
    return s.orders.filter((o) => o.status !== 'done').length;
  },
  monthDelivered(s: AppState) {
    const now = new Date();
    return s.orders.filter((o) => o.status === 'done' && new Date(o.dueAt).getMonth() === now.getMonth()).length;
  },
};

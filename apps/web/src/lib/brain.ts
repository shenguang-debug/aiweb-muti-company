import type { AppState, MessageCard, Order, Session, Message } from '../data/types';
import { agentById, AGENTS } from '../data/agents';
import { money, statusMeta, uid } from '../data/types';
import { flow, people } from './store';

export type Reply = {
  text: string;
  chips?: string[];
  card?: MessageCard;
  handoff?: Message['handoff'];
  orderId?: string;
};

const has = (text: string, words: string[]) => words.some((w) => text.includes(w));

const findOrder = (s: AppState, text: string): Order | undefined => {
  const m = text.match(/P\d{8,}/i);
  if (m) {
    const byId = s.orders.find((o) => o.id.toUpperCase() === m[0].toUpperCase());
    if (byId) return byId;
  }
  return undefined;
};

const orderLine = (s: AppState, o: Order) => {
  const next = flow.next(s, o.stageId);
  const st = statusMeta(o.status);
  return `${o.id} · ${o.customer} · ${o.productName} ${o.qty} 套\n当前状态：${st.name}${next ? `；下一环节「${next.name}」` : '；流程已走完'}。`;
};

export function selection(text: string): { sku: string; name: string; why: string } | null {
  const offRoad = has(text, ['矿卡', '挖机', '挖掘机', '装载机', '收割机', '农机', '农业', '拖拉机', '发电', '非道路', '高粉尘']);
  if (offRoad) {
    return {
      sku: 'EGP-BOX',
      name: '箱式 / 侧抽',
      why: '非道路、农机与高粉尘工况优先箱式侧抽，DPF 能从侧面抽出清灰，维保工时低。',
    };
  }
  if (has(text, ['轻卡', '配送', '4.5', '4．5', '2升', '3升', '5升', '城市'])) {
    return { sku: 'EGP-INLINE', name: '筒式集成（直筒）', why: '2–8L 轻卡、底盘规整时直筒最好装，轴向虽长但径向占位小、成本最低。' };
  }
  if (has(text, ['10l', '10升', '10 升', '10排', '重卡', '矿运'])) {
    return { sku: 'EGP-U', name: 'U 型集成', why: '8–10L 中重卡底盘紧凑，U 型折返能绕开车架，轴向更短。' };
  }
  if (has(text, ['8l', '8升', '8 升', '中卡', '空间', '底盘紧', '装不下'])) {
    return { sku: 'EGP-U', name: 'U 型集成', why: '8L 档、底部空间紧张先考虑 U 型；直筒轴向最长，不建议硬塞。' };
  }
  return null;
}

const financeQuote = (s: AppState, o?: Order): Reply => {
  if (!o) {
    return {
      text: '核价要三样：成本卡（载体、衬垫、封装工时）、运费、数量。\n把机型、排量与数量给我，我出单价、毛利和税率三行，不给区间。',
      chips: ['skill · 核价单', 'data · 成本卡'],
    };
  }
  const margin = o.events.map((e) => e.note?.match(/毛利\s*([\d.]+)%/)).filter(Boolean).pop();
  const rows: { label: string; value: string }[] = [
    { label: '订单金额', value: money(o.amount) },
    { label: '单价（含税）', value: money(o.unitPrice) },
    { label: '数量', value: `${o.qty} 套` },
    { label: '毛利', value: margin ? `${margin[1]}%` : '待成本卡复核' },
  ];
  return {
    text: `${o.id} 的核价口径如下。毛利低于 18% 我会驳回并给出可调整项。`,
    chips: ['skill · 核价单', 'data · 成本卡'],
    card: { kind: 'quote', rows },
    orderId: o.id,
  };
};

export function agentReply(s: AppState, agentId: string, raw: string): Reply {
  const text = raw.trim();
  const lower = text.toLowerCase();
  const o = findOrder(s, text);

  if (agentId === 'cs') {
    if (o) return { text: orderLine(s, o), chips: ['data · 订单库'], orderId: o.id };
    const pick = selection(text);
    if (pick) {
      return {
        text: `倾向 ${pick.name}。${pick.why}\n报价与交期要财务核价，这里不报回复时限。`,
        chips: ['skill · 选型速查', 'data · catalog.json'],
        card: {
          kind: 'table',
          head: ['外形', '适配', '维护'],
          rows: [
            ['箱式 / 侧抽', '非道路、农机、矿卡', '侧抽，工时低'],
            ['U 型集成', '8–10L 中重卡', '折返绕车架'],
            ['筒式集成', '2–8L 轻卡', '整段拆装'],
          ],
        },
      };
    }
    if (has(lower, ['价格', '报价', '多少钱', '优惠', '货期', '交期'])) {
      return {
        text: '价格与货期由财务人工核价，我不编数字。\n把机型、排量、数量和交付地发我，我转财务。这里不报回复时限。',
        chips: ['skill · 会话摘要'],
        handoff: { from: 'cs', to: 'finance', topic: 'quote.request', summary: text.slice(0, 40) },
      };
    }
    if (has(lower, ['再生', '故障', '报修', '压差', '没劲', '结晶', '灯亮'])) {
      return {
        text: '这类是售后范围。先看压差读数和最近一次再生是否完成，再判断碳烟、灰分还是压差管。\n我转交付，由人安排，这里不报响应时限。',
        chips: ['skill · 对客 FAQ', 'data · 症状剧本'],
        handoff: { from: 'cs', to: 'delivery', topic: 'service.request', summary: text.slice(0, 40) },
      };
    }
    if (has(lower, ['下单', '购买', '订', '要货', '合同'])) {
      return {
        text: '可以。请在订单页新建草稿，填机型、排量、数量与交付地；我这边同步生成订单草稿交财务核价。\n定金比例核价通过后再确认。',
        chips: ['skill · 建单草稿'],
      };
    }
    return {
      text: '先说车型和排量：矿卡 / 挖机 / 收割机这类非道路优先箱式侧抽；8–10L 中重卡 U 型；轻卡直筒。\n有数量的话我直接准备订单草稿。',
      chips: ['skill · 选型速查'],
    };
  }

  if (agentId === 'finance') {
    if (has(lower, ['信用', '额度', '账期'])) {
      return {
        text: '首单客户额度 20 万，超出部分走信用复核。\n可用 30% 定金把额度占用降下来，或临时提额由负责人会签。',
        chips: ['skill · 信用复核', 'data · 信用额度表'],
      };
    }
    if (o) return financeQuote(s, o);
    if (has(lower, ['毛利', '成本', '核价', '价格', '报价'])) {
      return financeQuote(s);
    }
    if (has(lower, ['开票', '税', '发票'])) {
      return {
        text: '按节点开票：定金到账开预收款，发货前开剩余部分，税率按 13% 增值税。\n具体抬头与税号请财务共享表里确认，我不猜。',
        chips: ['skill · 开票计划'],
      };
    }
    return financeQuote(s);
  }

  if (agentId === 'procurement') {
    if (o) {
      const rows = [
        ['堇青石载体 10.5"', `${o.qty} 支`, '已下单', '11-29'],
        ['衬垫套件', `${o.qty} 套`, '已下单', '11-27'],
        ['尿素喷嘴', `${o.qty} 支`, '替代料', '11-29'],
      ];
      return {
        text: `${o.id} 三项关键件：载体、衬垫已锁定；喷嘴用替代料 DEMO-UREA-NOZ-B，贵 3%，到货提前 3 天。\n价差原因我会写在比价表里。`,
        chips: ['skill · BOM 展开', 'data · 物料库'],
        card: { kind: 'table', head: ['物料', '数量', '状态', '到货'], rows },
        orderId: o.id,
      };
    }
    if (has(lower, ['比价', '供应商', '三家', '价格'])) {
      return {
        text: '同规格至少两家比价；价差超过 8% 必须写明原因。\n载体、衬垫、尿素喷嘴三类关键件不许单一供应商，交期留 5 个工作日缓冲。',
        chips: ['skill · 供应商比价', 'data · 供应商库'],
      };
    }
    if (has(lower, ['缺料', '齐套', '到货', '交期'])) {
      return {
        text: '齐套按 BOM 三项核：载体、衬垫、喷嘴。\n缺任何一项就告诉制造，并给出已有的替代料。不报提前多少小时。',
        chips: ['skill · 齐套检查'],
      };
    }
    return {
      text: '把订单号给我，我按 BOM 展开三项关键件，给出比价、到货日与缺料风险。',
      chips: ['skill · BOM 展开'],
    };
  }

  if (agentId === 'manufacturing') {
    if (has(lower, ['台架', '背压', '转化率', '实验批'])) {
      return {
        text: '实验批 3 套，台架 12 项全过；背压 16.2 kPa（限值 18），转化率 94.8%（限值 92%）。\n可以申请转段放行，量产前留 2 套样件做 PEMS。',
        chips: ['skill · 台架验证', 'data · 台架数据'],
        card: {
          kind: 'table',
          head: ['项目', '结果', '限值'],
          rows: [
            ['背压', '16.2 kPa', '≤ 18'],
            ['转化率', '94.8%', '≥ 92'],
            ['台架项', '12 / 12', '全过'],
          ],
        },
      };
    }
    if (has(lower, ['节拍', '产能', '量产', '爬坡', '多久'])) {
      return {
        text: '单班 8 套，两班 14 套；瓶颈在衬垫装配工位。\n40 套按两班排约 3 个工作日下线，转段放行后才能开线。',
        chips: ['skill · 量产爬坡'],
      };
    }
    if (has(lower, ['良率', '不良', '8d', '返修'])) {
      return {
        text: '最近一批一次合格率 97.2%，主要不良是衬垫压痕，已按 8D 闭环。\n良率低于 95% 我会停线复检，不硬赶。',
        chips: ['skill · 8D 报告', 'data · 质量台账'],
      };
    }
    return {
      text: '我能查实验批、台架、节拍与良率。\n给订单号或直接问「节拍多少」都行。',
      chips: ['skill · 试制排程'],
    };
  }

  if (agentId === 'delivery') {
    if (o && o.shipments.length) {
      const sh = o.shipments[0];
      return {
        text: `${o.id} 已发运：${sh.carrier} ${sh.no}，当前「${sh.status}」，预计 ${sh.eta}。\n客户门户已同步在途节点。`,
        chips: ['skill · 发运跟踪'],
        card: { kind: 'order', orderId: o.id, rows: [{ k: '承运商', v: sh.carrier }, { k: '单号', v: sh.no }, { k: '状态', v: sh.status }, { k: '预计到达', v: sh.eta }] },
        orderId: o.id,
      };
    }
    if (o) return { text: `${o.id} 还未发运。状态「${statusMeta(o.status).name}」。\n发货前要有质检放行和装箱单，矿卡与农机默认安排现场安装指导。`, orderId: o.id };
    if (has(lower, ['安装', '到场', '现场'])) {
      return {
        text: '矿卡与农机订单默认安排现场安装指导，提前一天把安装 checklist 和视频发到客户门户。\n到场时间按客户产线停机窗口定。',
        chips: ['skill · 安装指导'],
      };
    }
    if (has(lower, ['售后', '报修', '工单', '维修'])) {
      return {
        text: '报修先初判，客户同意后才建工单。这里不报响应时限。\n工单里写清现象、压差读数与到场时间，不承诺「一定修好」。',
        chips: ['skill · 售后工单', 'data · 工单库'],
      };
    }
    return {
      text: '发运、在途、安装与售后都归我。\n给订单号，我回承运商、单号与预计到达。',
      chips: ['skill · 排运计划'],
    };
  }

  const customAgent = s.custom.find((c) => c.id === agentId);
  if (customAgent) {
    return {
      text: `我是${customAgent.name}，${customAgent.purpose}\n目前只提供对话、订单与交接三个接口；技能和数据可以在「流程与部门」里补充说明，再接插件。`,
    };
  }

  return {
    text: '这个部门还没有配置对话技能。可以在「流程与部门」里补上职责、规则和接口说明。',
  };
}

/** 客户门户里的回答：只说对客该说的话 */
export function portalReply(s: AppState, session: Session, channel: 'sales' | 'after', raw: string): Reply {
  const text = raw.trim();
  const lower = text.toLowerCase();
  const o = findOrder(s, text);

  if (o && o.customerId === session.id) {
    const st = statusMeta(o.status);
    const next = flow.next(s, o.stageId);
    return {
      text: `${o.id} 当前「${st.name}」：${st.desc}。${next ? `下一步是「${next.name}」。` : '流程已走完。'}\n详情可以在「订单进度」里看每一次交接与物流节点。`,
      orderId: o.id,
    };
  }
  if (o && o.customerId !== session.id) {
    return { text: '这个单号不在你的账号下。请在「订单进度」里查看自己的订单，或把公司名称发我核对。' };
  }

  if (channel === 'after') {
    if (has(lower, ['再生', '灯', '压差', '没劲', '闷', '结晶', '尿素', '堵', '冒烟', '故障'])) {
      return {
        text: '先做三步初判：\n1. 读压差与碳载，看最近一次再生是否完成；\n2. 检查压差管有没有接反、堵塞；\n3. 灰分不能靠再生烧掉，清灰后压差仍高就要评估滤芯。\n需要我建维修工单吗？回复「建单」即可。联系时间由交付同事定，这里不报时限。',
      };
    }
    if (has(lower, ['建单', '工单', '报修', '上门', '维修'])) {
      return {
        text: `已登记报修。交付同事会联系你确认到场时间，这里不报时限。单号稍后同步到订单进度。\n现场请准备：车型、排量、当前压差读数、最近一次再生时间。`,
      };
    }
    if (has(lower, ['质保', '保修', '保多久'])) {
      return { text: '质保按合同与批次条款执行，具体年限我这边不臆测。\n把订单号或铭牌照片发我，售后会核对批次与质保期。' };
    }
    return { text: '这里是售后入口：说现象就行，比如再生灯常亮、动力发闷、尿素结晶、压差偏高。\n我先按知识库初判，需要时再建维修工单。' };
  }

  const pick = selection(text);
  if (pick) {
    return {
      text: `按你说的工况，倾向 ${pick.name}。${pick.why}\n报价和交期由财务人工核价，这里不报回复时限。要下单的话回复「下单」，我给你一张表。`,
    };
  }
  if (has(lower, ['下单', '购买', '订货', '要货', '买'])) {
    return { text: '好的。填一张简单的需求表，我按填的内容建单；价格与交期待财务核价后确认。', };
  }
  if (has(lower, ['价格', '报价', '多少钱', '优惠', '货期', '交期'])) {
    return { text: '选型我可以先给倾向；价格与交期必须人工核价，我不编数字。\n把车型、排量、数量和交付地发我。财务核价，这里不报回复时限。' };
  }
  if (has(lower, ['产品', '有什么', '几种', '区别'])) {
    return { text: '三种外形装的是同一套净化功能：筒式（直筒）轴向最长、成本最低；U 型折返、绕开车架；箱式可侧抽清灰，适合矿卡、农机与高粉尘。\n说车型和排量，我给你一个倾向。' };
  }
  return { text: '你好，说车型和排量就行（例如「矿卡 10L，40 套」）。\n我可以给结构倾向、回答再生与压差问题，也能帮你建单和查进度。' };
}

/* ---------------- 演示接口 ---------------- */

export type ApiResult = { status: number; body: Record<string, unknown>; ms: number };

export const apiToken = (agentId: string) => {
  const base = agentById(agentId);
  if (base) return base.token;
  let h = 0;
  for (const ch of agentId) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `qp_${agentId}_${h.toString(16).slice(0, 6)}`;
};

const tokenFor = (agentId: string) => apiToken(agentId);

export function apiResponse(
  s: AppState,
  agentId: string,
  action: 'chat' | 'orders' | 'handoff',
  body: Record<string, unknown>,
  authHeader?: string
): ApiResult {
  const started = performance.now();
  const agent = s.custom.find((c) => c.id === agentId);
  const meta = agentById(agentId);
  if (!meta && !agent) {
    return { status: 404, body: { error: 'agent_not_found', message: `没有 ${agentId} 这个部门 Agent` }, ms: 0 };
  }
  const expect = `Bearer ${tokenFor(agentId)}`;
  if (authHeader !== undefined && authHeader !== expect) {
    return {
      status: 401,
      body: { error: 'unauthorized', message: 'Authorization 需要是部门自己的 Bearer token', expect },
      ms: 0,
    };
  }

  const done = (status: number, payload: Record<string, unknown>): ApiResult => ({
    status,
    body: payload,
    ms: Math.round((performance.now() - started + 18) * 10) / 10,
  });

  if (action === 'chat') {
    const message = String(body.message ?? '').trim();
    if (!message) {
      return done(422, { error: 'invalid_request', message: 'message 不能为空', field: 'message' });
    }
    const reply = agentId === 'cs' ? agentReply(s, 'cs', message) : agentReply(s, agentId, message);
    return done(200, {
      object: 'agent.reply',
      agent: agentId,
      model: meta?.model?.split(' · ')[0] ?? 'local-rule-based',
      request_id: uid('req_'),
      at: new Date().toISOString(),
      reply: {
        text: reply.text,
        chips: reply.chips ?? [],
        handoff: reply.handoff ?? null,
        order_id: reply.orderId ?? null,
      },
      usage: { input_tokens: message.length, output_tokens: reply.text.length },
    });
  }

  if (action === 'orders') {
    const mine = s.orders.filter((o) => o.owner === agentId);
    return done(200, {
      object: 'list',
      agent: agentId,
      count: mine.length,
      data: mine.map((o) => ({
        order_id: o.id,
        customer: o.customer,
        product: o.product,
        status: o.status,
        amount: o.amount,
        stage: flow.stage(s, o.stageId)?.name ?? null,
        due_at: new Date(o.dueAt).toISOString(),
      })),
    });
  }

  const to = String(body.to ?? '');
  const topic = String(body.topic ?? '');
  const orderId = String(body.order_id ?? '');
  if (!to || !topic) {
    return done(422, { error: 'invalid_request', message: 'to 与 topic 必填' });
  }
  const target = people.agent(s, to);
  const ev = {
    id: uid('a'),
    at: Date.now(),
    from: agentId,
    to,
    topic,
    orderId,
    summary: String(body.summary ?? `${agentId} → ${target.name}：${topic}`),
    status: 'delivered' as const,
  };
  s.events.unshift(ev);
  return done(202, {
    object: 'handoff',
    task_id: ev.id,
    status: 'accepted',
    from: agentId,
    to,
    target_name: target.name,
    topic,
    order_id: orderId || null,
    at: new Date(ev.at).toISOString(),
    next: `GET /api/v1/agents/${to}/orders`,
  });
}

export const AGENT_ENDPOINTS = AGENTS.map((a) => ({
  id: a.id,
  name: a.name,
  base: `/api/v1/agents/${a.id}`,
  token: a.token,
  actions: a.actions,
}));

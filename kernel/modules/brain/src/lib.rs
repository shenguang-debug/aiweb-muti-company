//! 部门应答内核（module: brain）
//!
//! 网页版这套规则写在 `src/lib/brain.ts`：先扫关键词，再按部门给结论、卡片与交接。
//! 内核用同一套规则，但关键词扫描交给 C 加速层：一条消息只扫一遍，
//! 得到 128 位命中位图，之后所有 `has(...)` 判断都是位运算。
//!
//! 原则沿用原版：不编价格、不编交期，缺依据就转下一个部门。

use ma_accel::utf8_chars;
use ma_accel::{find_order_id, Mask, Matcher};
use ma_model::{
    agent_by_id, money, person, status_meta, AppState, Channel, Handoff, MessageCard, Order,
    OrderStatus, Session,
};
use std::collections::HashMap;
use std::sync::OnceLock;

/* ---------------------------------------------------------- 关键词分组 */

pub const G_SELECT_OFFROAD: &str = "select.offroad";
pub const G_SELECT_LIGHT: &str = "select.light";
pub const G_SELECT_10L: &str = "select.10l";
pub const G_SELECT_8L: &str = "select.8l";
pub const G_CS_PRICE: &str = "cs.price";
pub const G_CS_SERVICE: &str = "cs.service";
pub const G_CS_ORDER: &str = "cs.order";
pub const G_FIN_CREDIT: &str = "fin.credit";
pub const G_FIN_MARGIN: &str = "fin.margin";
pub const G_FIN_INVOICE: &str = "fin.invoice";
pub const G_PROC_BUY: &str = "proc.buy";
pub const G_PROC_SHORTAGE: &str = "proc.shortage";
pub const G_MFG_BENCH: &str = "mfg.bench";
pub const G_MFG_TAKT: &str = "mfg.takt";
pub const G_MFG_YIELD: &str = "mfg.yield";
pub const G_DEL_INSTALL: &str = "del.install";
pub const G_DEL_SERVICE: &str = "del.service";
pub const G_PORTAL_SYMPTOM: &str = "portal.symptom";
pub const G_PORTAL_TICKET: &str = "portal.ticket";
pub const G_PORTAL_WARRANTY: &str = "portal.warranty";
pub const G_PORTAL_ORDER: &str = "portal.order";
pub const G_PORTAL_PRODUCT: &str = "portal.product";

const GROUP_DEFS: &[(&str, &[&str])] = &[
    (
        G_SELECT_OFFROAD,
        &[
            "矿卡",
            "挖机",
            "挖掘机",
            "装载机",
            "收割机",
            "农机",
            "农业",
            "拖拉机",
            "发电",
            "非道路",
            "高粉尘",
        ],
    ),
    (
        G_SELECT_LIGHT,
        &["轻卡", "配送", "4.5", "4．5", "2升", "3升", "5升", "城市"],
    ),
    (
        G_SELECT_10L,
        &["10l", "10升", "10 升", "10排", "重卡", "矿运"],
    ),
    (
        G_SELECT_8L,
        &["8l", "8升", "8 升", "中卡", "空间", "底盘紧", "装不下"],
    ),
    (
        G_CS_PRICE,
        &["价格", "报价", "多少钱", "优惠", "货期", "交期"],
    ),
    (
        G_CS_SERVICE,
        &["再生", "故障", "报修", "压差", "没劲", "结晶", "灯亮"],
    ),
    (G_CS_ORDER, &["下单", "购买", "订", "要货", "合同"]),
    (G_FIN_CREDIT, &["信用", "额度", "账期"]),
    (G_FIN_MARGIN, &["毛利", "成本", "核价", "价格", "报价"]),
    (G_FIN_INVOICE, &["开票", "税", "发票"]),
    (G_PROC_BUY, &["比价", "供应商", "三家", "价格"]),
    (G_PROC_SHORTAGE, &["缺料", "齐套", "到货", "交期"]),
    (G_MFG_BENCH, &["台架", "背压", "转化率", "实验批"]),
    (G_MFG_TAKT, &["节拍", "产能", "量产", "爬坡", "多久"]),
    (G_MFG_YIELD, &["良率", "不良", "8d", "返修"]),
    (G_DEL_INSTALL, &["安装", "到场", "现场"]),
    (G_DEL_SERVICE, &["售后", "报修", "工单", "维修"]),
    (
        G_PORTAL_SYMPTOM,
        &[
            "再生", "灯", "压差", "没劲", "闷", "结晶", "尿素", "堵", "冒烟", "故障",
        ],
    ),
    (G_PORTAL_TICKET, &["建单", "工单", "报修", "上门", "维修"]),
    (G_PORTAL_WARRANTY, &["质保", "保修", "保多久"]),
    (G_PORTAL_ORDER, &["下单", "购买", "订货", "要货", "买"]),
    (G_PORTAL_PRODUCT, &["产品", "有什么", "几种", "区别"]),
];

pub struct Rulebook {
    matcher: Matcher,
    groups: HashMap<&'static str, Mask>,
}

fn rules() -> &'static Rulebook {
    static BOOK: OnceLock<Rulebook> = OnceLock::new();
    BOOK.get_or_init(|| {
        let mut patterns: Vec<&'static str> = Vec::new();
        let mut indices: HashMap<&'static str, usize> = HashMap::new();
        let mut groups: HashMap<&'static str, Mask> = HashMap::new();
        for (name, words) in GROUP_DEFS {
            let mut mask = Mask::EMPTY;
            for word in *words {
                let idx = *indices.entry(word).or_insert_with(|| {
                    patterns.push(word);
                    patterns.len() - 1
                });
                mask = mask.union(Mask::bit(idx));
            }
            groups.insert(name, mask);
        }
        Rulebook {
            matcher: Matcher::new(&patterns),
            groups,
        }
    })
}

/// 一条消息的关键词命中结果。`has()` 是纯位运算。
pub struct Scan<'a> {
    book: &'a Rulebook,
    mask: Mask,
}

impl Scan<'_> {
    pub fn has(&self, group: &str) -> bool {
        self.book
            .groups
            .get(group)
            .map(|m| self.mask.intersects(*m))
            .unwrap_or(false)
    }

    pub fn mask(&self) -> Mask {
        self.mask
    }
}

pub fn scan(text: &str) -> Scan<'static> {
    let book = rules();
    Scan {
        book,
        mask: book.matcher.scan(text),
    }
}

pub fn pattern_count() -> usize {
    rules().matcher.len()
}

/// 去重后的全部关键词（首次出现顺序），供基准与文档使用。
pub fn patterns() -> Vec<&'static str> {
    let mut seen = std::collections::HashSet::new();
    let mut out = Vec::new();
    for (_, words) in GROUP_DEFS {
        for w in *words {
            if seen.insert(*w) {
                out.push(*w);
            }
        }
    }
    out
}

pub fn backend() -> &'static str {
    ma_accel::version()
}

/* ---------------------------------------------------------------- 回复 */

#[derive(Clone, Debug, Default)]
pub struct Reply {
    pub text: String,
    pub chips: Vec<String>,
    pub card: Option<MessageCard>,
    pub handoff: Option<Handoff>,
    pub order_id: Option<String>,
}

impl Reply {
    fn new(text: impl Into<String>) -> Reply {
        Reply {
            text: text.into(),
            ..Default::default()
        }
    }

    fn chips(mut self, chips: &[&str]) -> Reply {
        self.chips = chips.iter().map(|c| c.to_string()).collect();
        self
    }

    fn card(mut self, card: MessageCard) -> Reply {
        self.card = Some(card);
        self
    }

    fn order(mut self, order_id: &str) -> Reply {
        self.order_id = Some(order_id.to_string());
        self
    }

    fn handoff(mut self, from: &str, to: &str, topic: &str, summary: &str) -> Reply {
        self.handoff = Some(Handoff {
            from: from.into(),
            to: to.into(),
            topic: topic.into(),
            order_id: None,
            summary: Some(summary.into()),
        });
        self
    }
}

const CS_CHIPS_SELECT: &[&str] = &["skill · 选型速查", "data · catalog.json"];
const CS_CHIPS_SERVICE: &[&str] = &["skill · 对客 FAQ", "data · 症状剧本"];
const FIN_CHIPS_QUOTE: &[&str] = &["skill · 核价单", "data · 成本卡"];
const PROC_CHIPS_BOM: &[&str] = &["skill · BOM 展开", "data · 物料库"];
const MFG_CHIPS_BENCH: &[&str] = &["skill · 台架验证", "data · 台架数据"];

fn short(text: &str, limit: usize) -> String {
    text.chars().take(limit).collect()
}

pub fn find_order<'a>(s: &'a AppState, text: &str) -> Option<&'a Order> {
    let id = find_order_id(text)?;
    s.orders.iter().find(|o| o.id.eq_ignore_ascii_case(&id))
}

pub fn order_line(s: &AppState, o: &Order) -> String {
    let next = ma_flow::next_stage(&s.flow, &o.stage_id);
    let st = status_meta(o.status);
    format!(
        "{} · {} · {} {} 套\n当前状态：{}{}。",
        o.id,
        o.customer,
        o.product_name,
        o.qty,
        st.name,
        match next {
            Some(n) => format!("；下一环节「{}」", n.name),
            None => "；流程已走完".to_string(),
        }
    )
}

/* ---------------------------------------------------------------- 选型 */

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Selection {
    pub sku: &'static str,
    pub name: &'static str,
    pub why: &'static str,
}

fn selection_in(scan: &Scan) -> Option<Selection> {
    if scan.has(G_SELECT_OFFROAD) {
        return Some(Selection {
            sku: "EGP-BOX",
            name: "箱式 / 侧抽",
            why: "非道路、农机与高粉尘工况优先箱式侧抽，DPF 能从侧面抽出清灰，维保工时低。",
        });
    }
    if scan.has(G_SELECT_LIGHT) {
        return Some(Selection {
            sku: "EGP-INLINE",
            name: "筒式集成（直筒）",
            why: "2–8L 轻卡、底盘规整时直筒最好装，轴向虽长但径向占位小、成本最低。",
        });
    }
    if scan.has(G_SELECT_10L) {
        return Some(Selection {
            sku: "EGP-U",
            name: "U 型集成",
            why: "8–10L 中重卡底盘紧凑，U 型折返能绕开车架，轴向更短。",
        });
    }
    if scan.has(G_SELECT_8L) {
        return Some(Selection {
            sku: "EGP-U",
            name: "U 型集成",
            why: "8L 档、底部空间紧张先考虑 U 型；直筒轴向最长，不建议硬塞。",
        });
    }
    None
}

pub fn selection(text: &str) -> Option<Selection> {
    selection_in(&scan(text))
}

/* ------------------------------------------------------------ 财务核价 */

fn margin_of(o: &Order) -> Option<String> {
    for e in o.events.iter().rev() {
        let note = e.note.as_deref().unwrap_or("");
        if let Some(pos) = note.find("毛利") {
            let rest = note[pos + "毛利".len()..].trim_start();
            let num: String = rest
                .chars()
                .take_while(|c| c.is_ascii_digit() || *c == '.')
                .collect();
            if !num.is_empty() && rest.contains('%') {
                return Some(num);
            }
        }
    }
    None
}

fn finance_quote(o: Option<&Order>) -> Reply {
    let Some(o) = o else {
        return Reply::new(
            "核价要三样：成本卡（载体、衬垫、封装工时）、运费、数量。\n把机型、排量与数量给我，我出单价、毛利和税率三行，不给区间。",
        )
        .chips(FIN_CHIPS_QUOTE);
    };
    let margin = margin_of(o);
    let rows = vec![
        ma_model::LabeledRow {
            label: "订单金额".into(),
            value: money(o.amount),
        },
        ma_model::LabeledRow {
            label: "单价（含税）".into(),
            value: money(o.unit_price),
        },
        ma_model::LabeledRow {
            label: "数量".into(),
            value: format!("{} 套", o.qty),
        },
        ma_model::LabeledRow {
            label: "毛利".into(),
            value: margin
                .as_ref()
                .map(|m| format!("{m}%"))
                .unwrap_or_else(|| "待成本卡复核".into()),
        },
    ];
    Reply::new(format!(
        "{} 的核价口径如下。毛利低于 18% 我会驳回并给出可调整项。",
        o.id
    ))
    .chips(FIN_CHIPS_QUOTE)
    .card(MessageCard::Quote { rows })
    .order(&o.id)
}

/* ------------------------------------------------------------ 部门应答 */

pub fn agent_reply(s: &AppState, agent_id: &str, raw: &str) -> Reply {
    let text = raw.trim();
    let hit = scan(text);
    let order = find_order(s, text);

    match agent_id {
        "cs" => {
            if let Some(o) = order {
                return Reply::new(order_line(s, o))
                    .chips(&["data · 订单库"])
                    .order(&o.id);
            }
            if let Some(pick) = selection_in(&hit) {
                return Reply::new(format!(
                    "倾向 {}。{}\n报价与交期要财务核价，通常 2 小时内回。",
                    pick.name, pick.why
                ))
                .chips(CS_CHIPS_SELECT)
                .card(MessageCard::table(
                    &["外形", "适配", "维护"],
                    vec![
                        vec![
                            "箱式 / 侧抽".into(),
                            "非道路、农机、矿卡".into(),
                            "侧抽，工时低".into(),
                        ],
                        vec![
                            "U 型集成".into(),
                            "8–10L 中重卡".into(),
                            "折返绕车架".into(),
                        ],
                        vec!["筒式集成".into(), "2–8L 轻卡".into(), "整段拆装".into()],
                    ],
                ));
            }
            if hit.has(G_CS_PRICE) {
                return Reply::new(
                    "价格与货期由财务人工核价，我不编数字。\n把机型、排量、数量和交付地发我，我转财务并请他们 2 小时内回。",
                )
                .chips(&["skill · 会话摘要"])
                .handoff("cs", "finance", "quote.request", &short(text, 40));
            }
            if hit.has(G_CS_SERVICE) {
                return Reply::new(
                    "这类是售后范围。先看压差读数和最近一次再生是否完成，再判断碳烟、灰分还是压差管。\n我转交付，24 小时内首次响应。",
                )
                .chips(CS_CHIPS_SERVICE)
                .handoff("cs", "delivery", "service.request", &short(text, 40));
            }
            if hit.has(G_CS_ORDER) {
                return Reply::new(
                    "可以。请在订单页新建草稿，填机型、排量、数量与交付地；我这边同步生成订单草稿交财务核价。\n定金比例核价通过后再确认。",
                )
                .chips(&["skill · 建单草稿"]);
            }
            Reply::new(
                "先说车型和排量：矿卡 / 挖机 / 收割机这类非道路优先箱式侧抽；8–10L 中重卡 U 型；轻卡直筒。\n有数量的话我直接准备订单草稿。",
            )
            .chips(&["skill · 选型速查"])
        }

        "finance" => {
            if hit.has(G_FIN_CREDIT) {
                return Reply::new(
                    "首单客户额度 20 万，超出部分走信用复核。\n可用 30% 定金把额度占用降下来，或临时提额由负责人会签。",
                )
                .chips(&["skill · 信用复核", "data · 信用额度表"]);
            }
            if order.is_some() {
                return finance_quote(order);
            }
            if hit.has(G_FIN_MARGIN) {
                return finance_quote(None);
            }
            if hit.has(G_FIN_INVOICE) {
                return Reply::new(
                    "按节点开票：定金到账开预收款，发货前开剩余部分，税率按 13% 增值税。\n具体抬头与税号请财务共享表里确认，我不猜。",
                )
                .chips(&["skill · 开票计划"]);
            }
            finance_quote(None)
        }

        "procurement" => {
            if let Some(o) = order {
                let qty = o.qty;
                let rows = vec![
                    vec![
                        "堇青石载体 10.5\"".to_string(),
                        format!("{qty} 支"),
                        "已下单".into(),
                        "11-29".into(),
                    ],
                    vec![
                        "衬垫套件".to_string(),
                        format!("{qty} 套"),
                        "已下单".into(),
                        "11-27".into(),
                    ],
                    vec![
                        "尿素喷嘴".to_string(),
                        format!("{qty} 支"),
                        "替代料".into(),
                        "11-29".into(),
                    ],
                ];
                return Reply::new(format!(
                    "{} 三项关键件：载体、衬垫已锁定；喷嘴用替代料 DEMO-UREA-NOZ-B，贵 3%，到货提前 3 天。\n价差原因我会写在比价表里。",
                    o.id
                ))
                .chips(PROC_CHIPS_BOM)
                .card(MessageCard::table(&["物料", "数量", "状态", "到货"], rows))
                .order(&o.id);
            }
            if hit.has(G_PROC_BUY) {
                return Reply::new(
                    "同规格至少两家比价；价差超过 8% 必须写明原因。\n载体、衬垫、尿素喷嘴三类关键件不许单一供应商，交期留 5 个工作日缓冲。",
                )
                .chips(&["skill · 供应商比价", "data · 供应商库"]);
            }
            if hit.has(G_PROC_SHORTAGE) {
                return Reply::new(
                    "齐套按 BOM 三项核：载体、衬垫、喷嘴。\n缺任何一项，我提前 72 小时报制造，并给替代料方案。",
                )
                .chips(&["skill · 齐套检查"]);
            }
            Reply::new("把订单号给我，我按 BOM 展开三项关键件，给出比价、到货日与缺料风险。")
                .chips(&["skill · BOM 展开"])
        }

        "manufacturing" => {
            if hit.has(G_MFG_BENCH) {
                return Reply::new(
                    "实验批 3 套，台架 12 项全过；背压 16.2 kPa（限值 18），转化率 94.8%（限值 92%）。\n可以申请转段放行，量产前留 2 套样件做 PEMS。",
                )
                .chips(MFG_CHIPS_BENCH)
                .card(MessageCard::table(
                    &["项目", "结果", "限值"],
                    vec![
                        vec!["背压".into(), "16.2 kPa".into(), "≤ 18".into()],
                        vec!["转化率".into(), "94.8%".into(), "≥ 92".into()],
                        vec!["台架项".into(), "12 / 12".into(), "全过".into()],
                    ],
                ));
            }
            if hit.has(G_MFG_TAKT) {
                return Reply::new(
                    "单班 8 套，两班 14 套；瓶颈在衬垫装配工位。\n40 套按两班排约 3 个工作日下线，转段放行后才能开线。",
                )
                .chips(&["skill · 量产爬坡"]);
            }
            if hit.has(G_MFG_YIELD) {
                return Reply::new(
                    "最近一批一次合格率 97.2%，主要不良是衬垫压痕，已按 8D 闭环。\n良率低于 95% 我会停线复检，不硬赶。",
                )
                .chips(&["skill · 8D 报告", "data · 质量台账"]);
            }
            Reply::new("我能查实验批、台架、节拍与良率。\n给订单号或直接问「节拍多少」都行。")
                .chips(&["skill · 试制排程"])
        }

        "delivery" => {
            if let Some(o) = order {
                if let Some(sh) = o.shipments.first() {
                    return Reply::new(format!(
                        "{} 已发运：{} {}，当前「{}」，预计 {}。\n客户门户已同步在途节点。",
                        o.id, sh.carrier, sh.no, sh.status, sh.eta
                    ))
                    .chips(&["skill · 发运跟踪"])
                    .card(MessageCard::Order {
                        order_id: o.id.clone(),
                        rows: vec![
                            ma_model::KvRow {
                                k: "承运商".into(),
                                v: sh.carrier.clone(),
                            },
                            ma_model::KvRow {
                                k: "单号".into(),
                                v: sh.no.clone(),
                            },
                            ma_model::KvRow {
                                k: "状态".into(),
                                v: sh.status.clone(),
                            },
                            ma_model::KvRow {
                                k: "预计到达".into(),
                                v: sh.eta.clone(),
                            },
                        ],
                    })
                    .order(&o.id);
                }
                return Reply::new(format!(
                    "{} 还未发运。状态「{}」。\n发货前要有质检放行和装箱单，矿卡与农机默认安排现场安装指导。",
                    o.id,
                    status_meta(o.status).name
                ))
                .order(&o.id);
            }
            if hit.has(G_DEL_INSTALL) {
                return Reply::new(
                    "矿卡与农机订单默认安排现场安装指导，提前一天把安装 checklist 和视频发到客户门户。\n到场时间按客户产线停机窗口定。",
                )
                .chips(&["skill · 安装指导"]);
            }
            if hit.has(G_DEL_SERVICE) {
                return Reply::new(
                    "报修先初判，客户同意后才建工单；24 小时内首次响应。\n工单里写清现象、压差读数与到场时间，不承诺「一定修好」。",
                )
                .chips(&["skill · 售后工单", "data · 工单库"]);
            }
            Reply::new("发运、在途、安装与售后都归我。\n给订单号，我回承运商、单号与预计到达。")
                .chips(&["skill · 排运计划"])
        }

        _ => {
            if let Some(custom) = s.custom.iter().find(|c| c.id == agent_id) {
                return Reply::new(format!(
                    "我是{}，{}\n目前只提供对话、订单与交接三个接口；技能和数据可以在「流程与部门」里补充说明，再接插件。",
                    custom.name, custom.purpose
                ));
            }
            Reply::new(
                "这个部门还没有配置对话技能。可以在「流程与部门」里补上职责、规则和接口说明。",
            )
        }
    }
}

/* ------------------------------------------------------------ 门户应答 */

pub fn portal_reply(s: &AppState, session: &Session, channel: Channel, raw: &str) -> Reply {
    let text = raw.trim();
    let hit = scan(text);
    let order = find_order(s, text);

    if let Some(o) = order {
        if o.customer_id == session.id {
            let st = status_meta(o.status);
            let next = ma_flow::next_stage(&s.flow, &o.stage_id);
            return Reply::new(format!(
                "{} 当前「{}」：{}。{}\n详情可以在「订单进度」里看每一次交接与物流节点。",
                o.id,
                st.name,
                st.desc,
                match next {
                    Some(n) => format!("下一步是「{}」。", n.name),
                    None => "流程已走完。".to_string(),
                }
            ))
            .order(&o.id);
        }
        return Reply::new(
            "这个单号不在你的账号下。请在「订单进度」里查看自己的订单，或把公司名称发我核对。",
        );
    }

    if channel == Channel::After {
        if hit.has(G_PORTAL_SYMPTOM) {
            return Reply::new(
                "先做三步初判：\n1. 读压差与碳载，看最近一次再生是否完成；\n2. 检查压差管有没有接反、堵塞；\n3. 灰分不能靠再生烧掉，清灰后压差仍高就要评估滤芯。\n需要我建维修工单吗？回复「建单」即可，24 小时内联系你。",
            );
        }
        if hit.has(G_PORTAL_TICKET) {
            return Reply::new(
                "已登记报修。工单会在 24 小时内由交付同事联系你确认到场时间，单号稍后同步到订单进度。\n现场请准备：车型、排量、当前压差读数、最近一次再生时间。",
            );
        }
        if hit.has(G_PORTAL_WARRANTY) {
            return Reply::new(
                "质保按合同与批次条款执行，具体年限我这边不臆测。\n把订单号或铭牌照片发我，售后会核对批次与质保期。",
            );
        }
        return Reply::new(
            "这里是售后入口：说现象就行，比如再生灯常亮、动力发闷、尿素结晶、压差偏高。\n我先按知识库初判，需要时再建维修工单。",
        );
    }

    if let Some(pick) = selection_in(&hit) {
        return Reply::new(format!(
            "按你说的工况，倾向 {}。{}\n报价和交期由财务人工核价，通常 2 小时内回；要下单的话回复「下单」，我给你一张表。",
            pick.name, pick.why
        ));
    }
    if hit.has(G_PORTAL_ORDER) {
        return Reply::new(
            "好的。填一张简单的需求表，我按填的内容建单；价格与交期待财务核价后确认。",
        );
    }
    if hit.has(G_CS_PRICE) {
        return Reply::new(
            "选型我可以先给倾向；价格与交期必须人工核价，我不编数字。\n把车型、排量、数量和交付地发我，财务通常 2 小时内回。",
        );
    }
    if hit.has(G_PORTAL_PRODUCT) {
        return Reply::new(
            "三种外形装的是同一套净化功能：筒式（直筒）轴向最长、成本最低；U 型折返、绕开车架；箱式可侧抽清灰，适合矿卡、农机与高粉尘。\n说车型和排量，我给你一个倾向。",
        );
    }
    Reply::new(
        "你好，说车型和排量就行（例如「矿卡 10L，40 套」）。\n我可以给结构倾向、回答再生与压差问题，也能帮你建单和查进度。",
    )
}

/* ------------------------------------------------------------ 接口令牌 */

pub fn api_token(agent_id: &str) -> String {
    if let Some(a) = agent_by_id(agent_id) {
        return a.token.clone();
    }
    let mut h: u32 = 0;
    for ch in agent_id.chars() {
        h = h.wrapping_mul(31).wrapping_add(ch as u32);
    }
    format!(
        "qp_{}_{}",
        agent_id,
        format!("{h:x}").chars().take(6).collect::<String>()
    )
}

/// 供接口层做文本上限校验：返回 (字符数, 字节数)。
pub fn text_metrics(text: &str) -> (usize, usize) {
    (utf8_chars(text), text.len())
}

pub fn person_name(s: &AppState, id: &str) -> String {
    person(s, id).name
}

/// 订单状态的可读名（便利封装）。
pub fn order_status_name(status: OrderStatus) -> &'static str {
    status_meta(status).name
}

#[cfg(test)]
mod tests {
    use super::*;
    use ma_state::seed::fresh;

    fn reply_for(agent: &str, text: &str) -> Reply {
        let s = fresh();
        agent_reply(&s, agent, text)
    }

    #[test]
    fn selection_follows_the_web_rules() {
        assert_eq!(
            selection("矿卡 10L，高粉尘，40 套怎么选？").map(|s| s.sku),
            Some("EGP-BOX")
        );
        assert_eq!(
            selection("收割机 6L 非道路").map(|s| s.sku),
            Some("EGP-BOX")
        );
        assert_eq!(
            selection("轻卡 4.5L 城市配送").map(|s| s.sku),
            Some("EGP-INLINE")
        );
        assert_eq!(
            selection("8L 中卡底盘紧，装不下").map(|s| s.sku),
            Some("EGP-U")
        );
        assert_eq!(selection("10L 重卡").map(|s| s.sku), Some("EGP-U"));
        assert_eq!(selection("8L 中卡，空间够").map(|s| s.sku), Some("EGP-U"));
        assert_eq!(selection("你好").map(|s| s.sku), None);
    }

    #[test]
    fn cs_answers_order_and_handoffs() {
        let quote = reply_for("cs", "P20261126003 什么情况？");
        assert!(quote.text.contains("P20261126003"));
        assert_eq!(quote.order_id.as_deref(), Some("P20261126003"));

        let price = reply_for("cs", "这个多少钱，交期多久？");
        assert!(price.text.contains("财务"));
        let h = price.handoff.expect("价格问题必须转财务");
        assert_eq!(
            (h.from.as_str(), h.to.as_str(), h.topic.as_str()),
            ("cs", "finance", "quote.request")
        );

        let service = reply_for("cs", "再生灯常亮，压差偏高");
        assert_eq!(service.handoff.map(|h| h.to), Some("delivery".into()));
    }

    #[test]
    fn finance_quotes_real_numbers_from_the_order() {
        let s = fresh();
        let r = agent_reply(&s, "finance", "P20261126003 的毛利怎么样？");
        assert!(r.text.contains("P20261126003"));
        assert!(r.text.contains("毛利低于 18%"));
        match r.card {
            Some(MessageCard::Quote { rows }) => {
                assert_eq!(rows[0].value, "¥268,800");
                assert_eq!(rows[1].value, "¥22,400");
                assert_eq!(rows[2].value, "12 套");
                assert_eq!(rows[3].value, "21.4%");
            }
            other => panic!("应返回核价卡：{other:?}"),
        }
        let credit = agent_reply(&s, "finance", "这个客户额度够吗？");
        assert!(credit.text.contains("20 万"));
    }

    #[test]
    fn procurement_manufacturing_delivery() {
        let s = fresh();
        let bom = agent_reply(&s, "procurement", "P20261125002 还缺什么料？");
        assert_eq!(bom.order_id.as_deref(), Some("P20261125002"));
        match bom.card {
            Some(MessageCard::Table { head, rows }) => {
                assert_eq!(head, vec!["物料", "数量", "状态", "到货"]);
                assert_eq!(rows[0][1], "20 支");
            }
            other => panic!("应返回 BOM 表：{other:?}"),
        }
        let bench = agent_reply(&s, "manufacturing", "台架和背压怎么样？");
        assert!(bench.text.contains("16.2 kPa"));
        let ship = agent_reply(&s, "delivery", "P20261120004 发到哪了？");
        assert!(ship.text.contains("DB88213047"));
        let install = agent_reply(&s, "delivery", "客户要求现场安装");
        assert!(install.text.contains("安装 checklist"));
    }

    #[test]
    fn portal_separates_sales_and_after_sales() {
        let s = fresh();
        let session = Session {
            role: ma_model::SessionRole::Customer,
            id: "cust03".into(),
            name: "李社长".into(),
            company: Some("鲁南农机合作社".into()),
            title: None,
            contact: None,
            phone: None,
            at: 0,
        };
        let own = portal_reply(&s, &session, Channel::Sales, "P20261112006 到哪一步了？");
        assert!(own.text.contains("P20261112006"));
        let other = portal_reply(&s, &session, Channel::Sales, "P20261124001 呢？");
        assert!(other.text.contains("不在你的账号下"));
        let symptom = portal_reply(&s, &session, Channel::After, "再生灯一直亮，动力发闷");
        assert!(symptom.text.contains("压差"));
        let order = portal_reply(&s, &session, Channel::Sales, "我要下单");
        assert!(order.text.contains("需求表"));
        let product = portal_reply(&s, &session, Channel::Sales, "你们有几种产品？");
        assert!(product.text.contains("筒式"));
    }

    #[test]
    fn tokens_match_the_web_or_hash() {
        assert_eq!(api_token("cs"), "qp_cs_7f3c2a");
        assert_eq!(api_token("finance"), "qp_fin_4b8d10");
        let custom = api_token("custom_sales");
        assert!(custom.starts_with("qp_custom_sales_"));
        assert_eq!(custom.rsplit('_').next().unwrap().len(), 6);
    }

    #[test]
    fn rulebook_fits_the_128_bit_mask() {
        assert!(pattern_count() > 60, "关键词太少，检查分组是否漏了");
        assert!(pattern_count() <= ma_accel::Mask::CAPACITY);
        let hit = scan("矿卡 10L 高粉尘 台架 背压 缺料 比价 售后 安装 质保");
        assert!(hit.has(G_SELECT_OFFROAD));
        assert!(hit.has(G_MFG_BENCH));
        assert!(hit.has(G_PROC_BUY));
        assert!(hit.has(G_DEL_SERVICE));
        assert!(hit.has(G_PORTAL_WARRANTY));
        assert!(!hit.has(G_FIN_INVOICE));
        assert_eq!(text_metrics("清排"), (2, 6));
    }

    #[test]
    fn unknown_agent_gets_guidance() {
        let r = reply_for("nobody", "你好");
        assert!(r.text.contains("还没有配置对话技能"));
    }
}

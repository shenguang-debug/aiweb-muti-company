//! 订单推进 / 审批 / 建单 / 门户会话（对应网页 `src/lib/store.ts` 的 ordersApi、portal）。

use ma_flow as flow;
use ma_model::*;

#[derive(Debug, Clone)]
pub struct AdvanceOutcome {
    pub ok: bool,
    pub message: String,
    pub approval: Option<Approval>,
}

impl AdvanceOutcome {
    fn fail(msg: impl Into<String>) -> Self {
        AdvanceOutcome {
            ok: false,
            message: msg.into(),
            approval: None,
        }
    }
    fn done(msg: impl Into<String>, approval: Option<Approval>) -> Self {
        AdvanceOutcome {
            ok: true,
            message: msg.into(),
            approval,
        }
    }
}

fn push_message(s: &mut AppState, agent_id: &str, msg: Message) {
    s.messages
        .entry(agent_id.to_string())
        .or_default()
        .push(msg);
}

fn add_event(s: &mut AppState, ev: A2AEvent) {
    s.events.insert(0, ev);
}

fn system_message(agent_id: &str, text: String, order_id: &str) -> Message {
    Message {
        id: uid("m"),
        agent_id: agent_id.to_string(),
        role: MessageRole::System,
        at: now_ms(),
        text,
        chips: None,
        handoff: None,
        approval_id: None,
        order_id: Some(order_id.to_string()),
        card: None,
    }
}

/// 直接把订单放到某个环节（不审批）；环节不存在或订单不存在时返回 None。
pub fn advance_to(
    s: &mut AppState,
    order_id: &str,
    stage_id: &str,
    by: &str,
    note: Option<&str>,
) -> Option<String> {
    let target = s.stage(stage_id)?.clone();
    let before = s.order(order_id)?.owner.clone();
    let order_key = s.order(order_id)?.id.clone();
    let progress = flow::progress(&s.flow, &target.id);
    let note_text = note.unwrap_or(target.desc.as_str()).to_string();

    {
        let order = s.order_mut(&order_key)?;
        order.stage_id = target.id.clone();
        order.status = target.status;
        order.owner = target.owner.clone();
        order.progress = progress;
        order.events.push(OrderEvent {
            at: now_ms(),
            title: format!("进入「{}」", target.name),
            by: by.to_string(),
            note: Some(note_text.clone()),
            status: Some(target.status),
        });
    }

    let to_name = person(s, &target.owner).name;
    add_event(
        s,
        A2AEvent {
            id: uid("a"),
            at: now_ms(),
            from: before,
            to: target.owner.clone(),
            topic: target.topic.clone(),
            order_id: order_key.clone(),
            summary: format!("{}：{}", order_key, note_text),
            status: EventStatus::Delivered,
        },
    );
    push_message(
        s,
        &target.owner,
        system_message(
            &target.owner,
            format!(
                "{} 已进入「{}」，由{}推进。{}",
                order_key,
                target.name,
                by,
                note.map(|n| format!("\n{n}")).unwrap_or_default()
            ),
            &order_key,
        ),
    );
    Some(to_name)
}

/// 推进到下一环节；需要审批时先生成审批，不直接跳过。
pub fn advance(s: &mut AppState, order_id: &str, by: &str) -> AdvanceOutcome {
    let Some(order) = s.order(order_id).cloned() else {
        return AdvanceOutcome::fail(format!("没有订单 {order_id}"));
    };
    let Some(idx) = flow::index(&s.flow, &order.stage_id) else {
        return AdvanceOutcome::fail(format!(
            "订单 {} 的环节 {} 不在流程里",
            order.id, order.stage_id
        ));
    };
    let Some(next) = s.flow.get(idx + 1).cloned() else {
        return AdvanceOutcome::fail("已经是流程最后一个环节。");
    };

    if let Some(pending) = s
        .approvals
        .iter()
        .find(|a| a.order_id == order.id && a.status == ApprovalStatus::Pending)
    {
        return AdvanceOutcome::fail(format!("还有待审批 {}，先处理审批再推进。", pending.id));
    }

    if !next.approval {
        advance_to(s, &order.id, &next.id, by, None);
        return AdvanceOutcome::done(format!("已进入「{}」。", next.name), None);
    }

    let kind = flow::approval_type(&next);
    if s.policy.get(kind) == PermissionMode::Never {
        return AdvanceOutcome::fail(format!(
            "「{}」设为从不允许，不能进入下一环节。",
            kind.label()
        ));
    }
    if let Some(already) = s.approvals.iter().find(|a| {
        a.order_id == order.id
            && a.stage_id.as_deref() == Some(next.id.as_str())
            && a.status == ApprovalStatus::Pending
    }) {
        return AdvanceOutcome::fail(format!("已提交审批 {}，等待人工处理。", already.id));
    }

    let approval = Approval {
        id: format!("AP-{}", 1045 + s.approvals.len()),
        order_id: order.id.clone(),
        title: format!("{} · {}", next.name, kind.label()),
        kind,
        amount: matches!(kind, ApprovalType::Credit | ApprovalType::Po).then_some(order.amount),
        requester: next.owner.clone(),
        need: format!(
            "{} {} {} 套，申请进入「{}」",
            order.customer, order.product_name, order.qty, next.name
        ),
        basis: vec![
            format!("{} · 当前状态 {}", order.id, status_meta(order.status).name),
            format!("金额 {}", money(order.amount)),
            format!(
                "流程环节：{}",
                s.flow
                    .iter()
                    .map(|x| x.name.as_str())
                    .collect::<Vec<_>>()
                    .join(" → ")
            ),
        ],
        status: ApprovalStatus::Pending,
        at: now_ms(),
        decided_at: None,
        note: None,
        stage_id: Some(next.id.clone()),
    };
    let approval_id = approval.id.clone();
    let kind_label = kind.label();
    s.approvals.insert(0, approval.clone());

    if let Some(o) = s.orders.iter_mut().find(|o| o.id == order.id) {
        o.events.push(OrderEvent {
            at: now_ms(),
            title: format!("提交{kind_label}审批"),
            by: by.to_string(),
            note: Some(format!("{} · 目标环节「{}」", approval_id, next.name)),
            status: None,
        });
    }
    add_event(
        s,
        A2AEvent {
            id: uid("a"),
            at: now_ms(),
            from: order.owner.clone(),
            to: next.owner.clone(),
            topic: next.topic.clone(),
            order_id: order.id.clone(),
            summary: format!(
                "{} 等待审批：{} 进入「{}」",
                approval_id, order.id, next.name
            ),
            status: EventStatus::Waiting,
        },
    );
    push_message(
        s,
        &next.owner,
        system_message(
            &next.owner,
            format!(
                "{} 申请进入「{}」，已提交 {}审批 {}。",
                order.id, next.name, kind_label, approval_id
            ),
            &order.id,
        ),
    );

    AdvanceOutcome::done(
        format!("已提交审批 {}，通过后进入「{}」。", approval_id, next.name),
        Some(approval),
    )
}

/// 审批：通过后按 `stageId` 推进；驳回只留记录。
pub fn decide(
    s: &mut AppState,
    approval_id: &str,
    decision: ApprovalStatus,
    by: &str,
    note: Option<&str>,
) -> Option<()> {
    if !matches!(
        decision,
        ApprovalStatus::Approved | ApprovalStatus::Rejected
    ) {
        return None;
    }
    let i = s.approvals.iter().position(|a| a.id == approval_id)?;
    let (order_id, title, stage_id, requester, existing_note) = {
        let a = &s.approvals[i];
        (
            a.order_id.clone(),
            a.title.clone(),
            a.stage_id.clone(),
            a.requester.clone(),
            a.note.clone(),
        )
    };
    let note = note.map(|n| n.to_string()).or(existing_note);

    s.approvals[i].status = decision;
    s.approvals[i].decided_at = Some(now_ms());
    s.approvals[i].note = note.clone();

    let verdict = if decision == ApprovalStatus::Approved {
        "已通过"
    } else {
        "已驳回"
    };
    if let Some(order) = s.orders.iter_mut().find(|o| o.id == order_id) {
        order.events.push(OrderEvent {
            at: now_ms(),
            title: format!("{title} {verdict}"),
            by: by.to_string(),
            note: note.clone(),
            status: None,
        });
    }

    if decision == ApprovalStatus::Approved {
        if let Some(stage) = stage_id {
            advance_to(
                s,
                &order_id,
                &stage,
                by,
                Some(&format!("{approval_id} 已通过，放行进入下一环节")),
            );
        }
    }

    push_message(
        s,
        &requester,
        system_message(
            &requester,
            format!(
                "{approval_id} {title} {verdict}（{by}）。{}",
                note.map(|n| format!("\n{n}")).unwrap_or_default()
            ),
            &order_id,
        ),
    );
    Some(())
}

pub fn status_label(status: OrderStatus) -> &'static str {
    match status {
        OrderStatus::Unpaid => "待支付",
        OrderStatus::Making => "制造中",
        OrderStatus::Ready => "待交付",
        OrderStatus::Aftersales => "售后中",
        OrderStatus::Done => "完成交付",
    }
}

/// 直接改状态（支付、签收这类不再走审批的动作）。
pub fn set_status(
    s: &mut AppState,
    order_id: &str,
    status: OrderStatus,
    by: &str,
    note: Option<&str>,
) -> Option<()> {
    let last_stage = s.flow.last().cloned();
    let order = s.order_mut(order_id)?;
    order.status = status;
    let label = status_label(status);
    if status == OrderStatus::Done {
        order.progress = 100;
        if let Some(stage) = last_stage {
            order.stage_id = stage.id;
            order.owner = stage.owner;
        }
    }
    if status == OrderStatus::Aftersales && order.progress < 90 {
        order.progress = 95;
    }
    order.events.push(OrderEvent {
        at: now_ms(),
        title: format!("状态更新为「{label}」"),
        by: by.to_string(),
        note: note.map(|n| n.to_string()),
        status: Some(status),
    });
    let owner = order.owner.clone();
    let text = format!("{} 状态更新为「{}」（{}）。", order.id, label, by);
    push_message(s, &owner, system_message(&owner, text, order_id));
    Some(())
}

pub struct NewOrder {
    pub customer: String,
    pub customer_id: String,
    pub contact: String,
    pub phone: String,
    pub sku: String,
    pub product_name: String,
    pub qty: i64,
    pub unit_price: i64,
    pub scenario: String,
    pub displacement: String,
    pub source: OrderSource,
    pub by: String,
}

fn fresh_order_id(s: &AppState) -> String {
    let mut id = id_now("P");
    if !s.orders.iter().any(|o| o.id == id) {
        return id;
    }
    let tail = now_ms().rem_euclid(1000);
    id = format!("{id}{tail:03}");
    let mut n = 2u32;
    while s.orders.iter().any(|o| o.id == id) && n < 50 {
        id = format!("{}{:03}{n}", id_now("P"), now_ms().rem_euclid(1000));
        n += 1;
    }
    id
}

pub fn create(s: &mut AppState, input: NewOrder) -> Order {
    let NewOrder {
        customer,
        customer_id,
        contact,
        phone,
        sku,
        product_name,
        qty,
        unit_price,
        scenario,
        displacement,
        source,
        by,
    } = input;
    let scenario = if scenario.is_empty() {
        "待补充".to_string()
    } else {
        scenario
    };
    let displacement = if displacement.is_empty() {
        "待补充".to_string()
    } else {
        displacement
    };
    let first = s.flow.first().cloned();
    // 与推进时同一口径：首环进度取自流程（9 环时首环为 11%），避免新单与种子单口径不一致。
    let progress = first
        .as_ref()
        .map(|f| flow::progress(&s.flow, &f.id))
        .unwrap_or(5);
    let amount = unit_price * qty;
    let order = Order {
        id: fresh_order_id(s),
        customer,
        customer_id,
        contact,
        phone,
        product: sku,
        product_name,
        qty,
        amount,
        unit_price,
        scenario: scenario.clone(),
        displacement,
        status: first
            .as_ref()
            .map(|f| f.status)
            .unwrap_or(OrderStatus::Unpaid),
        stage_id: first
            .as_ref()
            .map(|f| f.id.clone())
            .unwrap_or_else(|| "intake".into()),
        progress,
        created_at: now_ms(),
        due_at: now_ms() + 26 * 86_400_000,
        owner: first
            .as_ref()
            .map(|f| f.owner.clone())
            .unwrap_or_else(|| "cs".into()),
        risk: None,
        paid_at: None,
        source,
        events: vec![OrderEvent {
            at: now_ms(),
            title: if source == OrderSource::Portal {
                "客户门户建单".into()
            } else {
                "订单创建".into()
            },
            by,
            note: Some(format!("{} · {} 套", scenario, qty)),
            status: Some(OrderStatus::Unpaid),
        }],
        shipments: vec![],
        docs: vec![Doc {
            name: "客户需求.md".into(),
            kind: "订单".into(),
        }],
    };
    s.orders.insert(0, order.clone());
    add_event(
        s,
        A2AEvent {
            id: uid("a"),
            at: now_ms(),
            from: "cs".into(),
            to: "finance".into(),
            topic: "order.draft".into(),
            order_id: order.id.clone(),
            summary: format!(
                "新订单 {}，{} {} {} 套，请核价",
                order.id, order.customer, order.product_name, order.qty
            ),
            status: EventStatus::Delivered,
        },
    );
    order
}

/* ------------------------------------------------------------------ 门户 */

pub fn portal_thread<'a>(s: &'a mut AppState, customer_id: &str) -> &'a mut Vec<PortalMessage> {
    s.portal.entry(customer_id.to_string()).or_default()
}

pub fn ensure_greeting(s: &mut AppState, session: &Session) -> Vec<PortalMessage> {
    let list = portal_thread(s, &session.id);
    if !list.is_empty() {
        return list.clone();
    }
    list.push(PortalMessage {
        id: uid("pm"),
        at: now_ms(),
        role: PortalRole::Agent,
        channel: Channel::Sales,
        text: format!(
            "你好，{}。我是清排智造的销售助手，可以先按车型和排量给结构倾向；报价与交期由财务人工核价。",
            session.company.clone().unwrap_or_else(|| session.name.clone())
        ),
        order_id: None,
        card: None,
    });
    list.clone()
}

pub fn orders_for<'a>(s: &'a AppState, agent_id: &str) -> Vec<&'a Order> {
    s.orders.iter().filter(|o| o.owner == agent_id).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::seed::fresh;

    #[test]
    fn advance_without_approval_moves_stage_and_writes_three_records() {
        let mut s = fresh();
        let order_id = "P20261126003"; // 财务环节
                                       // 该单有一张待审批，先驳回才能继续推进
        decide(
            &mut s,
            "AP-1042",
            ApprovalStatus::Rejected,
            "王敏",
            Some("先看定金"),
        )
        .expect("审批存在");
        let before_events = s.events.len();
        let out = advance(&mut s, order_id, "测试员"); // 资金确定 → 货物登记（无需审批）
        assert!(out.ok, "{}", out.message);
        assert!(out.message.contains("货物登记"));
        let order = s.order(order_id).unwrap();
        assert_eq!(order.stage_id, "warehouse");
        assert_eq!(order.owner, "warehouse");
        assert_eq!(order.status, OrderStatus::Making);
        assert!(order.events.len() > 3);
        assert_eq!(s.events.len(), before_events + 1);
        assert!(s.messages["warehouse"]
            .iter()
            .any(|m| m.text.contains(order_id)));
    }

    #[test]
    fn advance_into_approval_stage_creates_pending_approval() {
        let mut s = fresh();
        // intake → tech（无需审批）
        let first = advance(&mut s, "P20261126102000", "测试员");
        assert!(first.ok, "{}", first.message);
        assert!(first.approval.is_none());
        assert_eq!(s.order("P20261126102000").unwrap().stage_id, "tech");
        // tech → procurement（需审批）
        let out = advance(&mut s, "P20261126102000", "测试员");
        assert!(out.ok, "{}", out.message);
        let approval = out.approval.expect("应生成审批");
        assert_eq!(approval.kind, ApprovalType::Po);
        assert_eq!(approval.status, ApprovalStatus::Pending);
        assert_eq!(approval.stage_id.as_deref(), Some("procurement"));
        assert_eq!(s.approvals[0].id, approval.id);
        // 再推一次被待审批挡住
        let again = advance(&mut s, "P20261126102000", "测试员");
        assert!(!again.ok);
        assert!(again.message.contains("待审批"));
    }

    #[test]
    fn never_policy_blocks_advance() {
        let mut s = fresh();
        s.policy.po = PermissionMode::Never;
        let first = advance(&mut s, "P20261126102000", "测试员"); // intake → tech
        assert!(first.ok, "{}", first.message);
        let out = advance(&mut s, "P20261126102000", "测试员"); // tech → procurement（Po）
        assert!(!out.ok);
        assert!(out.message.contains("从不允许"));
    }

    #[test]
    fn approving_moves_order_to_stage() {
        let mut s = fresh();
        decide(
            &mut s,
            "AP-1044",
            ApprovalStatus::Approved,
            "林川",
            Some("同意转段"),
        )
        .expect("审批存在");
        let order = s.order("P20261124001").unwrap();
        assert_eq!(order.stage_id, "ship");
        assert_eq!(order.owner, "delivery");
        assert_eq!(order.progress, 100);
        let ap = s.approval("AP-1044").unwrap();
        assert_eq!(ap.status, ApprovalStatus::Approved);
        assert!(ap.decided_at.is_some());
        assert!(order.events.iter().any(|e| e.title.contains("已通过")));
    }

    #[test]
    fn rejecting_leaves_order_in_place() {
        let mut s = fresh();
        let stage_before = s.order("P20261126003").unwrap().stage_id.clone();
        decide(
            &mut s,
            "AP-1042",
            ApprovalStatus::Rejected,
            "王敏",
            Some("定金不到位"),
        )
        .expect("审批存在");
        assert_eq!(s.order("P20261126003").unwrap().stage_id, stage_before);
        assert_eq!(
            s.approval("AP-1042").unwrap().status,
            ApprovalStatus::Rejected
        );
    }

    #[test]
    fn create_order_starts_at_first_stage() {
        let mut s = fresh();
        let order = create(
            &mut s,
            NewOrder {
                customer: "测试客户".into(),
                customer_id: "cust01".into(),
                contact: "赵工".into(),
                phone: "13800000000".into(),
                sku: "EGP-BOX".into(),
                product_name: "箱式 / 侧抽".into(),
                qty: 3,
                unit_price: 22400,
                scenario: "矿卡 · 10L".into(),
                displacement: "10L".into(),
                source: OrderSource::Portal,
                by: "测试".into(),
            },
        );
        assert!(order.id.starts_with('P') && order.id.len() == 15);
        assert_eq!(order.amount, 67200);
        assert_eq!(order.stage_id, "intake");
        assert_eq!(order.progress, 11);
        assert_eq!(s.orders[0].id, order.id);
        assert_eq!(s.events[0].topic, "order.draft");
    }

    #[test]
    fn done_status_closes_the_flow() {
        let mut s = fresh();
        set_status(
            &mut s,
            "P20261120004",
            OrderStatus::Done,
            "林川",
            Some("签收"),
        )
        .unwrap();
        let order = s.order("P20261120004").unwrap();
        assert_eq!(order.progress, 100);
        assert_eq!(order.stage_id, "ship");
        assert_eq!(s.order("P20261120004").unwrap().status, OrderStatus::Done);
    }
}

//! 流程状态机（module: flow）
//!
//! 九个环节：订单确认 → 技术分析 → 采购确认 → 资金确定 → 货物登记 → 样件制造 → 技术测试 → 批量生产 → 交付发运。
//! 这里只回答「第几环、下一环是谁、要不要审批、进度多少」，不改任何状态；
//! 真正的推进（写事件、发消息、挂审批）在 `ma-state::ops`。

use ma_model::{default_flow, ApprovalType, FlowStage};

/// 默认流程（与网页 `src/data/flow.ts` 同源，数据来自 data/agents.json）。
pub fn flow() -> Vec<FlowStage> {
    default_flow().to_vec()
}

pub fn index(flow: &[FlowStage], stage_id: &str) -> Option<usize> {
    flow.iter().position(|s| s.id == stage_id)
}

pub fn stage<'a>(flow: &'a [FlowStage], stage_id: &str) -> Option<&'a FlowStage> {
    flow.iter().find(|s| s.id == stage_id)
}

pub fn next_stage<'a>(flow: &'a [FlowStage], stage_id: &str) -> Option<&'a FlowStage> {
    index(flow, stage_id).and_then(|i| flow.get(i + 1))
}

/// 与网页 `flow.approvalType()` 同口径：先看环节 id，再看名称里的关键词。
pub fn approval_type(stage: &FlowStage) -> ApprovalType {
    let name = stage.name.as_str();
    if stage.id == "finance" || name.contains("信用") || name.contains("核价") {
        return ApprovalType::Credit;
    }
    if stage.id == "procurement" || name.contains("采购") || name.contains("齐套") {
        return ApprovalType::Po;
    }
    if stage.id == "ship" || name.contains("发运") || name.contains("发货") || name.contains("签收")
    {
        return ApprovalType::Ship;
    }
    ApprovalType::Release
}

pub fn progress(flow: &[FlowStage], stage_id: &str) -> i64 {
    let Some(i) = index(flow, stage_id) else {
        return 0;
    };
    if flow.is_empty() {
        return 0;
    }
    (((i + 1) as f64 / flow.len() as f64) * 100.0).round() as i64
}

#[cfg(test)]
mod tests {
    use super::*;
    use ma_model::OrderStatus;

    #[test]
    fn flow_is_the_nine_stages() {
        let f = flow();
        assert_eq!(f.len(), 9);
        assert_eq!(f[0].id, "intake");
        assert_eq!(f[1].id, "tech");
        assert_eq!(f[8].id, "ship");
        assert_eq!(f[2].status, OrderStatus::Making);
        assert!(f[2].approval, "采购确认必须走审批");
        assert!(f[3].approval, "资金确定必须走审批");
        assert_eq!(f[6].owner, "tech");
        assert_eq!(f[4].owner, "warehouse");
    }

    #[test]
    fn next_stage_walks_off_the_end() {
        let f = flow();
        assert_eq!(
            next_stage(&f, "intake").map(|s| s.id.as_str()),
            Some("tech")
        );
        assert_eq!(
            next_stage(&f, "test").map(|s| s.id.as_str()),
            Some("mass")
        );
        assert_eq!(next_stage(&f, "ship").map(|s| s.id.as_str()), None);
        assert_eq!(next_stage(&f, "不存在").map(|s| s.id.as_str()), None);
    }

    #[test]
    fn approval_type_follows_ids_and_names() {
        let f = flow();
        assert_eq!(
            approval_type(stage(&f, "finance").unwrap()),
            ApprovalType::Credit
        );
        assert_eq!(
            approval_type(stage(&f, "procurement").unwrap()),
            ApprovalType::Po
        );
        assert_eq!(
            approval_type(stage(&f, "trial").unwrap()),
            ApprovalType::Release
        );
        assert_eq!(
            approval_type(stage(&f, "ship").unwrap()),
            ApprovalType::Ship
        );
        // 改名后仍按关键词识别
        let mut renamed = stage(&f, "finance").unwrap().clone();
        renamed.id = "custom-x".into();
        renamed.name = "信用复核（大客户）".into();
        assert_eq!(approval_type(&renamed), ApprovalType::Credit);
    }

    #[test]
    fn progress_is_rounded_percent() {
        let f = flow();
        assert_eq!(progress(&f, "intake"), 11);
        assert_eq!(progress(&f, "tech"), 22);
        assert_eq!(progress(&f, "finance"), 44);
        assert_eq!(progress(&f, "ship"), 100);
        assert_eq!(progress(&f, "missing"), 0);
    }

    #[test]
    fn labels_match_web() {
        assert_eq!(ApprovalType::Credit.label(), "信用复核");
        assert_eq!(ApprovalType::Po.label(), "采购付款");
        assert_eq!(ApprovalType::Release.label(), "转段放行");
        assert_eq!(ApprovalType::Ship.label(), "发货放行");
    }
}

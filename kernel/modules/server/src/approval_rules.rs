//! 审批分流与财务风险评分。
//!
//! - 分流：按审批标题 / 需求 / 依据里的关键词，把审批分到人事、财务、IT、仓储四个受理部门；
//!   旧有四种审批类型（credit / po / release / ship）作为兜底。
//! - 风险评分：100 分制、六个维度，完全由审批单已有的「依据」字段确定性计算（同输入同输出）。
//!   评分只是人工审批的辅助：AI 不审批、不驳回、不执行任何资金操作。
//!
//! 分数越高风险越高：0–19 低、20–39 中、40–59 高、60–100 重大。

use ma_model::{Approval, ApprovalType};
use serde_json::{json, Value};

pub struct Route {
    pub dept: &'static str,
    pub name: &'static str,
    pub rule: &'static str,
}

pub fn dept_name(id: &str) -> &'static str {
    match id {
        "cs" => "客服",
        "tech" => "技术",
        "procurement" => "采购",
        "finance" => "财务",
        "manufacturing" => "制造",
        "delivery" => "交付",
        "warehouse" => "仓储",
        "hr" => "人事",
        "it" => "IT",
        "admin" => "管理员",
        _ => "当前环节的部门",
    }
}

/// 审批分流规则表：dept, 部门名, 规则说明, 关键词。
const ROUTES: &[(&str, &str, &str, &[&str])] = &[
    (
        "hr",
        "人事",
        "人事类：入职、离职、转正、调岗、晋升、请假、加班、出差、招聘、薪资",
        &["入职", "离职", "转正", "调岗", "转岗", "晋升", "请假", "加班", "出差", "招聘", "薪资", "劳动合同"],
    ),
    (
        "it",
        "IT",
        "IT 类：账号开通、权限变更与注销、软件采购、设备领用、数据导出、系统变更",
        &["账号", "权限", "软件", "设备", "数据导出", "系统变更", "密码"],
    ),
    (
        "warehouse",
        "仓储",
        "仓储类：物料入库、出库、生产领料、退库、调拨、库存调整、报废、盘点差异",
        &["入库", "出库", "领料", "退库", "调拨", "库存", "报废", "盘点", "物料"],
    ),
    (
        "finance",
        "财务",
        "财务类：费用报销、付款申请、借款、采购预算、项目预算、资金拨付、退款、信用额度",
        &["报销", "付款", "借款", "预算", "资金", "拨付", "退款", "信用", "核价", "账款", "开票", "费用"],
    ),
];

pub fn route(ap: &Approval) -> Route {
    // 「流程环节：A → B → …」是整条流程的回声，会把所有环节名（如「资金确定」）带进来，
    // 误导关键词分流；分流只看标题、需求和非回声的依据行。
    let basis: Vec<&str> = ap
        .basis
        .iter()
        .map(|s| s.as_str())
        .filter(|s| !s.trim_start().starts_with("流程环节"))
        .collect();
    let text = format!("{} {} {}", ap.title, ap.need, basis.join(" "));
    for (dept, name, rule, keys) in ROUTES {
        if keys.iter().any(|k| text.contains(k)) {
            return Route { dept, name, rule };
        }
    }
    let stage = ap.stage_id.as_deref().unwrap_or("");
    match ap.kind {
        ApprovalType::Credit | ApprovalType::Po => Route {
            dept: "finance",
            name: "财务",
            rule: "按审批类型兜底：资金类（信用 / 采购付款）",
        },
        ApprovalType::Release => {
            if stage == "test" || text.contains("技术测试") {
                Route {
                    dept: "tech",
                    name: "技术",
                    rule: "转段放行：技术测试结论复核",
                }
            } else {
                Route {
                    dept: "manufacturing",
                    name: "制造",
                    rule: "转段放行：制造 / 量产环节",
                }
            }
        }
        ApprovalType::Ship => Route {
            dept: "delivery",
            name: "交付",
            rule: "按审批类型兜底：发货放行",
        },
    }
}

pub fn route_json(ap: &Approval) -> Value {
    let r = route(ap);
    json!({ "dept": r.dept, "name": r.name, "rule": r.rule })
}

struct Dim {
    id: &'static str,
    name: &'static str,
    weight: i64,
    keys: &'static [&'static str],
}

const DIMS: &[Dim] = &[
    Dim { id: "source", name: "资金来源与到位情况", weight: 20, keys: &["资金", "预算", "回款", "余额", "定金", "首付", "预付", "账期", "现金流", "授信", "拨款"] },
    Dim { id: "authentic", name: "交易真实性与合理性", weight: 25, keys: &["合同", "订单", "验收", "发货", "入库", "对账", "发票", "历史", "复购", "首单", "比价", "供应商", "合格率", "检验", "测试", "台架", "背压", "转化率", "试验", "记录"] },
    Dim { id: "compliance", name: "财务合规性", weight: 20, keys: &["合规", "税额", "税", "发票", "额度", "信用", "制度", "流程", "授权", "审批", "内控", "限值", "标准", "闭环", "合格", "签收", "收货", "验收", "确认"] },
    Dim { id: "cost", name: "成本合理性", weight: 15, keys: &["成本", "比价", "报价", "单价", "毛利", "涨价", "上涨", "运费", "差价", "价格", "降本"] },
    Dim { id: "safety", name: "资金安全性", weight: 10, keys: &["安全", "定金", "预付", "账期", "保险", "担保", "抵押", "回款", "分批", "放行"] },
    Dim { id: "decision", name: "经营决策合理性", weight: 10, keys: &["经营", "决策", "建议", "产能", "交期", "售后", "客户", "战略", "支撑", "闭环", "确认"] },
];

/// 依据里出现这些词，说明这条证据本身带有风险信号，只能按「存疑」计分。
const SIGNALS: &[&str] = &["无（", "无(", "无回款", "首单", "超出", "超限", "加急", "上涨", "涨价", "缺", "未提供", "未确认", "待确认", "没有", "异常", "风险"];

pub struct Risk {
    pub score: i64,
    pub tier: &'static str,
    pub tier_id: &'static str,
    pub suggestion: &'static str,
    pub dimensions: Vec<Value>,
    pub missing: Vec<&'static str>,
}

pub fn risk(ap: &Approval) -> Risk {
    // 非资金类审批（无金额）：「资金来源」「资金安全性」不适用。
    let fund = ap.amount.is_some();
    let mut score = 0i64;
    let mut dimensions = Vec::new();
    let mut missing = Vec::new();

    for d in DIMS {
        if !fund && (d.id == "source" || d.id == "safety") {
            dimensions.push(json!({
                "id": d.id, "name": d.name, "weight": d.weight, "points": 0,
                "status": "不适用", "evidence": [], "note": "非资金类审批，不适用"
            }));
            continue;
        }
        let hits: Vec<&String> = ap
            .basis
            .iter()
            .filter(|line| d.keys.iter().any(|k| line.contains(k)))
            .collect();
        let (points, status, evidence): (i64, &'static str, Vec<Value>) = if hits.is_empty() {
            missing.push(d.name);
            (d.weight, "缺依据", Vec::new())
        } else if hits.iter().any(|line| !SIGNALS.iter().any(|s| line.contains(s))) {
            let pts = ((d.weight as f64) * 0.25).round() as i64;
            (pts, "有依据", hits.iter().take(2).map(|l| json!(l)).collect())
        } else {
            let pts = ((d.weight as f64) * 0.6).round() as i64;
            (pts, "依据存疑", hits.iter().take(2).map(|l| json!(l)).collect())
        };
        score += points;
        dimensions.push(json!({
            "id": d.id, "name": d.name, "weight": d.weight, "points": points,
            "status": status, "evidence": evidence
        }));
    }

    let score = score.clamp(0, 100);
    let (tier, tier_id, suggestion) = if score >= 60 {
        ("重大", "critical", "风险重大，建议暂停付款或相关流程，提交财务负责人与管理层人工审查。")
    } else if score >= 40 {
        ("高", "high", "存在较明显异常，建议暂停相关流程，交由财务负责人审查。")
    } else if score >= 20 {
        ("中", "medium", "存在待补依据，建议补充说明后再由负责人人工审批。")
    } else {
        ("低", "low", "风险较低，可按常规流程人工复核。")
    };

    Risk { score, tier, tier_id, suggestion, dimensions, missing }
}

pub fn risk_json(ap: &Approval) -> Value {
    let r = risk(ap);
    json!({
        "score": r.score,
        "max": 100,
        "tier": r.tier,
        "tierId": r.tier_id,
        "suggestion": r.suggestion,
        "advisory": true,
        "source": "approval.basis",
        "note": "确定性初筛：按审批单「依据」字段逐项核对六个维度，同输入同输出；仅作人工审批辅助，AI 不审批、不驳回、不执行资金操作。",
        "dimensions": r.dimensions,
        "missing": r.missing,
    })
}

/// 审批 JSON + 分流 + 风险评分（列表与详情共用）。
pub fn approval_value(ap: &Approval) -> Value {
    let mut v = serde_json::to_value(ap).unwrap_or(Value::Null);
    if let Some(obj) = v.as_object_mut() {
        obj.insert("route".into(), route_json(ap));
        obj.insert("risk".into(), risk_json(ap));
    }
    v
}

#[cfg(test)]
mod tests {
    use super::*;
    use ma_model::{ApprovalStatus, ApprovalType};

    fn ap(kind: ApprovalType, title: &str, amount: Option<i64>, basis: &[&str]) -> Approval {
        Approval {
            id: "AP-T".into(),
            order_id: "P1".into(),
            title: title.into(),
            kind,
            amount,
            requester: "finance".into(),
            need: String::new(),
            basis: basis.iter().map(|s| s.to_string()).collect(),
            status: ApprovalStatus::Pending,
            at: 0,
            decided_at: None,
            note: None,
            stage_id: None,
        }
    }

    #[test]
    fn routes_follow_the_four_intake_departments() {
        let hr = ap(ApprovalType::Release, "转正申请", None, &["试用期 3 个月"]);
        assert_eq!(route(&hr).dept, "hr");
        let fin = ap(ApprovalType::Po, "采购付款放行", Some(1), &["三家比价"]);
        assert_eq!(route(&fin).dept, "finance");
        let it = ap(ApprovalType::Release, "系统账号开通", None, &["新同事需要开通邮箱"]);
        assert_eq!(route(&it).dept, "it");
        let wh = ap(ApprovalType::Release, "生产领料登记", None, &["物料 A 40 支"]);
        assert_eq!(route(&wh).dept, "warehouse");
        // 旧类型兜底
        let ship = ap(ApprovalType::Ship, "发货放行", None, &[]);
        assert_eq!(route(&ship).dept, "delivery");
    }

    #[test]
    fn flow_echo_does_not_hijack_stage_routing() {
        let echo = "流程环节：订单确认 → 技术分析 → 采购确认 → 资金确定 → 货物登记 → 样件制造 → 技术测试 → 批量生产 → 交付发运";
        let mut trial = ap(ApprovalType::Release, "样件制造 · 转段放行", None, &[
            "P1 · 当前状态 制造中",
            "金额 ¥268,800",
            echo,
        ]);
        trial.need = "东岭工程机械 箱式 / 侧抽 12 套，申请进入「样件制造」".into();
        trial.stage_id = Some("trial".into());
        assert_eq!(route(&trial).dept, "manufacturing");

        let mut test = trial.clone();
        test.title = "技术测试 · 转段放行".into();
        test.need = "申请进入「技术测试」".into();
        test.stage_id = Some("test".into());
        assert_eq!(route(&test).dept, "tech");

        let mut mass = trial.clone();
        mass.title = "批量生产 · 转段放行".into();
        mass.stage_id = Some("mass".into());
        assert_eq!(route(&mass).dept, "manufacturing");

        let mut ship = trial.clone();
        ship.kind = ApprovalType::Ship;
        ship.title = "交付发运 · 发货放行".into();
        ship.stage_id = Some("ship".into());
        assert_eq!(route(&ship).dept, "delivery");

        let mut credit = trial.clone();
        credit.kind = ApprovalType::Credit;
        credit.title = "资金确定 · 信用复核".into();
        credit.stage_id = Some("finance".into());
        assert_eq!(route(&credit).dept, "finance");
    }

    #[test]
    fn risk_is_deterministic_and_bounded() {
        let a = ap(ApprovalType::Credit, "客户信用额度复核", Some(268800), &[
            "订单金额 26.88 万，超出额度 6.88 万",
            "客户历史回款：无（首单）",
            "建议：30% 定金 8.06 万后放行",
        ]);
        let r = risk(&a);
        assert_eq!(r.score, 53);
        assert_eq!(r.tier, "高");
        assert_eq!(r.dimensions.len(), 6);
        assert!(r.missing.contains(&"成本合理性"));
        assert_eq!(risk(&a).score, r.score);

        let empty = ap(ApprovalType::Po, "付款申请", Some(10000), &[]);
        let r2 = risk(&empty);
        assert_eq!(r2.score, 100);
        assert_eq!(r2.tier, "重大");

        let non_fund = ap(ApprovalType::Ship, "发货放行", None, &["一次合格率 100%", "客户已确认收货地址与卸货条件"]);
        let r3 = risk(&non_fund);
        assert_eq!(r3.tier, "中");
        assert!(r3.score < 40);
    }

    #[test]
    fn approval_value_carries_route_and_risk() {
        let a = ap(ApprovalType::Po, "采购付款放行", Some(186000), &["三家比价：宜兴 18.6 万"]);
        let v = approval_value(&a);
        assert_eq!(v["route"]["dept"], "finance");
        assert_eq!(v["risk"]["advisory"], true);
        assert!(v["risk"]["score"].as_i64().unwrap() > 0);
    }
}

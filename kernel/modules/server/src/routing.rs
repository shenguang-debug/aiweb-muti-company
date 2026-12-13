//! 工具路由：先判断这句话需要哪些数据，再只跑相关的 1–2 个工具。
//! 路由只负责“选工具”，权限仍由执行器逐次校验。

use ma_studio::ToolSpec;

#[derive(Debug, Clone, Default, serde::Serialize)]
pub struct RoutePlan {
    pub tools: Vec<String>,
    pub reason: String,
}

fn has_any(low: &str, keys: &[&str]) -> bool {
    keys.iter().any(|k| low.contains(k))
}

fn has_bill_token(s: &str) -> bool {
    let chars: Vec<char> = s.chars().collect();
    let mut i = 0;
    while i < chars.len() {
        if chars[i] == 'b' || chars[i] == 'B' || chars[i] == 'p' || chars[i] == 'P' {
            let mut j = i + 1;
            while j < chars.len() && chars[j].is_ascii_digit() {
                j += 1;
            }
            if j - i - 1 >= 6 {
                return true;
            }
        }
        i += 1;
    }
    false
}

/// `tools` 是 agent 当前配置的全部工具；返回值只包含实际存在且启用的 id。
pub fn plan(message: &str, tools: &[ToolSpec], allow_orders: bool) -> RoutePlan {
    let low = message.to_lowercase();
    let available = |id: &str| {
        tools
            .iter()
            .any(|t| t.enabled && t.id == id && (allow_orders || !t.id.starts_with("orders")))
    };
    let mut picked: Vec<(i32, &'static str, String)> = Vec::new();
    let mut push = |score: i32, id: &'static str, why: &str| {
        if available(id) {
            picked.push((score, id, why.to_string()));
        }
    };

    // 写操作只接受显式 JSON，不做自然语言猜测
    if message.trim_start().starts_with('{') {
        if available("bills.write") {
            return RoutePlan {
                tools: vec!["bills.write".into()],
                reason: "显式 JSON：写账单".into(),
            };
        }
    }

    let mut reason: Vec<String> = Vec::new();
    if has_bill_token(message) {
        push(100, "bills.lookup", "识别到账单 ID");
        reason.push("账单 ID".into());
    } else if has_any(&low, &["订单", "账单", "单号", "交期", "进度", "到哪", "发货", "回款"]) {
        push(80, "bills.lookup", "订单/交期相关");
        reason.push("订单".into());
    }

    if has_any(
        &low,
        &[
            "零件", "配件", "料号", "滤芯", "传感器", "喷嘴", "混合器", "垫片", "卡箍", "多少钱", "成本", "报价",
            "到货", "缺料", "齐套", "替代料",
        ],
    ) {
        push(70, "parts.lookup", "零件/价格相关");
        reason.push("零件".into());
    }
    if has_any(
        &low,
        &[
            "故障", "异响", "报警", "限扭", "再生", "堵塞", "故障码", "背压", "排放灯", "质保", "售后", "维修",
            "清洗", "积碳",
        ],
    ) {
        push(65, "faults.lookup", "故障相关");
        reason.push("故障".into());
    }
    if has_any(&low, &["聊天", "上次", "之前说", "记录", "对话", "问过"]) {
        push(55, "chats.read", "聊天记录相关");
        reason.push("聊天".into());
    }
    if has_any(&low, &["记住", "记忆", "偏好", "约定", "习惯", "之前提到"]) {
        push(50, "memory.read", "记忆相关");
        reason.push("记忆".into());
    }
    if has_any(
        &low,
        &[
            "选型", "型号", "产品", "工况", "排量", "箱式", "筒式", "u型", "u 型", "矿卡", "农机", "手册",
            "知识库", "原理", "怎么选", "清灰", "封装",
        ],
    ) {
        push(40, "catalog.search", "产品/选型相关");
        reason.push("产品".into());
    }

    // HTTP 外置工具：名字/ID 出现在消息里才跑，最多补 1 个
    let mut http_hit: Option<String> = None;
    for t in tools.iter().filter(|t| t.enabled && t.kind != "builtin") {
        let name = t.name.to_lowercase();
        let id = t.id.to_lowercase();
        if (!name.is_empty() && low.contains(&name)) || (!id.is_empty() && low.contains(&id)) {
            http_hit = Some(t.id.clone());
            break;
        }
    }

    picked.sort_by(|a, b| b.0.cmp(&a.0));
    picked.dedup_by(|a, b| a.1 == b.1);
    let mut out: Vec<String> = picked.into_iter().take(2).map(|(_, id, _)| id.to_string()).collect();
    if let Some(id) = http_hit {
        if out.len() < 2 && !out.contains(&id) {
            out.push(id);
            reason.push("HTTP 工具".into());
        }
    }

    if out.is_empty() {
        return RoutePlan {
            tools: vec![],
            reason: "没有识别到数据需求：不调用工具".into(),
        };
    }
    RoutePlan {
        tools: out,
        reason: if reason.is_empty() { "按意图选择".into() } else { reason.join(" / ") },
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use ma_studio::ToolSpec;

    fn tool(id: &str, kind: &str) -> ToolSpec {
        ToolSpec {
            id: id.into(),
            name: id.into(),
            kind: kind.into(),
            method: "GET".into(),
            url: String::new(),
            headers: "{}".into(),
            body: String::new(),
            timeout_ms: 3000,
            cache_ttl_ms: 0,
            enabled: true,
        }
    }

    fn tools() -> Vec<ToolSpec> {
        vec![
            tool("bills.lookup", "builtin"),
            tool("bills.write", "builtin"),
            tool("parts.lookup", "builtin"),
            tool("faults.lookup", "builtin"),
            tool("chats.read", "builtin"),
            tool("memory.read", "builtin"),
            tool("catalog.search", "builtin"),
        ]
    }

    #[test]
    fn bill_id_routes_to_lookup_only() {
        let p = plan("b20261126102000 这单到哪了", &tools(), true);
        assert_eq!(p.tools, vec!["bills.lookup"]);
    }

    #[test]
    fn parts_question_routes_to_parts() {
        let p = plan("DPF 滤芯多少钱", &tools(), true);
        assert_eq!(p.tools, vec!["parts.lookup"]);
    }

    #[test]
    fn small_talk_uses_no_tool() {
        let p = plan("你好，今天天气不错", &tools(), true);
        assert!(p.tools.is_empty());
    }

    #[test]
    fn aftersales_shortage_and_manual_pick_a_tool() {
        assert_eq!(plan("DPF 再生失败，售后怎么处理", &tools(), true).tools, vec!["faults.lookup"]);
        assert_eq!(plan("这批滤芯缺料，到货了吗", &tools(), true).tools[0], "parts.lookup");
        assert!(plan("手册里箱式侧抽怎么选", &tools(), true).tools.contains(&"catalog.search".into()));
        assert!(plan("发运前交接有哪些项", &tools(), true).tools.is_empty());
    }

    #[test]
    fn json_only_routes_to_write() {
        let p = plan("{\"billId\":\"b20261126102000\",\"status\":\"making\"}", &tools(), true);
        assert_eq!(p.tools, vec!["bills.write"]);
    }
}

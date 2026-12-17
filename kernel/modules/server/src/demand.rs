//! 客户需求的检测、分析缓存与工具分派。
//!
//! 客户发来的每句话先过这里：
//! 1. 需求检测：订单 / 工单（报修、售后）/ 普通问答；规则拿不准时再让模型分诊一次；
//! 2. 跑缓存：同一客户同一句话的分析结果在 TTL 内直接复用，不再调模型；
//! 3. 订单 → 调订单工具预填订单草稿；工单 → 调工单工具预填维修工单草稿。
//!
//! 规则先抽一遍，配置了模型时再让模型补全已知字段（只补不改），
//! 模型调用失败或没配就直接用规则结果。价格、交期不在草稿里出现；
//! 联系人、电话、地址等客户资料不归 AI 抽，由订单表单交给浏览器自动填充。

use ma_model::products;
use ma_studio::{provider as prov, ProviderConfig};
use serde_json::{json, Value};
use std::sync::Mutex;
use std::time::{Duration, Instant};

const TTL: Duration = Duration::from_secs(10 * 60);
const MAX_ITEMS: usize = 64;

#[derive(Clone)]
struct Item {
    at: Instant,
    customer_id: String,
    key: String,
    analysis: Value,
}

/// 需求分析的短期缓存：key = 客户 + 归一化后的原话。
pub struct DemandCache {
    items: Vec<Item>,
}

impl DemandCache {
    pub fn new() -> Self {
        Self { items: Vec::new() }
    }

    pub fn lookup(&mut self, customer_id: &str, key: &str) -> Option<Value> {
        let now = Instant::now();
        self.items.retain(|item| now.saturating_duration_since(item.at) < TTL);
        self.items
            .iter()
            .rev()
            .find(|item| item.customer_id == customer_id && item.key == key)
            .map(|item| item.analysis.clone())
    }

    pub fn store(&mut self, customer_id: &str, key: &str, analysis: &Value) {
        self.items.push(Item {
            at: Instant::now(),
            customer_id: customer_id.to_string(),
            key: key.to_string(),
            analysis: analysis.clone(),
        });
        if self.items.len() > MAX_ITEMS {
            let drop = self.items.len() - MAX_ITEMS;
            self.items.drain(0..drop);
        }
    }
}

/// 去掉空白与标点，只留字母数字和汉字，用于缓存命中与关键词匹配。
pub fn normalize(text: &str) -> String {
    let mut out = String::new();
    for ch in text.chars() {
        if ch.is_alphanumeric() {
            for low in ch.to_lowercase() {
                out.push(low);
            }
        }
    }
    out
}

/* ------------------------------------------------------------ 需求检测 */

pub fn detect(message: &str) -> &'static str {
    let text = message.trim();
    if text.is_empty() || is_followup(text) {
        return "general";
    }
    if work_order_intent(text) {
        return "work_order";
    }
    if order_intent(text) {
        return "order";
    }
    "general"
}

/// 规则拿不准时，这句话值不值得让模型再分诊一次。
pub fn plausible_intent(message: &str) -> bool {
    let text = message.trim();
    if text.is_empty() || is_followup(text) {
        return false;
    }
    if extract_qty(text).is_some() {
        return true;
    }
    let lower = text.to_lowercase();
    const PRODUCT: [&str; 17] = [
        "箱式", "侧抽", "u型", "u 型", "u形", "筒式", "直筒", "圆筒", "dpf", "doc", "scr", "asc",
        "egp", "后处理", "尾气", "滤芯", "总成",
    ];
    if PRODUCT.iter().any(|mark| lower.contains(mark)) {
        return true;
    }
    ["多少钱", "什么价", "报个价", "报价", "货期", "交期", "订购", "下单", "采购", "买", "排量"]
        .iter()
        .any(|mark| text.contains(mark))
}

/// 前端提交订单/工单后自动发的跟进句，不再当成新需求。
fn is_followup(text: &str) -> bool {
    text.starts_with("订单跟进")
        || text.starts_with("工单跟进")
        || text.contains("已提交订单")
        || text.contains("已提交工单")
}

fn work_order_intent(text: &str) -> bool {
    const STRONG: [&str; 16] = [
        "报修", "工单", "申请售后", "安排维修", "上门维修", "上门服务", "安排人来看", "安排人上门",
        "安排人过来", "派工程师", "派单", "派人来", "派人过来", "维修申请", "售后申请", "安排师傅",
    ];
    if STRONG.iter().any(|mark| text.contains(mark)) {
        return true;
    }
    const FAULT: [&str; 27] = [
        "故障", "坏了", "坏掉", "不工作", "不转", "熄火", "报警", "亮灯", "亮故障灯", "限扭",
        "无力", "发闷", "结晶", "堵塞", "堵了", "漏气", "漏液", "漏水", "异响", "抖动", "失效",
        "再生失败", "清灰", "清洗", "压差高", "烧了", "冒烟",
    ];
    const HOWTO: [&str; 10] = [
        "怎么", "如何", "为什么", "是什么", "原因", "方法", "周期", "多久", "能不能", "可以吗",
    ];
    FAULT.iter().any(|mark| text.contains(mark)) && !HOWTO.iter().any(|mark| text.contains(mark))
}

fn order_intent(text: &str) -> bool {
    if progress_query(text) {
        return false;
    }
    let bare = text.replace("订单", "");
    const MARKS: [&str; 16] = [
        "下单", "订购", "采购", "购买", "订货", "订一批", "要货", "来一套", "来几套", "询价",
        "报价", "报个价", "什么价", "买", "订", "买货",
    ];
    if MARKS.iter().any(|mark| bare.contains(mark)) {
        return true;
    }
    if let Some(_) = extract_qty(text) {
        if product_of(text) != "" {
            return true;
        }
        if ["要", "来", "拿", "买", "订", "给", "发", "上"].iter().any(|mark| bare.contains(mark)) {
            return true;
        }
    }
    false
}

/// 问进度、查账单、问交期这类不是新订单需求。
fn progress_query(text: &str) -> bool {
    const MARKS: [&str; 16] = [
        "到哪", "进度", "什么时候到", "什么时候能到", "什么时候发", "多久能到", "多久到",
        "发货了吗", "发货了没", "到了吗", "到货", "状态", "怎么样了", "怎么还没", "查一下订单",
        "看看订单",
    ];
    if MARKS.iter().any(|mark| text.contains(mark)) {
        return true;
    }
    let trimmed = text.trim_end_matches(|c: char| c == '？' || c == '?' || c == '。' || c == '！');
    trimmed.ends_with('吗') && (text.contains("订单") || text.contains("这批") || text.contains("那批"))
}

/* ------------------------------------------------------------ 字段抽取 */

fn cn_num(ch: char) -> Option<i64> {
    Some(match ch {
        '一' => 1,
        '二' | '两' => 2,
        '三' => 3,
        '四' => 4,
        '五' => 5,
        '六' => 6,
        '七' => 7,
        '八' => 8,
        '九' => 9,
        '十' => 10,
        _ => return None,
    })
}

const QTY_UNITS: [char; 7] = ['套', '台', '件', '个', '只', '组', '支'];

/// “10 套”“二十台”“订 5 套”：数字（或简单汉字数词）+ 量词。
/// 句子里同时出现「台」（车队/设备数，如“12 台矿卡，其中 6 台…”）与「套」（本次订货数）时，以「套」为准。
pub fn extract_qty(text: &str) -> Option<i64> {
    let chars: Vec<char> = text.chars().collect();
    scan_qty(&chars, true).or_else(|| scan_qty(&chars, false))
}

fn scan_qty(chars: &[char], sets_only: bool) -> Option<i64> {
    let unit_ok = |unit: char| QTY_UNITS.contains(&unit) && (!sets_only || unit == '套');
    let mut i = 0;
    while i < chars.len() {
        if chars[i].is_ascii_digit() {
            let mut n: i64 = 0;
            while i < chars.len() && chars[i].is_ascii_digit() {
                n = (n * 10 + (chars[i] as u32 - '0' as u32) as i64).min(1_000_000);
                i += 1;
            }
            let mut j = i;
            while j < chars.len() && (chars[j] == ' ' || chars[j] == '多') {
                j += 1;
            }
            if n > 0 && j < chars.len() && unit_ok(chars[j]) {
                return Some(n.clamp(1, 999));
            }
            continue;
        }
        if let Some(v) = cn_num(chars[i]) {
            let mut j = i + 1;
            while j < chars.len() && chars[j] == ' ' {
                j += 1;
            }
            if j < chars.len() && unit_ok(chars[j]) {
                return Some(v.clamp(1, 999));
            }
        }
        i += 1;
    }
    None
}

/// “10L”“6.5 升”“排量 12”。
pub fn extract_displacement(text: &str) -> String {
    let chars: Vec<char> = text.chars().collect();
    let mut i = 0;
    while i < chars.len() {
        if chars[i].is_ascii_digit() {
            let start = i;
            while i < chars.len() && chars[i].is_ascii_digit() {
                i += 1;
            }
            if i < chars.len() && chars[i] == '.' {
                let mut k = i + 1;
                while k < chars.len() && chars[k].is_ascii_digit() {
                    k += 1;
                }
                if k > i + 1 {
                    i = k;
                }
            }
            let num: String = chars[start..i].iter().collect();
            let mut j = i;
            while j < chars.len() && chars[j] == ' ' {
                j += 1;
            }
            if j < chars.len() {
                let unit = chars[j];
                if unit == 'L' || unit == 'l' || unit == '升' {
                    return format!("{num}L");
                }
            }
            let prev: String = chars[..start].iter().collect();
            let trimmed = prev.trim_end();
            if trimmed.ends_with("排量") || trimmed.ends_with("排量是") || trimmed.ends_with("排量约") {
                return format!("{num}L");
            }
            continue;
        }
        i += 1;
    }
    String::new()
}

/// 产品关键词 → SKU；认不出来返回空串。
pub fn product_of(text: &str) -> String {
    let lower = text.to_lowercase();
    if lower.contains("egp-box") || text.contains("箱式") || text.contains("侧抽") {
        return "EGP-BOX".into();
    }
    if lower.contains("egp-u") || lower.contains("u型") || lower.contains("u 型") || lower.contains("u形") || lower.contains("u 形") {
        return "EGP-U".into();
    }
    if lower.contains("egp-inline") || text.contains("筒式") || text.contains("直筒") || text.contains("圆筒") {
        return "EGP-INLINE".into();
    }
    String::new()
}

fn canonical_sku(value: &str) -> String {
    if let Some(p) = products().iter().find(|p| p.sku.eq_ignore_ascii_case(value.trim())) {
        return p.sku.clone();
    }
    product_of(value)
}

fn product_name(sku: &str) -> String {
    products()
        .iter()
        .find(|p| p.sku == sku)
        .map(|p| p.name.clone())
        .unwrap_or_default()
}

const VEHICLES: [&str; 18] = [
    "矿卡", "挖掘机", "挖机", "装载机", "收割机", "拖拉机", "农机", "中卡", "轻卡", "重卡", "卡车",
    "货车", "客车", "大巴", "发电机组", "叉车", "吊车", "泵车",
];

fn extract_scenario(text: &str, displacement: &str) -> String {
    let vehicle = VEHICLES.iter().find(|v| text.contains(**v)).copied().unwrap_or("");
    match (vehicle.is_empty(), displacement.is_empty()) {
        (false, false) => format!("{vehicle} · {displacement}"),
        (false, true) => vehicle.to_string(),
        (true, false) => displacement.to_string(),
        _ => String::new(),
    }
}

/// “送到河北石家庄”“交付地：唐山”。
pub fn extract_place(text: &str) -> String {
    const MARKS: [&str; 9] = [
        "交付地", "交货地", "收货地址", "收货地", "送货地址", "送到", "发到", "运到", "发往",
    ];
    for mark in MARKS {
        let Some(idx) = text.find(mark) else { continue };
        let rest = &text[idx + mark.len()..];
        let rest = rest.trim_start_matches(|c: char| c == '：' || c == ':' || c == ' ' || c == '为' || c == '是' || c == '在');
        if rest.starts_with(['哪', '什', '怎', '谁', '几', '吗']) {
            continue;
        }
        let cut = rest
            .find(|c: char| matches!(c, '，' | ',' | '。' | '；' | ';' | '！' | '!' | '\n' | '？' | '?'))
            .unwrap_or(rest.len());
        let value = rest[..cut].replace('的', " ");
        let value = value.split_whitespace().take(3).collect::<Vec<_>>().join(" ");
        let clipped: String = value.chars().take(30).collect();
        if !clipped.is_empty() {
            return clipped;
        }
    }
    String::new()
}

/// “备注：…”“要求：…”
fn extract_note(text: &str) -> String {
    for mark in ["备注", "要求", "补充", "工况是", "工况：", "工况:"] {
        let Some(idx) = text.find(mark) else { continue };
        let rest = text[idx + mark.len()..].trim_start_matches(|c: char| c == '：' || c == ':' || c == ' ' || c == '是');
        let cut = rest
            .find(|c: char| matches!(c, '。' | '；' | ';' | '\n'))
            .unwrap_or(rest.len());
        let clipped: String = rest[..cut].trim().chars().take(80).collect();
        if !clipped.is_empty() {
            return clipped;
        }
    }
    String::new()
}

/// 看起来像账单号/订单号：P2026… / b2026…；工单号 Q… 不算。
fn extract_bill_id(text: &str) -> String {
    let chars: Vec<char> = text.chars().collect();
    let mut i = 0;
    while i < chars.len() {
        let boundary = i == 0 || !chars[i - 1].is_ascii_alphanumeric();
        if boundary && matches!(chars[i], 'P' | 'p' | 'b' | 'B') {
            let mut j = i + 1;
            while j < chars.len() && chars[j].is_ascii_digit() {
                j += 1;
            }
            if j - i - 1 >= 10 {
                return chars[i..j].iter().collect();
            }
        }
        i += 1;
    }
    String::new()
}

fn extract_expect_time(text: &str) -> String {
    for mark in ["上门时间", "到场时间", "希望", "期望", "最好"] {
        let Some(idx) = text.find(mark) else { continue };
        let rest = text[idx + mark.len()..].trim_start_matches(|c: char| c == '：' || c == ':' || c == ' ' || c == '在' || c == '是');
        let cut = rest
            .find(|c: char| matches!(c, '。' | '；' | ';' | '\n'))
            .unwrap_or(rest.len());
        let clipped: String = rest[..cut].trim().chars().take(30).collect();
        if !clipped.is_empty() {
            return clipped;
        }
    }
    String::new()
}

/// 规则抽取：只抽需求相关字段。联系人、电话等客户资料不抽（走浏览器自动填充）。
pub fn rules_fields(intent: &str, text: &str) -> Value {
    let sku = product_of(text);
    let displacement = extract_displacement(text);
    if intent == "work_order" {
        let urgency = if ["紧急", "尽快", "马上", "加急", "急用", "很急"].iter().any(|m| text.contains(m)) {
            "紧急"
        } else {
            "普通"
        };
        return json!({
            "billId": extract_bill_id(text),
            "sku": sku,
            "symptom": text.trim().chars().take(240).collect::<String>(),
            "urgency": urgency,
            "address": extract_place(text),
            "expectTime": extract_expect_time(text),
            "remark": extract_note(text),
        });
    }
    json!({
        "sku": sku,
        "qty": extract_qty(text).unwrap_or(0),
        "scenario": extract_scenario(text, &displacement),
        "displacement": displacement,
        "place": extract_place(text),
        "note": extract_note(text),
    })
}

/* ------------------------------------------------------------ 模型抽取 */

fn ai_user_head(message: &str, customer: &Value) -> String {
    let s = |key: &str| customer.get(key).and_then(|v| v.as_str()).unwrap_or("").to_string();
    format!(
        "客户：{}。\n客户说：{message}",
        if s("company").is_empty() { "未留公司名".to_string() } else { s("company") }
    )
}

fn parse_ai_json(text: &str) -> Option<Value> {
    let start = text.find('{')?;
    let end = text.rfind('}')?;
    if end <= start {
        return None;
    }
    serde_json::from_str::<Value>(&text[start..=end]).ok()
}

/// 模型分诊的意图归一；只认三种业务意图，其余（含 off_topic）单独标记。
fn triage_intent(raw: &str) -> &'static str {
    match raw.trim().to_ascii_lowercase().as_str() {
        "order" => "order",
        "work_order" => "work_order",
        "off_topic" => "off_topic",
        _ => "general",
    }
}

/// 让模型分诊：order / work_order / general / off_topic。
fn ai_triage(
    cfg: &ProviderConfig,
    message: &str,
    customer: &Value,
    bills: &[Value],
) -> Option<(String, Value)> {
    let system = "你是清排智造的客户需求分诊器。读客户的一句话，在 order / work_order / general / off_topic 四类里选一个。\
判断口径：客户想买、想订、要几套、问价、要货，哪怕说得很口语（比如“买东西”“来 10 套 10L 的”“矿卡用的那种 6 套，发唐山”），都算 order；\
客户设备已经出故障要处理（堵了、亮灯、坏了、漏了、再生失败、没劲），或明确说报修、工单、安排人上门，算 work_order；\
纯问“怎么处理 / 为什么 / 周期多久 / 售后找谁 / 订单进度 / 清灰周期”这类与清排产品、订单、交付、售后、账单有关的问题，算 general；\
与清排的产品、订单、交付、售后、公司业务完全无关的内容，算 off_topic：包括打招呼以外的闲聊、数学计算（如“1+1是多少”）、常识问答、写诗写作文、写代码、翻译、天气、新闻、股票、娱乐、时政、算命等。只是打招呼（你好/在吗）或感谢填 general。\
可选产品 sku：EGP-INLINE（筒式集成）、EGP-U（U 型集成）、EGP-BOX（箱式 / 侧抽）。\
不要抽取联系人、电话、地址等客户资料。只输出一个 JSON 对象，不要解释，不要 markdown。\
输出格式：{\"intent\":\"order|work_order|general|off_topic\",\"sku\":\"\",\"qty\":0,\"scenario\":\"\",\"displacement\":\"\",\"place\":\"\",\"note\":\"\",\"billId\":\"\",\"symptom\":\"\",\"urgency\":\"普通或紧急\"}";
    let list = if bills.is_empty() {
        "（没有查到名下订单）".to_string()
    } else {
        bills
            .iter()
            .map(|b| {
                format!(
                    "{} {} {}",
                    b.get("id").and_then(|v| v.as_str()).unwrap_or(""),
                    b.get("productName").and_then(|v| v.as_str()).unwrap_or(""),
                    b.get("statusLabel").and_then(|v| v.as_str()).unwrap_or("")
                )
            })
            .collect::<Vec<_>>()
            .join("；")
    };
    let user = format!("{}\n名下订单：{list}", ai_user_head(message, customer));
    let mut cfg = cfg.clone();
    cfg.timeout_ms = cfg.timeout_ms.clamp(2000, 8000);
    cfg.max_tokens = cfg.max_tokens.min(400);
    cfg.temperature = 0.0;
    let out = prov::chat(&cfg, system, &user).ok()?;
    let value = parse_ai_json(&out.text)?;
    let raw = value.get("intent").and_then(|v| v.as_str()).unwrap_or("general");
    Some((triage_intent(raw).to_string(), value))
}

fn clean_displacement(value: &str) -> String {
    let raw = value.trim().replace('升', "L").replace('l', "L");
    let num: String = raw
        .chars()
        .take_while(|c| c.is_ascii_digit() || *c == '.')
        .collect();
    if num.is_empty() || num == "." {
        return String::new();
    }
    format!("{num}L")
}

fn merge_fields(base: &mut Value, ai: &Value, intent: &str) {
    let keys: &[&str] = if intent == "work_order" {
        &["billId", "sku", "symptom", "urgency", "address", "expectTime", "remark"]
    } else {
        &["sku", "qty", "scenario", "displacement", "place", "note"]
    };
    for key in keys {
        let Some(av) = ai.get(*key) else { continue };
        let text = av.as_str().map(|s| s.trim().to_string()).unwrap_or_default();
        let filled: Option<Value> = match *key {
            "qty" => av
                .as_i64()
                .filter(|n| *n > 0)
                .or_else(|| av.as_str().and_then(extract_qty))
                .map(|n| json!(n.clamp(1, 999))),
            "sku" => {
                let sku = canonical_sku(&text);
                if sku.is_empty() { None } else { Some(json!(sku)) }
            }
            "urgency" => {
                if text.is_empty() {
                    None
                } else if text.contains('急') {
                    Some(json!("紧急"))
                } else {
                    Some(json!("普通"))
                }
            }
            "billId" => {
                if text.is_empty() {
                    None
                } else {
                    let guessed = extract_bill_id(&text);
                    let value = if guessed.is_empty() { text.clone() } else { guessed };
                    if value.chars().count() > 40 { None } else { Some(json!(value)) }
                }
            }
            "displacement" => {
                let value = clean_displacement(&text);
                if value.is_empty() { None } else { Some(json!(value)) }
            }
            "scenario" => {
                if text.is_empty() {
                    None
                } else {
                    Some(json!(text.chars().take(40).collect::<String>()))
                }
            }
            "symptom" => {
                if text.is_empty() {
                    None
                } else {
                    Some(json!(text.chars().take(240).collect::<String>()))
                }
            }
            _ => {
                if text.is_empty() {
                    None
                } else {
                    Some(json!(text.chars().take(160).collect::<String>()))
                }
            }
        };
        if let Some(value) = filled {
            if let Some(obj) = base.as_object_mut() {
                obj.insert((*key).to_string(), value);
            }
        }
    }
}

/* ------------------------------------------------------------ 工具草稿 */

fn resolve_bill(bills: &[Value], fields: &Value) -> String {
    let id_of = |b: &Value| b.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
    let key_of = |s: &str| {
        s.trim()
            .trim_start_matches('P')
            .trim_start_matches('b')
            .trim_start_matches('B')
            .to_string()
    };
    let explicit = fields.get("billId").and_then(|v| v.as_str()).unwrap_or("").trim();
    if !explicit.is_empty() {
        let key = key_of(explicit);
        return bills
            .iter()
            .find(|b| {
                let id = id_of(b);
                id.eq_ignore_ascii_case(explicit) || (!key.is_empty() && key_of(&id) == key)
            })
            .map(id_of)
            .unwrap_or_default();
    }
    let sku = fields.get("sku").and_then(|v| v.as_str()).unwrap_or("");
    if !sku.is_empty() {
        let hits: Vec<&Value> = bills
            .iter()
            .filter(|b| b.get("sku").and_then(|v| v.as_str()) == Some(sku))
            .collect();
        if hits.len() == 1 {
            return id_of(hits[0]);
        }
        let after: Vec<&&Value> = hits
            .iter()
            .filter(|b| b.get("status").and_then(|v| v.as_str()) == Some("aftersales"))
            .collect();
        if after.len() == 1 {
            return id_of(after[0]);
        }
    }
    if bills.len() == 1 {
        return id_of(&bills[0]);
    }
    String::new()
}

fn labels(fields: &Value, checks: &[(&str, &str)]) -> (Vec<String>, Vec<String>) {
    let mut filled = Vec::new();
    let mut missing = Vec::new();
    for (key, label) in checks {
        let present = match fields.get(*key) {
            Some(Value::Number(n)) => n.as_i64().unwrap_or(0) > 0,
            Some(Value::String(s)) => !s.trim().is_empty(),
            _ => false,
        };
        if present {
            filled.push(label.to_string());
        } else {
            missing.push(label.to_string());
        }
    }
    (filled, missing)
}

fn order_draft(fields: &Value) -> Value {
    let sku = fields.get("sku").and_then(|v| v.as_str()).unwrap_or("");
    let qty = fields.get("qty").and_then(|v| v.as_i64()).unwrap_or(0);
    let scenario = fields.get("scenario").and_then(|v| v.as_str()).unwrap_or("");
    let displacement = fields.get("displacement").and_then(|v| v.as_str()).unwrap_or("");
    let place = fields.get("place").and_then(|v| v.as_str()).unwrap_or("");
    let note = fields.get("note").and_then(|v| v.as_str()).unwrap_or("");
    let scenario_text = if scenario.trim().is_empty() { displacement.to_string() } else { scenario.to_string() };
    let mut seen = fields.clone();
    if let Some(obj) = seen.as_object_mut() {
        obj.insert("scenario".into(), json!(scenario_text));
    }
    let (filled, missing) = labels(
        &seen,
        &[
            ("sku", "产品"),
            ("qty", "数量"),
            ("scenario", "车型 / 排量"),
            ("place", "交付地"),
        ],
    );
    json!({
        "sku": sku,
        "productName": product_name(sku),
        "qty": qty,
        "scenario": scenario_text,
        "displacement": displacement,
        "place": place,
        "note": note,
        "filled": filled,
        "missing": missing,
    })
}

fn work_order_draft(bills: &[Value], fields: &Value) -> Value {
    let sku = fields.get("sku").and_then(|v| v.as_str()).unwrap_or("");
    let bill_id = fields.get("billId").and_then(|v| v.as_str()).unwrap_or("");
    let bill = bills
        .iter()
        .find(|b| b.get("id").and_then(|v| v.as_str()) == Some(bill_id));
    let bill_label = bill
        .map(|b| {
            format!(
                "{} · {}",
                b.get("id").and_then(|v| v.as_str()).unwrap_or(""),
                b.get("productName").and_then(|v| v.as_str()).unwrap_or("")
            )
        })
        .unwrap_or_default();
    let mut draft = json!({
        "billId": bill_id,
        "billLabel": bill_label,
        "sku": sku,
        "productName": product_name(sku),
        "symptom": fields.get("symptom").and_then(|v| v.as_str()).unwrap_or(""),
        "urgency": fields.get("urgency").and_then(|v| v.as_str()).unwrap_or("普通"),
        "address": fields.get("address").and_then(|v| v.as_str()).unwrap_or(""),
        "expectTime": fields.get("expectTime").and_then(|v| v.as_str()).unwrap_or(""),
        "remark": fields.get("remark").and_then(|v| v.as_str()).unwrap_or(""),
    });
    let (filled, missing) = labels(
        fields,
        &[("billId", "关联订单"), ("symptom", "故障现象")],
    );
    if let Some(obj) = draft.as_object_mut() {
        obj.insert("filled".into(), json!(filled));
        obj.insert("missing".into(), json!(missing));
    }
    draft
}

/* ------------------------------------------------------------ 分析入口 */

fn customer_id_of(customer: &Value) -> &str {
    customer.get("id").and_then(|v| v.as_str()).unwrap_or("")
}

fn general_analysis() -> Value {
    json!({"intent": "general", "cacheHit": false, "source": "rules"})
}

/// 客户一句话 → 需求分析结果（含缓存命中标记与工具草稿）。
pub fn analyze(
    cache: &Mutex<DemandCache>,
    provider: Option<&ProviderConfig>,
    customer: &Value,
    bills: &[Value],
    message: &str,
) -> Value {
    let text = message.trim();
    let key = normalize(text);
    if key.is_empty() {
        return general_analysis();
    }
    let customer_id = customer_id_of(customer);
    if let Some(mut hit) = cache
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .lookup(customer_id, &key)
    {
        hit["cacheHit"] = json!(true);
        hit["source"] = json!("cache");
        if let Some(tool) = hit.get_mut("tool").and_then(|t| t.as_object_mut()) {
            tool.insert("cached".into(), json!(true));
        }
        return hit;
    }
    let started = Instant::now();
    // 规则只做兜底：真实客户不会按关键词说话，先让模型读懂再下结论。
    let mut intent = detect(text);
    let mut fields = rules_fields(intent, text);
    let mut ai_used = false;
    let mut triaged = false;
    if let Some(cfg) = provider {
        if !crate::customer_gate::is_greeting(text) && !is_followup(text) {
            match ai_triage(cfg, text, customer, bills) {
                Some((picked, ai_fields)) => {
                    triaged = true;
                    intent = match picked.as_str() {
                        "order" => "order",
                        "work_order" => "work_order",
                        "off_topic" => "off_topic",
                        _ => "general",
                    };
                    if intent == "order" || intent == "work_order" {
                        let mut merged = rules_fields(intent, text);
                        merge_fields(&mut merged, &ai_fields, intent);
                        fields = merged;
                        ai_used = true;
                    }
                }
                None => {
                    // 模型没调通：退回规则结果
                }
            }
        }
    }
    if intent == "off_topic" {
        // 与工作内容无关：不进缓存、不调客服模型、不落话题历史，直接丢弃。
        let ms = (started.elapsed().as_secs_f64() * 1000.0).round() as i64;
        return json!({"intent": "off_topic", "cacheHit": false, "source": "ai", "triaged": true, "discarded": true, "ms": ms});
    }
    if intent == "general" {
        if triaged {
            let analysis = json!({"intent": "general", "cacheHit": false, "source": "ai", "triaged": true});
            cache
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .store(customer_id, &key, &analysis);
            return analysis;
        }
        return general_analysis();
    }
    let (tool_id, tool_name, draft) = if intent == "work_order" {
        let bill_id = resolve_bill(bills, &fields);
        if let Some(obj) = fields.as_object_mut() {
            obj.insert("billId".into(), json!(bill_id));
        }
        (
            "work_orders.draft",
            "工单工具 · 预填报修草稿",
            work_order_draft(bills, &fields),
        )
    } else {
        ("orders.draft", "订单工具 · 预填订单草稿", order_draft(&fields))
    };
    let ms = (started.elapsed().as_secs_f64() * 1000.0 * 10.0).round() / 10.0;
    let tool = json!({
        "id": tool_id,
        "name": tool_name,
        "ok": true,
        "ms": ms,
        "cached": false,
        "body": draft,
    });
    let analysis = json!({
        "intent": intent,
        "cacheHit": false,
        "source": if ai_used { "ai+rules" } else { "rules" },
        "ai": ai_used,
        "tool": tool,
        "draft": draft,
    });
    cache
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .store(customer_id, &key, &analysis);
    analysis
}

/// 给客服模型的补充说明：已预填了什么、还缺什么。
pub fn prompt_note(analysis: &Value) -> String {
    let intent = analysis.get("intent").and_then(|v| v.as_str()).unwrap_or("general");
    let Some(draft) = analysis.get("draft") else {
        return String::new();
    };
    let list = |key: &str| {
        draft
            .get(key)
            .and_then(|v| v.as_array())
            .map(|arr| {
                arr.iter()
                    .filter_map(|x| x.as_str())
                    .collect::<Vec<_>>()
                    .join("、")
            })
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| "无".to_string())
    };
    let filled = list("filled");
    let missing = list("missing");
    match intent {
        "order" => format!(
            "客户这句话被识别为订单需求，订单工具已按需求预填草稿（已填：{filled}；还缺：{missing}），订单表单会同时弹出让客户核对补充。回复时用一两句确认已填的需求信息，提醒客户在弹窗里补充后提交；联系人、电话、地址由表单和浏览器自动填充，不要在对话里追问；不要报价格、交期，不要自己编缺失字段。"
        ),
        "work_order" => format!(
            "客户这句话被识别为报修/工单需求，工单工具已预填草稿（已填：{filled}；还缺：{missing}），报修表单会同时弹出让客户核对补充。回复时先用「故障现象-初判-处理」简短说明，提醒客户在弹窗里补充后提交；联系人、电话由表单和浏览器自动填充，不要在对话里追问；不要承诺一定修好或响应时限。"
        ),
        _ => String::new(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn customer() -> Value {
        json!({"id": "cf_demo", "company": "东岭工程机械", "contact": "陈经理", "phone": "13500004471", "address": ""})
    }

    fn bills() -> Vec<Value> {
        vec![
            json!({"id": "b20261126102000", "productName": "箱式 / 侧抽", "sku": "EGP-BOX", "status": "aftersales", "statusLabel": "售后中"}),
            json!({"id": "b20261008093000", "productName": "筒式集成（直筒）", "sku": "EGP-INLINE", "status": "done", "statusLabel": "已完成"}),
            json!({"id": "P20261216232619", "productName": "U 型集成", "sku": "EGP-U", "status": "unpaid", "statusLabel": "待付款"}),
        ]
    }

    #[test]
    fn detects_orders_work_orders_and_general() {
        assert_eq!(detect("我要订 20 套 10L 箱式侧抽，送到河北石家庄"), "order");
        assert_eq!(detect("再采购 5 台 U 型集成"), "order");
        assert_eq!(detect("我要买东西"), "order");
        assert_eq!(detect("来 10 套 10L 的"), "order");
        assert_eq!(detect("矿卡用的那种 6 套，发到唐山"), "order");
        assert_eq!(detect("侧抽堵了，再生灯常亮，麻烦安排人来看看"), "work_order");
        assert_eq!(detect("我想报修一下，设备亮故障灯了"), "work_order");
        assert_eq!(detect("我这批 10L 箱式侧抽什么时候能到？"), "general");
        assert_eq!(detect("订单进度到哪了"), "general");
        assert_eq!(detect("DPF 再生失败怎么处理"), "general");
        assert_eq!(detect("清灰周期多久"), "general");
        assert_eq!(detect("质保多久，售后找谁"), "general");
        assert_eq!(detect("订单跟进：已提交订单 P20261216232619，箱式 / 侧抽 10 套。"), "general");
        assert_eq!(detect("你好"), "general");
    }

    #[test]
    fn triage_maps_off_topic_and_unknown_to_the_right_intent() {
        assert_eq!(triage_intent("order"), "order");
        assert_eq!(triage_intent(" Work_Order "), "work_order");
        assert_eq!(triage_intent("off_topic"), "off_topic");
        assert_eq!(triage_intent("OFF_TOPIC"), "off_topic");
        assert_eq!(triage_intent("general"), "general");
        assert_eq!(triage_intent("chat"), "general");
        assert_eq!(triage_intent(""), "general");
    }

    #[test]
    fn flags_messages_worth_an_ai_triage() {
        assert!(plausible_intent("10L 箱式侧抽的清灰周期？"));
        assert!(plausible_intent("箱式侧抽适合什么工况"));
        assert!(plausible_intent("给我报个价"));
        assert!(!plausible_intent("你好"));
        assert!(!plausible_intent("订单跟进：已提交订单 P20261216232619"));
    }

    #[test]
    fn extracts_order_fields_without_customer_profile() {
        let qty = extract_qty("我要订 20 套 10L 箱式侧抽").unwrap();
        assert_eq!(qty, 20);
        assert_eq!(extract_qty("订五台"), Some(5));
        assert_eq!(extract_qty("10L 的箱式"), None);
        // 车队台数不是订货数：有「套」时以「套」为准
        assert_eq!(
            extract_qty("我们车队 12 台矿卡，其中 6 台是 10L 的车，想给这 6 台加装箱式侧抽后处理，6 套，尽快交货"),
            Some(6)
        );
        assert_eq!(extract_qty("车队 8 台车，先订 2 套试试"), Some(2));
        let fields = rules_fields("order", "我要订 20 套 10L 箱式侧抽，送到河北石家庄，联系电话 13800138000");
        assert_eq!(fields["sku"], "EGP-BOX");
        assert_eq!(fields["qty"], 20);
        assert_eq!(fields["displacement"], "10L");
        assert_eq!(fields["scenario"], "10L");
        assert_eq!(fields["place"], "河北石家庄");
        assert_eq!(fields.get("contact"), None);
        assert_eq!(fields.get("phone"), None);
        let with_vehicle = rules_fields("order", "矿卡 10L 箱式侧抽要 8 套，在 10L 矿卡上用");
        assert_eq!(with_vehicle["scenario"], "矿卡 · 10L");
        assert_eq!(with_vehicle["qty"], 8);
    }

    #[test]
    fn extracts_work_order_fields() {
        let text = "订单 b20261126102000 的侧抽堵了，再生灯常亮，麻烦尽快安排人上门";
        let fields = rules_fields("work_order", text);
        assert_eq!(fields["billId"], "b20261126102000");
        assert_eq!(fields["sku"], "EGP-BOX");
        assert_eq!(fields["urgency"], "紧急");
        assert!(fields["symptom"].as_str().unwrap().contains("侧抽堵了"));
        assert_eq!(fields.get("contact"), None);
    }

    #[test]
    fn analysis_caches_and_uses_tools() {
        let cache = Mutex::new(DemandCache::new());
        let first = analyze(&cache, None, &customer(), &bills(), "我要订 20 套 10L 箱式侧抽，送到河北石家庄");
        assert_eq!(first["intent"], "order");
        assert_eq!(first["cacheHit"], false);
        assert_eq!(first["source"], "rules");
        assert_eq!(first["tool"]["id"], "orders.draft");
        assert_eq!(first["draft"]["sku"], "EGP-BOX");
        assert_eq!(first["draft"]["qty"], 20);
        assert_eq!(first["draft"]["place"], "河北石家庄");
        assert_eq!(first["draft"]["scenario"], "10L");
        assert_eq!(first["draft"]["missing"], json!([]));
        assert_eq!(first["draft"].get("price"), None);
        assert_eq!(first["draft"].get("contact"), None);
        assert_eq!(first["draft"].get("phone"), None);

        let second = analyze(&cache, None, &customer(), &bills(), "我要订 20 套 10L 箱式侧抽，送到河北石家庄");
        assert_eq!(second["cacheHit"], true);
        assert_eq!(second["source"], "cache");
        assert_eq!(second["tool"]["cached"], true);
        assert_eq!(second["draft"]["qty"], 20);
        assert_eq!(second["draft"].get("contact"), None);

        let bare = analyze(&cache, None, &customer(), &bills(), "我要买东西");
        assert_eq!(bare["intent"], "order");
        assert_eq!(bare["draft"]["missing"], json!(["产品", "数量", "车型 / 排量", "交付地"]));

        let other = analyze(&cache, None, &customer(), &bills(), "侧抽堵了，再生灯常亮，麻烦安排人来看看");
        assert_eq!(other["intent"], "work_order");
        assert_eq!(other["tool"]["id"], "work_orders.draft");
        assert_eq!(other["draft"]["sku"], "EGP-BOX");
        assert_eq!(other["draft"]["billId"], "b20261126102000");
        assert_eq!(other["draft"]["urgency"], "普通");
        assert_eq!(other["cacheHit"], false);
        assert_eq!(other["draft"].get("contact"), None);

        let general = analyze(&cache, None, &customer(), &bills(), "清灰周期多久");
        assert_eq!(general["intent"], "general");
    }

    #[test]
    fn work_order_picks_bill_by_id_or_single_candidate() {
        let fields = json!({"billId": ""});
        assert_eq!(resolve_bill(&bills(), &fields), "");
        let one = vec![json!({"id": "P20261216232858", "sku": "EGP-U"})];
        assert_eq!(resolve_bill(&one, &fields), "P20261216232858");
        let fields = json!({"billId": "b20261008093000"});
        assert_eq!(resolve_bill(&bills(), &fields), "b20261008093000");
        let key_only = json!({"billId": "20261126102000"});
        assert_eq!(resolve_bill(&bills(), &key_only), "b20261126102000");
        let unknown = json!({"billId": "b99999999999999"});
        assert_eq!(resolve_bill(&bills(), &unknown), "");
    }

    #[test]
    fn prompt_note_mentions_missing_fields() {
        let cache = Mutex::new(DemandCache::new());
        let analysis = analyze(&cache, None, &customer(), &bills(), "我要订 20 套 箱式侧抽，送到河北石家庄");
        let note = prompt_note(&analysis);
        assert!(note.contains("订单工具已按需求预填草稿"));
        assert!(note.contains("还缺：车型 / 排量"));
        assert!(note.contains("不要报价格"));
        assert!(note.contains("浏览器自动填充"));
        assert_eq!(prompt_note(&json!({"intent": "general"})), "");
        let work = analyze(&cache, None, &customer(), &bills(), "侧抽堵了，再生灯常亮");
        assert!(prompt_note(&work).contains("工单工具已预填草稿"));
    }
}

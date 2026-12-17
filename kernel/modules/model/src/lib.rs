//! 领域模型（module: model）
//!
//! 这里只有「口径」：订单/审批/流程/消息的类型、真实参数（LIMITS / RETRY）、
//! 部门花名册与演示目录数据，以及金额、编号、时间的格式化。
//! 没有业务判断，也没有副作用——判断在 `flow` / `brain`，状态在 `state`。
//!
//! 数据文件 `data/agents.json` 由网页工程（web/src/data）导出，保证两端同一份口径。

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::OnceLock;
use std::time::{SystemTime, UNIX_EPOCH};

/* ------------------------------------------------------------------ 状态 */

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq, Hash)]
#[serde(rename_all = "lowercase")]
pub enum OrderStatus {
    Unpaid,
    Making,
    Ready,
    Aftersales,
    Done,
}

impl OrderStatus {
    pub const ALL: [OrderStatus; 5] = [
        OrderStatus::Unpaid,
        OrderStatus::Making,
        OrderStatus::Ready,
        OrderStatus::Aftersales,
        OrderStatus::Done,
    ];

    pub fn as_str(self) -> &'static str {
        match self {
            OrderStatus::Unpaid => "unpaid",
            OrderStatus::Making => "making",
            OrderStatus::Ready => "ready",
            OrderStatus::Aftersales => "aftersales",
            OrderStatus::Done => "done",
        }
    }
}

pub struct StatusMeta {
    pub id: OrderStatus,
    pub name: &'static str,
    pub short: &'static str,
    pub desc: &'static str,
    pub tone: &'static str,
}

pub const STATUSES: [StatusMeta; 5] = [
    StatusMeta {
        id: OrderStatus::Unpaid,
        name: "待支付",
        short: "待支付",
        desc: "订单已建，等待定金或全款",
        tone: "amber",
    },
    StatusMeta {
        id: OrderStatus::Making,
        name: "制造中",
        short: "制造中",
        desc: "采购齐套、试制与量产排程",
        tone: "blue",
    },
    StatusMeta {
        id: OrderStatus::Ready,
        name: "待交付",
        short: "待交付",
        desc: "已下线质检，等待发运与签收",
        tone: "violet",
    },
    StatusMeta {
        id: OrderStatus::Aftersales,
        name: "售后中",
        short: "售后中",
        desc: "已签收，处理质保、维修与备件",
        tone: "red",
    },
    StatusMeta {
        id: OrderStatus::Done,
        name: "完成交付",
        short: "完成交付",
        desc: "签收完成，售后已关闭",
        tone: "green",
    },
];

pub fn status_meta(id: OrderStatus) -> &'static StatusMeta {
    STATUSES
        .iter()
        .find(|s| s.id == id)
        .expect("STATUSES 必须覆盖全部 OrderStatus")
}

/* ---------------------------------------------------------------- 审批 */

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq, Hash)]
#[serde(rename_all = "lowercase")]
pub enum ApprovalType {
    Credit,
    Po,
    Release,
    Ship,
}

impl ApprovalType {
    pub fn as_str(self) -> &'static str {
        match self {
            ApprovalType::Credit => "credit",
            ApprovalType::Po => "po",
            ApprovalType::Release => "release",
            ApprovalType::Ship => "ship",
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            ApprovalType::Credit => "信用复核",
            ApprovalType::Po => "采购付款",
            ApprovalType::Release => "转段放行",
            ApprovalType::Ship => "发货放行",
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum PermissionMode {
    Always,
    Ask,
    Never,
}

impl PermissionMode {
    pub fn label(self) -> &'static str {
        match self {
            PermissionMode::Always => "始终允许",
            PermissionMode::Ask => "每次询问",
            PermissionMode::Never => "从不允许",
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Policy {
    pub credit: PermissionMode,
    pub po: PermissionMode,
    pub release: PermissionMode,
    pub ship: PermissionMode,
}

impl Policy {
    pub fn get(&self, kind: ApprovalType) -> PermissionMode {
        match kind {
            ApprovalType::Credit => self.credit,
            ApprovalType::Po => self.po,
            ApprovalType::Release => self.release,
            ApprovalType::Ship => self.ship,
        }
    }

    pub fn set(&mut self, kind: ApprovalType, mode: PermissionMode) {
        match kind {
            ApprovalType::Credit => self.credit = mode,
            ApprovalType::Po => self.po = mode,
            ApprovalType::Release => self.release = mode,
            ApprovalType::Ship => self.ship = mode,
        }
    }
}

/* ---------------------------------------------------------------- 流程 */

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct FlowStage {
    pub id: String,
    pub name: String,
    pub desc: String,
    pub owner: String,
    pub status: OrderStatus,
    pub approval: bool,
    pub topic: String,
}

/* ---------------------------------------------------------------- 订单 */

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct OrderEvent {
    pub at: i64,
    pub title: String,
    pub by: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub note: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub status: Option<OrderStatus>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Shipment {
    pub carrier: String,
    pub no: String,
    pub status: String,
    pub eta: String,
    pub at: i64,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Doc {
    pub name: String,
    pub kind: String,
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum OrderSource {
    Portal,
    Workspace,
}

impl OrderSource {
    pub fn as_str(self) -> &'static str {
        match self {
            OrderSource::Portal => "portal",
            OrderSource::Workspace => "workspace",
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Order {
    pub id: String,
    pub customer: String,
    pub customer_id: String,
    pub contact: String,
    pub phone: String,
    pub product: String,
    pub product_name: String,
    pub qty: i64,
    pub amount: i64,
    pub unit_price: i64,
    pub scenario: String,
    pub displacement: String,
    pub status: OrderStatus,
    pub stage_id: String,
    pub progress: i64,
    pub created_at: i64,
    pub due_at: i64,
    pub owner: String,
    /// 接单人：接受 / 创建这张订单的员工姓名；客户自助建单时为空，员工首次处理时写入。
    #[serde(default)]
    pub accepted_by: String,
    /// 服务人：最近一次为这张订单提供服务的员工姓名。
    #[serde(default)]
    pub served_by: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub risk: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub paid_at: Option<i64>,
    pub source: OrderSource,
    pub events: Vec<OrderEvent>,
    pub shipments: Vec<Shipment>,
    pub docs: Vec<Doc>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Approval {
    pub id: String,
    pub order_id: String,
    pub title: String,
    #[serde(rename = "type")]
    pub kind: ApprovalType,
    pub amount: Option<i64>,
    pub requester: String,
    pub need: String,
    pub basis: Vec<String>,
    pub status: ApprovalStatus,
    pub at: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub decided_at: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub note: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub stage_id: Option<String>,
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum ApprovalStatus {
    Pending,
    Approved,
    Rejected,
}

/* ---------------------------------------------------------------- 消息 */

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct A2AEvent {
    pub id: String,
    pub at: i64,
    pub from: String,
    pub to: String,
    pub topic: String,
    pub order_id: String,
    pub summary: String,
    pub status: EventStatus,
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum EventStatus {
    Delivered,
    Waiting,
    Done,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct LabeledRow {
    pub label: String,
    pub value: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct KvRow {
    pub k: String,
    pub v: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum MessageCard {
    Quote {
        rows: Vec<LabeledRow>,
    },
    Table {
        head: Vec<String>,
        rows: Vec<Vec<String>>,
    },
    #[serde(rename_all = "camelCase")]
    Order {
        order_id: String,
        rows: Vec<KvRow>,
    },
    #[serde(rename_all = "camelCase")]
    Approval {
        approval_id: String,
        title: String,
        amount: String,
        need: String,
    },
}

impl MessageCard {
    pub fn table(head: &[&str], rows: Vec<Vec<String>>) -> Self {
        MessageCard::Table {
            head: head.iter().map(|s| s.to_string()).collect(),
            rows,
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Handoff {
    pub from: String,
    pub to: String,
    pub topic: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub order_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub summary: Option<String>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Message {
    pub id: String,
    pub agent_id: String,
    pub role: MessageRole,
    pub at: i64,
    pub text: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub chips: Option<Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub handoff: Option<Handoff>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub approval_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub order_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub card: Option<MessageCard>,
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum MessageRole {
    Agent,
    Staff,
    Customer,
    System,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct CustomAgent {
    pub id: String,
    pub name: String,
    pub role: String,
    pub purpose: String,
    pub initial: String,
    pub color: String,
    pub soft: String,
    pub created_at: i64,
    pub enabled: bool,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(tag = "kind", rename_all = "kebab-case")]
pub enum PortalCard {
    OrderForm,
    #[serde(rename_all = "camelCase")]
    OrderOk {
        order_id: String,
    },
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct PortalMessage {
    pub id: String,
    pub at: i64,
    pub role: PortalRole,
    pub channel: Channel,
    pub text: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub order_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub card: Option<PortalCard>,
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum PortalRole {
    Customer,
    Agent,
    Staff,
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Channel {
    Sales,
    After,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Session {
    pub role: SessionRole,
    pub id: String,
    pub name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub company: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub title: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub contact: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub phone: Option<String>,
    pub at: i64,
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum SessionRole {
    Employee,
    Customer,
}

/* ---------------------------------------------------------------- 总状态 */

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct AppState {
    pub v: u32,
    pub orders: Vec<Order>,
    pub approvals: Vec<Approval>,
    pub events: Vec<A2AEvent>,
    pub messages: HashMap<String, Vec<Message>>,
    pub portal: HashMap<String, Vec<PortalMessage>>,
    pub custom: Vec<CustomAgent>,
    pub flow: Vec<FlowStage>,
    pub policy: Policy,
    pub created_at: i64,
}

impl AppState {
    pub fn order(&self, id: &str) -> Option<&Order> {
        self.orders.iter().find(|o| o.id.eq_ignore_ascii_case(id))
    }

    pub fn order_mut(&mut self, id: &str) -> Option<&mut Order> {
        self.orders.iter_mut().find(|o| o.id == id)
    }

    pub fn approval(&self, id: &str) -> Option<&Approval> {
        self.approvals.iter().find(|a| a.id == id)
    }

    pub fn stage(&self, id: &str) -> Option<&FlowStage> {
        self.flow.iter().find(|s| s.id == id)
    }
}

/* ---------------------------------------------------------------- 花名册 */

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Skill {
    pub name: String,
    pub desc: String,
    pub calls: u32,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct DataSet {
    pub name: String,
    pub desc: String,
    pub rows: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Action {
    pub name: String,
    pub method: String,
    pub path: String,
    pub desc: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Agent {
    pub id: String,
    pub name: String,
    pub short: String,
    pub role: String,
    pub dept: String,
    pub color: String,
    pub soft: String,
    pub initial: String,
    pub tagline: String,
    pub purpose: String,
    pub model: String,
    pub rules: Vec<String>,
    pub skills: Vec<Skill>,
    pub datasets: Vec<DataSet>,
    pub handoff_to: Vec<String>,
    pub topics: Vec<String>,
    pub sla: String,
    pub actions: Vec<Action>,
    pub sample: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Product {
    pub sku: String,
    pub name: String,
    pub alias: String,
    pub price: i64,
    pub summary: String,
    pub fit: String,
    pub tags: Vec<String>,
    pub pros: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ModuleDoc {
    pub code: String,
    pub name: String,
    pub desc: String,
}

#[derive(Deserialize)]
struct RosterFile {
    #[serde(rename = "AGENTS")]
    agents: Vec<Agent>,
    #[serde(rename = "DEFAULT_FLOW")]
    default_flow: Vec<FlowStage>,
    #[serde(rename = "HANDLE")]
    handle: HashMap<String, String>,
    #[serde(rename = "PRODUCTS")]
    products: Vec<Product>,
    #[serde(rename = "MODULES")]
    modules: Vec<ModuleDoc>,
}

fn roster() -> &'static RosterFile {
    static ROSTER: OnceLock<RosterFile> = OnceLock::new();
    ROSTER.get_or_init(|| {
        serde_json::from_str(include_str!("../data/agents.json"))
            .expect("model/data/agents.json 必须是网页工程导出的合法 JSON")
    })
}

pub fn agents() -> &'static [Agent] {
    &roster().agents
}

pub fn agent_by_id(id: &str) -> Option<&'static Agent> {
    agents().iter().find(|a| a.id == id)
}

pub fn default_flow() -> &'static [FlowStage] {
    &roster().default_flow
}

pub fn products() -> &'static [Product] {
    &roster().products
}

pub fn module_docs() -> &'static [ModuleDoc] {
    &roster().modules
}

pub fn handle_of(id: &str) -> Option<&'static str> {
    roster().handle.get(id).map(|s| s.as_str())
}

/// 部门或自定义 Agent 的展示信息（对应网页 store.ts 的 `people.agent`）。
#[derive(Clone, Debug)]
pub struct Person {
    pub id: String,
    pub name: String,
    pub short: String,
    pub color: String,
    pub soft: String,
    pub initial: String,
    pub role: String,
}

pub fn person(state: &AppState, id: &str) -> Person {
    if let Some(a) = agent_by_id(id) {
        return Person {
            id: a.id.clone(),
            name: a.name.clone(),
            short: a.short.clone(),
            color: a.color.clone(),
            soft: a.soft.clone(),
            initial: a.initial.clone(),
            role: a.role.clone(),
        };
    }
    if let Some(c) = state.custom.iter().find(|c| c.id == id) {
        return Person {
            id: c.id.clone(),
            name: c.name.clone(),
            short: c.name.clone(),
            color: c.color.clone(),
            soft: c.soft.clone(),
            initial: c.initial.clone(),
            role: c.role.clone(),
        };
    }
    Person {
        id: id.to_string(),
        name: id.to_string(),
        short: id.to_string(),
        color: "#59616a".into(),
        soft: "#eef0f1".into(),
        initial: "·".into(),
        role: "未分配".into(),
    }
}

pub fn person_list(state: &AppState) -> Vec<Person> {
    let mut out: Vec<Person> = agents().iter().map(|a| person(state, &a.id)).collect();
    out.extend(
        state
            .custom
            .iter()
            .filter(|c| c.enabled)
            .map(|c| person(state, &c.id)),
    );
    out
}

/* ------------------------------------------------------- 真实参数（原版） */

/// 原版 Grok Bot 0.78.5 的真实上限，出处见 docs/MECHANICS.md。
pub struct Limits {
    pub label_max_length: usize,
    pub secret_name_max_length: usize,
    pub secret_value_max_kib: usize,
    pub auto_review_max_entries: usize,
    pub binding_code_length: usize,
    pub read_file_max_bytes: usize,
    pub edit_file_max_chars: usize,
}

pub const LIMITS: Limits = Limits {
    label_max_length: 100,
    secret_name_max_length: 128,
    secret_value_max_kib: 4,
    auto_review_max_entries: 20,
    binding_code_length: 6,
    read_file_max_bytes: 2_000_000,
    edit_file_max_chars: 150_000,
};

pub struct Retry {
    pub max_retries: u32,
    pub base_delay_ms: u64,
    pub factor: u64,
    pub max_delay_ms: u64,
    pub retry_on: [u16; 5],
}

pub const RETRY: Retry = Retry {
    max_retries: 5,
    base_delay_ms: 500,
    factor: 2,
    max_delay_ms: 30_000,
    retry_on: [429, 500, 502, 503, 504],
};

pub const ALLOW_SCOPE_NOTE: &str =
    "「允许」只在本轮剩余时间内对这类请求生效，不只是这一条；「始终允许」从现在起一直生效，直到在设置里改回「每次询问」。";

/// 第 attempt 次重试（从 1 起）前的等待毫秒数：min(500 * 2^(n-1), 30000)。
pub fn retry_delay_ms(attempt: u32) -> u64 {
    let exp = attempt.saturating_sub(1).min(16);
    (RETRY.base_delay_ms * RETRY.factor.pow(exp)).min(RETRY.max_delay_ms)
}

pub fn should_retry_status(status: u16) -> bool {
    RETRY.retry_on.contains(&status)
}

/* ---------------------------------------------------------------- 格式化 */

fn group_digits(value: i64) -> String {
    let neg = value < 0;
    let digits = value.unsigned_abs().to_string();
    let mut out = String::with_capacity(digits.len() + digits.len() / 3 + 1);
    for (i, ch) in digits.chars().enumerate() {
        if i > 0 && (digits.len() - i) % 3 == 0 {
            out.push(',');
        }
        out.push(ch);
    }
    if neg {
        format!("-{out}")
    } else {
        out
    }
}

/// 与网页 `money()` 同口径：四舍五入到元，千分位，前缀 ¥。
pub fn money(n: i64) -> String {
    format!("¥{}", group_digits(n))
}

pub fn number(n: i64) -> String {
    group_digits(n)
}

/// UTC+8 的 YYYYMMDDHHMMSS，与网页 `idNow()` 的本地时间口径一致（业务在中国区）。
pub fn id_now(prefix: &str) -> String {
    let ms = now_ms();
    let secs = ms.div_euclid(1000) + 8 * 3600;
    let days = secs.div_euclid(86_400);
    let rem = secs.rem_euclid(86_400);
    let (y, m, d) = civil_from_days(days);
    format!(
        "{}{:04}{:02}{:02}{:02}{:02}{:02}",
        prefix,
        y,
        m,
        d,
        rem / 3600,
        (rem % 3600) / 60,
        rem % 60
    )
}

const B36: &[u8; 36] = b"0123456789abcdefghijklmnopqrstuvwxyz";

fn base36(mut n: u64, min_width: usize) -> String {
    let mut buf = vec![b'0'; min_width.max(1)];
    let mut i = buf.len();
    loop {
        i -= 1;
        buf[i] = B36[(n % 36) as usize];
        n /= 36;
        if n == 0 || i == 0 {
            break;
        }
    }
    String::from_utf8(buf[i..].to_vec()).unwrap_or_default()
}

/// 唯一标识：前缀 + 计数器 + 毫秒低位，不依赖随机数，重启后也不会撞车。
pub fn uid(prefix: &str) -> String {
    static SEQ: AtomicU64 = AtomicU64::new(0x5f3a1);
    let seq = SEQ.fetch_add(1, Ordering::Relaxed);
    format!(
        "{}{}{}",
        prefix,
        base36(seq, 6),
        base36(now_ms() as u64 & 0xFFFF, 3)
    )
}

pub fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

/// Howard Hinnant 的 civil_from_days：把 1970-01-01 起的天数换成 (年, 月, 日)。
pub fn civil_from_days(days: i64) -> (i64, u32, u32) {
    let z = days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let m = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
    (if m <= 2 { y + 1 } else { y }, m, d)
}

/// ISO-8601 UTC（毫秒精度），对应网页 `new Date(ms).toISOString()`。
pub fn iso8601(ms: i64) -> String {
    let secs = ms.div_euclid(1000);
    let millis = ms.rem_euclid(1000);
    let days = secs.div_euclid(86_400);
    let rem = secs.rem_euclid(86_400);
    let (y, m, d) = civil_from_days(days);
    format!(
        "{:04}-{:02}-{:02}T{:02}:{:02}:{:02}.{:03}Z",
        y,
        m,
        d,
        rem / 3600,
        (rem % 3600) / 60,
        rem % 60,
        millis
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn roster_is_exported_from_web() {
        assert_eq!(agents().len(), 8);
        assert!(agent_by_id("tech").is_some(), "技术部门必须在花名册里");
        assert!(agent_by_id("warehouse").is_some());
        assert!(agent_by_id("hr").is_some());
        assert!(agent_by_id("quality").is_none(), "质量不再单列工作台");
        assert!(agent_by_id("rd").is_none(), "研发已并入技术部门");
        assert_eq!(default_flow().len(), 9);
        assert_eq!(products().len(), 3);
        let cs = agent_by_id("cs").expect("客服必须在花名册里");
        assert_eq!(cs.id, "cs");
        assert_eq!(handle_of("procurement"), Some("buy@qingpai.demo"));
        assert_eq!(handle_of("tech"), Some("tech@qingpai.demo"));
    }

    #[test]
    fn money_matches_web_format() {
        assert_eq!(money(1284000), "¥1,284,000");
        assert_eq!(money(0), "¥0");
        assert_eq!(money(22400), "¥22,400");
        assert_eq!(number(268800), "268,800");
    }

    #[test]
    fn retry_backoff_follows_original() {
        assert_eq!(retry_delay_ms(1), 500);
        assert_eq!(retry_delay_ms(2), 1000);
        assert_eq!(retry_delay_ms(3), 2000);
        assert_eq!(retry_delay_ms(99), 30_000);
        assert!(should_retry_status(503));
        assert!(!should_retry_status(404));
        assert_eq!(LIMITS.secret_value_max_kib * 1024, 4096);
        assert_eq!(LIMITS.edit_file_max_chars, 150_000);
    }

    #[test]
    fn ids_are_shaped_like_the_web() {
        let id = id_now("P");
        assert_eq!(id.len(), 15, "P + 14 位数字：{id}");
        assert!(id.starts_with('P'));
        assert!(id[1..].chars().all(|c| c.is_ascii_digit()));
        let a = uid("a");
        let b = uid("a");
        assert_ne!(a, b);
        assert!(a.starts_with('a'));
    }

    #[test]
    fn iso8601_is_utc_with_millis() {
        assert_eq!(iso8601(0), "1970-01-01T00:00:00.000Z");
        assert_eq!(iso8601(1_763_000_000_000), "2025-11-13T02:13:20.000Z");
    }

    #[test]
    fn status_meta_covers_all() {
        for s in OrderStatus::ALL {
            assert!(!status_meta(s).name.is_empty());
        }
    }
}

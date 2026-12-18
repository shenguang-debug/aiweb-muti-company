//! AI Agent 工作台（module: studio）
//!
//! 三块配置 + 一种运行时：
//! - **Agent 配置**：职能、模型、系统提示词、规则（rule）、技能（skill）
//! - **工作流配置**：步骤顺序、每步的负责 Agent、工作内容、输入输出、审批、SLA，
//!   以及 `sql` 步骤（让 Agent 把结果写进 SQL 项目）
//! - **SQL 项目**：用途说明、DDL、表/字段说明、控制台、审计
//! - **运行器**：按步骤顺序执行；审批步骤暂停；SQL 步骤真实写入 SQLite
//!
//! 文档落在 `var/studio.json`，库落在 `var/sql/<项目>.db`。

pub mod optimize;
pub mod provider;
pub mod schema;
pub mod secrets;
pub mod sql;
pub mod tools;
pub mod vector;

use argon2::password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString};
use argon2::{Algorithm, Argon2, Params, Version};
use ma_model::{now_ms, uid};
use sha2::{Digest, Sha256};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::{Path, PathBuf};

pub use sql::{AuditEntry, ColumnInfo, QueryResult, SqlEngine, TableInfo};
pub use vector::VectorStore;

/* ------------------------------------------------------------------ 类型 */

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Studio {
    pub agents: Vec<AgentSpec>,
    pub workflows: Vec<Workflow>,
    pub sql_projects: Vec<SqlProject>,
    pub runs: Vec<RunRecord>,
    pub settings: Settings,
    pub customers: Vec<CustomerFolder>,
    pub knowledge: Vec<KnowledgeBase>,
    pub updated_at: i64,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Workbench {
    pub template: String,
    pub layout: String,
    pub modules: Vec<String>,
    pub file_plugin: String,
    pub preview_types: Vec<String>,
    pub custom_extensions: Vec<String>,
    pub theme: String,
    pub generated_by: String,
}

pub fn preset_workbench(agent_id: &str) -> Workbench {
    let (template, layout, modules, file_plugin, preview_types, theme) = match agent_id {
        "cs" => ("cs-service", "three-pane", vec!["files", "editor", "chat", "orders", "knowledge"], "builtin", vec!["txt", "md", "pdf", "png", "jpg", "csv"], "light"),
        "finance" => ("finance-desk", "split", vec!["files", "editor", "sql", "orders", "chat"], "office", vec!["xlsx", "csv", "pdf", "docx"], "light"),
        "procurement" => ("supply-desk", "three-pane", vec!["files", "editor", "sql", "orders", "chat"], "office", vec!["xlsx", "pdf", "docx", "png"], "light"),
        "manufacturing" => ("factory-floor", "editor-first", vec!["files", "editor", "chat", "sql", "orders"], "cad", vec!["pdf", "dwg", "step", "dxf", "png", "xlsx"], "dark"),
        "delivery" => ("delivery-board", "board-first", vec!["files", "orders", "chat", "map"], "builtin", vec!["pdf", "png", "jpg", "xlsx"], "light"),
        "tech" => ("tech-desk", "three-pane", vec!["files", "editor", "chat", "orders", "knowledge"], "cad", vec!["pdf", "dwg", "step", "dxf", "png", "xlsx", "md"], "light"),
        "warehouse" => ("warehouse-desk", "split", vec!["files", "editor", "chat", "orders", "sql"], "office", vec!["xlsx", "csv", "pdf", "png", "md"], "light"),
        "admin" => ("admin-console", "three-pane", vec!["files", "editor", "chat", "monitor", "sql"], "all", vec!["txt", "md", "pdf", "docx", "xlsx", "csv", "png", "jpg", "dwg", "step"], "dark"),
        _ => ("custom", "three-pane", vec!["files", "editor", "chat"], "builtin", vec!["txt", "md", "png", "pdf"], "light"),
    };
    Workbench {
        template: template.into(),
        layout: layout.into(),
        modules: modules.into_iter().map(String::from).collect(),
        file_plugin: file_plugin.into(),
        preview_types: preview_types.into_iter().map(String::from).collect(),
        custom_extensions: vec![],
        theme: theme.into(),
        generated_by: "preset".into(),
    }
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct AgentSpec {
    pub id: String,
    pub name: String,
    pub role: String,
    pub model: String,
    pub temperature: f64,
    pub system_prompt: String,
    pub enabled: bool,
    pub rules: Vec<Rule>,
    pub skills: Vec<Skill>,
    pub staff: Vec<Staff>,
    pub provider: ProviderConfig,
    pub context: ContextConfig,
    pub tools: Vec<ToolSpec>,
    pub workbench: Workbench,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Staff {
    pub id: String,
    pub name: String,
    pub account: String,
    pub phone: String,
    pub title: String,
    pub password_salt: String,
    pub password_hash: String,
    pub enabled: bool,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Rule {
    pub id: String,
    pub title: String,
    pub content: String,
    pub enabled: bool,
    pub tags: Vec<String>,
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum SkillKind {
    #[default]
    Prompt,
    Tool,
    Sql,
    Http,
    #[serde(other)]
    Other,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Skill {
    pub id: String,
    pub name: String,
    pub kind: SkillKind,
    pub config: String,
    pub enabled: bool,
}

impl Studio {
    pub fn post_staff(
        &mut self,
        staff_id: &str,
        next_title: &str,
        next_agent_id: &str,
    ) -> Result<(), String> {
        let from = self
            .agents
            .iter()
            .position(|a| a.staff.iter().any(|s| s.id == staff_id))
            .ok_or_else(|| "没有这个员工".to_string())?;
        let title = next_title.trim();
        let to_id = next_agent_id.trim();
        if to_id.is_empty() || self.agents[from].id == to_id {
            if title.is_empty() {
                return Ok(());
            }
            let staff = self.agents[from]
                .staff
                .iter_mut()
                .find(|s| s.id == staff_id)
                .ok_or_else(|| "没有这个员工".to_string())?;
            staff.title = title.to_string();
            return Ok(());
        }
        let to = self
            .agents
            .iter()
            .position(|a| a.id == to_id)
            .ok_or_else(|| format!("没有部门 {to_id}"))?;
        let pos = self.agents[from]
            .staff
            .iter()
            .position(|s| s.id == staff_id)
            .ok_or_else(|| "没有这个员工".to_string())?;
        let mut person = self.agents[from].staff.remove(pos);
        if !title.is_empty() {
            person.title = title.to_string();
        }
        self.agents[to].staff.push(person);
        Ok(())
    }

    pub fn disable_staff(&mut self, staff_id: &str) -> Result<(), String> {
        let staff = self
            .agents
            .iter_mut()
            .flat_map(|a| a.staff.iter_mut())
            .find(|s| s.id == staff_id)
            .ok_or_else(|| "没有这个员工".to_string())?;
        staff.enabled = false;
        Ok(())
    }
}

impl Skill {
    pub fn kind_label(&self) -> &'static str {
        match self.kind {
            SkillKind::Prompt => "提示词",
            SkillKind::Tool => "工具",
            SkillKind::Sql => "SQL",
            SkillKind::Http => "HTTP",
            SkillKind::Other => "其他",
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Workflow {
    pub id: String,
    pub name: String,
    pub description: String,
    pub trigger: String,
    pub enabled: bool,
    pub steps: Vec<Step>,
    pub updated_at: i64,
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum StepKind {
    #[default]
    Task,
    Approval,
    Auto,
    Handoff,
    Sql,
    #[serde(other)]
    Other,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Step {
    pub id: String,
    pub name: String,
    pub kind: StepKind,
    pub agent_id: String,
    /// 这一步具体做什么（工作内容）
    pub instructions: String,
    pub inputs: String,
    pub outputs: String,
    pub approval: bool,
    pub sla: String,
    pub enabled: bool,
    pub sql_project_id: String,
    pub sql: String,
    /// 交接给谁（agent id）；为空时取下一步骤的 agent
    pub handoff_to: String,
    /// A 必须提交的内容，一行一项：key|中文说明
    pub handoff_required: String,
    /// B 的接收标准，一行一条：key、key>0、key>=0、key=值、key~包含文本
    pub handoff_accept: String,
    /// 交接说明（为什么交、交完下一步做什么）
    pub handoff_note: String,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct SqlProject {
    pub id: String,
    pub name: String,
    pub purpose: String,
    pub dialect: String,
    pub ddl: String,
    pub notes: String,
    pub tables: Vec<TableNote>,
    pub updated_at: i64,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct TableNote {
    pub name: String,
    pub purpose: String,
    pub columns: Vec<ColumnNote>,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct ColumnNote {
    pub name: String,
    pub purpose: String,
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum RunStatus {
    #[default]
    Ok,
    Paused,
    Failed,
}

impl RunStatus {
    pub fn as_str(self) -> &'static str {
        match self {
            RunStatus::Ok => "ok",
            RunStatus::Paused => "paused",
            RunStatus::Failed => "failed",
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct StepResult {
    pub step_id: String,
    pub name: String,
    pub kind: StepKind,
    pub agent_id: String,
    pub status: String,
    pub detail: String,
    pub changes: usize,
    pub ms: f64,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct RunRecord {
    pub id: String,
    pub workflow_id: String,
    pub workflow_name: String,
    pub at: i64,
    pub status: RunStatus,
    pub steps: Vec<StepResult>,
    pub writes: usize,
    pub context: Value,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase", default)]
pub struct ProviderConfig {
    pub vendor: String,
    pub base_url: String,
    pub api_key: String,
    pub model: String,
    pub temperature: f64,
    pub max_tokens: u32,
    pub timeout_ms: u64,
}

impl Default for ProviderConfig {
    fn default() -> Self {
        ProviderConfig {
            vendor: "deepseek".into(),
            base_url: "https://api.deepseek.com/v1".into(),
            api_key: String::new(),
            model: "deepseek-chat".into(),
            temperature: 0.3,
            max_tokens: 1200,
            timeout_ms: 20_000,
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase", default)]
pub struct ContextConfig {
    /// 额外上下文（业务口径、术语表、联系人…），会拼进系统提示词
    pub instructions: String,
    /// 绑定哪些向量知识库
    pub knowledge_ids: Vec<String>,
    pub top_k: usize,
    pub max_chars: usize,
}

impl Default for ContextConfig {
    fn default() -> Self {
        ContextConfig {
            instructions: String::new(),
            knowledge_ids: vec![],
            top_k: 4,
            max_chars: 2400,
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase", default)]
pub struct ToolSpec {
    pub id: String,
    pub name: String,
    /// http / builtin
    pub kind: String,
    pub method: String,
    pub url: String,
    pub headers: String,
    pub body: String,
    pub timeout_ms: u64,
    pub cache_ttl_ms: u64,
    pub enabled: bool,
}

impl Default for ToolSpec {
    fn default() -> Self {
        ToolSpec {
            id: String::new(),
            name: String::new(),
            kind: "http".into(),
            method: "GET".into(),
            url: String::new(),
            headers: "{}".into(),
            body: String::new(),
            timeout_ms: 1500,
            cache_ttl_ms: 0,
            enabled: true,
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct KnowledgeBase {
    pub id: String,
    pub name: String,
    pub purpose: String,
    /// ollama / openai / local（local 只用兜底哈希向量）
    pub api: String,
    pub base_url: String,
    pub model: String,
    pub dim: usize,
    pub api_key: String,
    pub notes: String,
    pub updated_at: i64,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub admin_account: String,
    pub password_salt: String,
    pub password_hash: String,
    pub must_change_password: bool,
    pub wizard_done: bool,
    pub company: String,
}

impl Default for Settings {
    fn default() -> Self {
        Settings {
            admin_account: "admin".into(),
            password_salt: String::new(),
            password_hash: String::new(),
            must_change_password: true,
            wizard_done: false,
            company: "清排智造".into(),
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct CustomerFolder {
    pub id: String,
    pub name: String,
    pub company: String,
    pub contact: String,
    pub phone: String,
    pub folders: Vec<String>,
    pub updated_at: i64,
    /// 客户登录账号（默认 cust01…，也可以用手机号登录）
    #[serde(default)]
    pub account: String,
    #[serde(default)]
    pub password_salt: String,
    #[serde(default)]
    pub password_hash: String,
    #[serde(default = "default_true")]
    pub enabled: bool,
}

fn default_true() -> bool {
    true
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum LoginRole {
    Owner,
    Employee,
    Customer,
}

impl LoginRole {
    pub fn as_str(self) -> &'static str {
        match self {
            LoginRole::Owner => "owner",
            LoginRole::Employee => "employee",
            LoginRole::Customer => "customer",
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct LoginInfo {
    pub role: LoginRole,
    pub name: String,
    pub staff_id: String,
    pub dept_id: String,
    pub dept_name: String,
    pub customer_id: String,
    pub customer_name: String,
    pub must_change_password: bool,
    pub wizard_done: bool,
}

fn argon2id() -> Argon2<'static> {
    let params = Params::new(65_536, 3, 4, Some(64)).expect("argon2id 参数");
    Argon2::new(Algorithm::Argon2id, Version::V0x13, params)
}

/// 新口令用 argon2id。盐在哈希字符串里，16 字节随机；内存 65536 KiB，3 轮，并行度 4，输出 64 字节。
pub fn hash_password(_salt: &str, password: &str) -> String {
    let salt = SaltString::generate(&mut rand::rngs::OsRng);
    argon2id()
        .hash_password(password.as_bytes(), &salt)
        .expect("argon2id")
        .to_string()
}

fn legacy_sha256(salt: &str, password: &str) -> String {
    let mut h = Sha256::new();
    h.update(salt.as_bytes());
    h.update(b":");
    h.update(password.as_bytes());
    format!("{:x}", h.finalize())
}

pub fn random_token() -> String {
    let mut bytes = [0u8; 32];
    rand::RngCore::fill_bytes(&mut rand::rngs::OsRng, &mut bytes);
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

pub fn verify_password(salt: &str, hash: &str, password: &str) -> bool {
    if hash.starts_with("$argon2id$") {
        let Ok(parsed) = PasswordHash::new(hash) else {
            return false;
        };
        return argon2id().verify_password(password.as_bytes(), &parsed).is_ok();
    }
    !hash.is_empty() && legacy_sha256(salt, password) == hash
}

fn check_password(salt: &str, hash: &str, password: &str) -> bool {
    verify_password(salt, hash, password)
}

fn upgrade_known_password(salt: &str, hash: &str) -> Option<String> {
    if hash.starts_with("$argon2id$") || hash.is_empty() {
        return None;
    }
    if legacy_sha256(salt, "123456") != hash {
        return None;
    }
    Some(hash_password(salt, "123456"))
}

fn default_settings() -> Settings {
    let salt = uid("s_");
    let hash = hash_password(&salt, "123456");
    Settings {
        admin_account: "admin".into(),
        password_salt: salt,
        password_hash: hash,
        must_change_password: true,
        wizard_done: false,
        company: "清排智造".into(),
    }
}

pub fn default_staff(agent_id: &str) -> Vec<Staff> {
    let (name, account, title) = match agent_id {
        "cs" => ("李倩", "cs01", "客服专员"),
        "finance" => ("王敏", "fin01", "财务主管"),
        "procurement" => ("赵岩", "buy01", "采购主管"),
        "manufacturing" => ("陈立", "mfg01", "制造计划"),
        "delivery" => ("周航", "dlv01", "交付经理"),
        "tech" => ("孙工", "tech01", "技术工程师"),
        _ => ("新同事", "new01", "成员"),
    };
    let salt = uid("s_");
    let hash = hash_password(&salt, "123456");
    vec![Staff {
        id: uid("stf_"),
        name: name.into(),
        account: account.into(),
        phone: String::new(),
        title: title.into(),
        password_salt: salt,
        password_hash: hash,
        enabled: true,
    }]
}

pub fn default_customers() -> Vec<CustomerFolder> {
    let folders = vec![
        "01 合同".to_string(),
        "02 订单".to_string(),
        "03 技术资料".to_string(),
        "04 售后工单".to_string(),
        "05 沟通记录".to_string(),
    ];
    vec![
        CustomerFolder {
            id: uid("cf_"),
            name: "东岭工程机械".into(),
            company: "东岭工程机械".into(),
            contact: "陈经理".into(),
            phone: "13500004471".into(),
            account: "cust01".into(),
            password_salt: "s_cust01".into(),
            password_hash: hash_password("s_cust01", "123456"),
            enabled: true,
            folders: folders.clone(),
            updated_at: now_ms(),
        },
        CustomerFolder {
            id: uid("cf_"),
            name: "鲁南农机合作社".into(),
            company: "鲁南农机合作社".into(),
            contact: "李社长".into(),
            phone: "13700009032".into(),
            account: "cust02".into(),
            password_salt: "s_cust02".into(),
            password_hash: hash_password("s_cust02", "123456"),
            enabled: true,
            folders: folders.clone(),
            updated_at: now_ms(),
        },
        CustomerFolder {
            id: uid("cf_"),
            name: "江城物流".into(),
            company: "江城物流".into(),
            contact: "王经理".into(),
            phone: "13900005641".into(),
            account: "cust03".into(),
            password_salt: "s_cust03".into(),
            password_hash: hash_password("s_cust03", "123456"),
            enabled: true,
            folders: folders.clone(),
            updated_at: now_ms(),
        },
    ]
}

#[derive(Deserialize, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct SetupRequest {
    pub company: String,
    pub admin_account: String,
    pub staff: Vec<SetupStaff>,
    pub agents: Vec<SetupAgent>,
    pub workflows: Vec<SetupWorkflow>,
    pub project_name: String,
    pub project_purpose: String,
    pub customers: Vec<SetupCustomer>,
    pub folders: Vec<String>,
    pub password: String,
}

#[derive(Deserialize, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct SetupAgent {
    pub id: String,
    pub enabled: bool,
    pub custom_name: String,
}

#[derive(Deserialize, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct SetupWorkflow {
    pub id: String,
    pub enabled: bool,
}

#[derive(Deserialize, Debug, Default, Clone)]
#[serde(rename_all = "camelCase", default)]
pub struct SetupStaff {
    pub dept_id: String,
    pub name: String,
    pub account: String,
    pub title: String,
    pub phone: String,
    pub password: String,
}

#[derive(Deserialize, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct SetupCustomer {
    pub name: String,
    pub contact: String,
    pub phone: String,
    pub account: String,
    pub password: String,
}

/* -------------------------------------------------------------- 文档存储 */

pub struct StudioStore {
    doc: Studio,
    dir: PathBuf,
    sql: SqlEngine,
    vector: VectorStore,
    secrets: secrets::SecretBox,
}

impl StudioStore {
    pub fn open(var_dir: impl Into<PathBuf>) -> Result<StudioStore, String> {
        let dir = var_dir.into();
        std::fs::create_dir_all(&dir)
            .map_err(|e| format!("创建工作台目录 {} 失败：{e}", dir.display()))?;
        let path = dir.join("studio.json");
        let secrets = secrets::SecretBox::open(&dir)?;
        let mut doc = if path.exists() {
            let raw = std::fs::read_to_string(&path)
                .map_err(|e| format!("读取 {} 失败：{e}", path.display()))?;
            serde_json::from_str::<Studio>(&raw)
                .map_err(|e| format!("{} 不是合法的工作台文档：{e}", path.display()))?
        } else {
            seed()
        };
        upgrade_quote_workflow(&mut doc);
        unseal_doc(&mut doc, &secrets);
        let mut store = StudioStore {
            doc,
            dir: dir.clone(),
            sql: SqlEngine::new(dir.join("sql")),
            vector: VectorStore::new(dir.join("vector")),
            secrets,
        };
        store.ensure_defaults();
        store.save()?;
        store.seed_vectors();
        Ok(store)
    }

    /// 老版本 studio.json 没有登录设置 / 员工 / 客户文件夹时补齐（默认密码 123456）。
    fn ensure_defaults(&mut self) {
        if self.doc.settings.password_hash.is_empty() {
            self.doc.settings = default_settings();
        }
        for agent in self.doc.agents.iter_mut() {
            // 管理员用 settings.adminAccount 登录，不占员工席位；其余空岗位才补默认员工。
            if agent.staff.is_empty() && agent.id != "admin" {
                agent.staff = default_staff(&agent.id);
            }
        }
        if self.doc.customers.is_empty() {
            self.doc.customers = default_customers();
        }
        let mut used: Vec<String> = self
            .doc
            .customers
            .iter()
            .map(|c| c.account.clone())
            .filter(|a| !a.is_empty())
            .collect();
        for idx in 0..self.doc.customers.len() {
            if !self.doc.customers[idx].account.is_empty() {
                continue;
            }
            let mut n = idx + 1;
            loop {
                let candidate = format!("cust{n:02}");
                if !used.contains(&candidate) {
                    used.push(candidate.clone());
                    let salt = uid("s_");
                    let hash = hash_password(&salt, "123456");
                    let c = &mut self.doc.customers[idx];
                    c.account = candidate;
                    c.password_salt = salt;
                    c.password_hash = hash;
                    c.enabled = true;
                    break;
                }
                n += 1;
            }
        }
        if self.doc.knowledge.is_empty() {
            self.doc.knowledge.push(KnowledgeBase {
                id: "kb_manual".into(),
                name: "产品与工况手册".into(),
                purpose: "选型、台架、再生与报价口径".into(),
                api: "ollama".into(),
                base_url: "http://127.0.0.1:11434".into(),
                model: "embeddinggemma-2:740m".into(),
                dim: 768,
                api_key: String::new(),
                notes: String::new(),
                updated_at: now_ms(),
            });
        }
        for agent in self.doc.agents.iter_mut() {
            if agent.provider.base_url.is_empty() {
                agent.provider = default_provider(&agent.model, agent.temperature);
            }
            if agent.context.knowledge_ids.is_empty() {
                agent.context = default_context(&agent.role);
            }
            if agent.tools.is_empty() {
                agent.tools = default_tools(&agent.id);
            }
        }
        if let Some(next) = upgrade_known_password(&self.doc.settings.password_salt, &self.doc.settings.password_hash) {
            self.doc.settings.password_hash = next;
        }
        for agent in self.doc.agents.iter_mut() {
            for staff in agent.staff.iter_mut() {
                if let Some(next) = upgrade_known_password(&staff.password_salt, &staff.password_hash) {
                    staff.password_hash = next;
                }
            }
        }
        for customer in self.doc.customers.iter_mut() {
            if let Some(next) = upgrade_known_password(&customer.password_salt, &customer.password_hash) {
                customer.password_hash = next;
            }
        }
    }

    pub fn doc(&self) -> &Studio {
        &self.doc
    }

    pub fn dir(&self) -> &Path {
        &self.dir
    }

    pub fn sql_engine(&self) -> &SqlEngine {
        &self.sql
    }

    pub fn vector_store(&self) -> &VectorStore {
        &self.vector
    }

    pub fn knowledge(&self, id: &str) -> Option<&KnowledgeBase> {
        self.doc.knowledge.iter().find(|k| k.id == id)
    }

    pub fn upsert_knowledge(&mut self, kb: KnowledgeBase) -> Result<(), String> {
        if kb.id.trim().is_empty() {
            return Err("知识库 id 不能为空".into());
        }
        let mut kb = kb;
        kb.updated_at = now_ms();
        if let Some(slot) = self.doc.knowledge.iter_mut().find(|k| k.id == kb.id) {
            *slot = kb;
        } else {
            self.doc.knowledge.push(kb);
        }
        self.touch();
        self.save()
    }

    pub fn delete_knowledge(&mut self, id: &str) -> Result<(), String> {
        self.doc.knowledge.retain(|k| k.id != id);
        let db = self.vector.db_path(id);
        for suffix in ["", "-wal", "-shm"] {
            let p = PathBuf::from(format!("{}{}", db.display(), suffix));
            if p.exists() {
                let _ = std::fs::remove_file(p);
            }
        }
        self.touch();
        self.save()
    }

    /// 首次启动把演示知识灌进向量库（供应商不可用时用本地哈希向量，仍可检索）。
    fn seed_vectors(&mut self) {
        let Some(kb) = self.doc.knowledge.first().cloned() else {
            return;
        };
        if self.vector.docs(&kb).map(|d| !d.is_empty()).unwrap_or(false) {
            return;
        }
        let text = "## 选型\n矿卡、挖机、收割机、装载机等非道路与高粉尘工况优先箱式 / 侧抽（EGP-BOX）：DPF 可从侧面抽出清灰，维保工时低。\n\n## 中重卡\n8–10L 中重卡底盘紧凑时选 U 型集成（EGP-U），两筒折返绕开车架，轴向更短；不要因为底部空间紧张退回直筒。\n\n## 轻卡\n2–8L 轻卡、城市配送、底盘规整时选筒式集成（EGP-INLINE），轴向最长但径向占位小、成本最低。\n\n## 台架与背压\n实验批 3 套，台架 12 项；背压限值 ≤18 kPa，转化率限值 ≥92%。量产前留 2 套样件做 PEMS。\n\n## 再生与压差\n再生灯常亮多与碳载偏高有关；动力发闷还可能来自压差管接反或堵塞。灰分不能靠再生烧掉，清灰后压差仍高要评估滤芯。\n\n## 报价口径\n价格、交期、质保年限由财务与合同确认，Agent 不编数字；缺信息转财务，并请客户留下机型、排量、数量、交付地。";
        let _ = self.vector.ingest(&kb, "产品与工况手册", text, 400, 60, true);
    }

    pub fn save(&self) -> Result<(), String> {
        let path = self.dir.join("studio.json");
        let tmp = self.dir.join("studio.json.tmp");
        let mut doc = self.doc.clone();
        seal_doc(&mut doc, &self.secrets);
        let json = serde_json::to_string_pretty(&doc)
            .map_err(|e| format!("序列化工作台文档失败：{e}"))?;
        std::fs::write(&tmp, json).map_err(|e| format!("写入 {} 失败：{e}", tmp.display()))?;
        std::fs::rename(&tmp, &path).map_err(|e| format!("替换 {} 失败：{e}", path.display()))
    }

    fn touch(&mut self) {
        self.doc.updated_at = now_ms();
    }

    pub fn upsert_agent(&mut self, agent: AgentSpec) -> Result<(), String> {
        if agent.id.trim().is_empty() {
            return Err("agent.id 不能为空".into());
        }
        // 向量模型只服务知识库切片/检索，不能拿来当对话模型
        let model = agent.provider.model.to_lowercase();
        if model.contains("embed") || agent.provider.vendor.eq_ignore_ascii_case("embedding") {
            return Err("embedding 模型只用于知识库切片，不能作为对话模型；请到「知识库 → 向量模型」配置".into());
        }
        if let Some(slot) = self.doc.agents.iter_mut().find(|a| a.id == agent.id) {
            *slot = agent;
        } else {
            self.doc.agents.push(agent);
        }
        self.touch();
        self.save()
    }

    pub fn delete_agent(&mut self, id: &str) -> Result<(), String> {
        self.doc.agents.retain(|a| a.id != id);
        for wf in self.doc.workflows.iter_mut() {
            for step in wf.steps.iter_mut() {
                if step.agent_id == id {
                    step.agent_id.clear();
                }
            }
        }
        self.touch();
        self.save()
    }

    pub fn upsert_workflow(&mut self, wf: Workflow) -> Result<(), String> {
        if wf.id.trim().is_empty() {
            return Err("workflow.id 不能为空".into());
        }
        let mut wf = wf;
        wf.updated_at = now_ms();
        if let Some(slot) = self.doc.workflows.iter_mut().find(|w| w.id == wf.id) {
            *slot = wf;
        } else {
            self.doc.workflows.push(wf);
        }
        self.touch();
        self.save()
    }

    pub fn delete_workflow(&mut self, id: &str) -> Result<(), String> {
        self.doc.workflows.retain(|w| w.id != id);
        self.touch();
        self.save()
    }

    pub fn upsert_sql_project(&mut self, project: SqlProject) -> Result<(), String> {
        if project.id.trim().is_empty() {
            return Err("sqlProject.id 不能为空".into());
        }
        let mut project = project;
        project.updated_at = now_ms();
        if let Some(slot) = self
            .doc
            .sql_projects
            .iter_mut()
            .find(|p| p.id == project.id)
        {
            *slot = project.clone();
        } else {
            self.doc.sql_projects.push(project.clone());
        }
        // 立刻应用 DDL（CREATE TABLE IF NOT EXISTS 这类是幂等的），语法错误直接报给工作台
        self.sql.ensure(&project)?;
        self.touch();
        self.save()
    }

    pub fn delete_sql_project(&mut self, id: &str) -> Result<(), String> {
        let db = self.sql.db_path(id);
        self.doc.sql_projects.retain(|p| p.id != id);
        for suffix in ["", "-wal", "-shm"] {
            let p = PathBuf::from(format!("{}{}", db.display(), suffix));
            if p.exists() {
                let _ = std::fs::remove_file(p);
            }
        }
        self.touch();
        self.save()
    }

    pub fn project(&self, id: &str) -> Option<&SqlProject> {
        self.doc.sql_projects.iter().find(|p| p.id == id)
    }

    pub fn workflow(&self, id: &str) -> Option<&Workflow> {
        self.doc.workflows.iter().find(|w| w.id == id)
    }

    pub fn login_owner(&self, account: &str, password: &str) -> Option<LoginInfo> {
        let st = &self.doc.settings;
        let acct = if account.trim().is_empty() { st.admin_account.as_str() } else { account.trim() };
        if acct != st.admin_account || !check_password(&st.password_salt, &st.password_hash, password) {
            return None;
        }
        Some(LoginInfo {
            role: LoginRole::Owner,
            name: "管理员".into(),
            staff_id: String::new(),
            dept_id: String::new(),
            dept_name: String::new(),
            customer_id: String::new(),
            customer_name: String::new(),
            must_change_password: st.must_change_password,
            wizard_done: st.wizard_done,
        })
    }

    pub fn login_staff(&self, account: &str, password: &str) -> Option<LoginInfo> {
        let acct = account.trim();
        for agent in &self.doc.agents {
            for staff in &agent.staff {
                if staff.enabled
                    && (staff.account == acct || (!staff.phone.is_empty() && staff.phone == acct))
                    && check_password(&staff.password_salt, &staff.password_hash, password)
                {
                    return Some(LoginInfo {
                        role: LoginRole::Employee,
                        name: staff.name.clone(),
                        staff_id: staff.id.clone(),
                        dept_id: agent.id.clone(),
                        dept_name: agent.name.clone(),
                        customer_id: String::new(),
                        customer_name: String::new(),
                        must_change_password: false,
                        wizard_done: self.doc.settings.wizard_done,
                    });
                }
            }
        }
        None
    }

    /// 客户登录：账号或手机号 + 密码。
    pub fn login_customer(&self, account: &str, password: &str) -> Option<LoginInfo> {
        let acct = account.trim();
        for c in &self.doc.customers {
            if !c.enabled {
                continue;
            }
            let hit = c.account == acct || (!c.phone.is_empty() && c.phone == acct);
            if hit && check_password(&c.password_salt, &c.password_hash, password) {
                return Some(LoginInfo {
                    role: LoginRole::Customer,
                    name: c.contact.clone(),
                    staff_id: String::new(),
                    dept_id: String::new(),
                    dept_name: String::new(),
                    customer_id: c.id.clone(),
                    customer_name: c.company.clone(),
                    must_change_password: false,
                    wizard_done: self.doc.settings.wizard_done,
                });
            }
        }
        None
    }

    /// 管理员给客户重置密码。
    pub fn set_customer_password(&mut self, customer_id: &str, password: &str) -> Result<(), String> {
        if password.chars().count() < 6 {
            return Err("密码至少 6 位".into());
        }
        let salt = uid("s_");
        let hash = hash_password(&salt, password);
        let Some(c) = self.doc.customers.iter_mut().find(|c| c.id == customer_id) else {
            return Err("没有这个客户".into());
        };
        c.password_salt = salt;
        c.password_hash = hash;
        self.touch();
        self.save()
    }

    /// 客户自己改密码。
    pub fn change_customer_password(
        &mut self,
        customer_id: &str,
        current: &str,
        new_password: &str,
    ) -> Result<(), String> {
        if new_password.chars().count() < 6 {
            return Err("新密码至少 6 位".into());
        }
        let Some(c) = self.doc.customers.iter_mut().find(|c| c.id == customer_id) else {
            return Err("没有这个客户".into());
        };
        if !check_password(&c.password_salt, &c.password_hash, current) {
            return Err("当前密码不对".into());
        }
        let salt = uid("s_");
        let hash = hash_password(&salt, new_password);
        c.password_salt = salt;
        c.password_hash = hash;
        self.touch();
        self.save()
    }

    pub fn set_admin_password(&mut self, new_password: &str) -> Result<(), String> {
        if new_password.chars().count() < 6 {
            return Err("新密码至少 6 位".into());
        }
        let salt = uid("s_");
        let hash = hash_password(&salt, new_password);
        self.doc.settings.password_salt = salt;
        self.doc.settings.password_hash = hash;
        self.doc.settings.must_change_password = false;
        self.touch();
        self.save()
    }

    pub fn add_staff(
        &mut self,
        agent_id: &str,
        name: &str,
        account: &str,
        phone: &str,
        title: &str,
        password: &str,
    ) -> Result<(), String> {
        if name.trim().is_empty() || account.trim().is_empty() {
            return Err("姓名与账号必填".into());
        }
        if password.chars().count() < 6 {
            return Err("初始密码至少 6 位".into());
        }
        let exists = self
            .doc
            .agents
            .iter()
            .flat_map(|a| a.staff.iter())
            .any(|s| s.account == account.trim());
        if exists {
            return Err(format!("账号 {} 已存在", account.trim()));
        }
        let salt = uid("s_");
        let hash = hash_password(&salt, password);
        let Some(agent) = self.doc.agents.iter_mut().find(|a| a.id == agent_id) else {
            return Err(format!("没有部门 {agent_id}"));
        };
        agent.staff.push(Staff {
            id: uid("stf_"),
            name: name.trim().into(),
            account: account.trim().into(),
            phone: phone.trim().into(),
            title: title.trim().into(),
            password_salt: salt,
            password_hash: hash,
            enabled: true,
        });
        self.touch();
        self.save()
    }

    /// 管理员重置员工密码。
    pub fn set_staff_password(
        &mut self,
        agent_id: &str,
        staff_id: &str,
        password: &str,
    ) -> Result<(), String> {
        if password.chars().count() < 6 {
            return Err("密码至少 6 位".into());
        }
        let salt = uid("s_");
        let hash = hash_password(&salt, password);
        let Some(agent) = self.doc.agents.iter_mut().find(|a| a.id == agent_id) else {
            return Err(format!("没有部门 {agent_id}"));
        };
        let Some(staff) = agent.staff.iter_mut().find(|s| s.id == staff_id) else {
            return Err("没有这个员工".into());
        };
        staff.password_salt = salt;
        staff.password_hash = hash;
        self.touch();
        self.save()
    }

    /// 管理员启用 / 停用员工账号。
    /// 编辑员工资料（姓名 / 账号 / 电话 / 职务）。账号全局唯一，改名不影响 id。
    pub fn update_staff(
        &mut self,
        agent_id: &str,
        staff_id: &str,
        name: &str,
        account: &str,
        phone: &str,
        title: &str,
    ) -> Result<(), String> {
        let name = name.trim();
        let account = account.trim();
        if name.is_empty() || account.is_empty() {
            return Err("姓名与账号必填".into());
        }
        let taken = self.doc.agents.iter().flat_map(|a| a.staff.iter()).any(|s| {
            s.account == account && !(s.id == staff_id)
        });
        if taken {
            return Err(format!("账号 {account} 已经被占用"));
        }
        let Some(agent) = self.doc.agents.iter_mut().find(|a| a.id == agent_id) else {
            return Err(format!("没有部门 {agent_id}"));
        };
        let Some(staff) = agent.staff.iter_mut().find(|s| s.id == staff_id) else {
            return Err("没有这个员工".into());
        };
        staff.name = name.to_string();
        staff.account = account.to_string();
        staff.phone = phone.trim().to_string();
        staff.title = title.trim().to_string();
        self.touch();
        self.save()
    }

    pub fn set_staff_enabled(
        &mut self,
        agent_id: &str,
        staff_id: &str,
        enabled: bool,
    ) -> Result<(), String> {
        let Some(agent) = self.doc.agents.iter_mut().find(|a| a.id == agent_id) else {
            return Err(format!("没有部门 {agent_id}"));
        };
        let Some(staff) = agent.staff.iter_mut().find(|s| s.id == staff_id) else {
            return Err("没有这个员工".into());
        };
        staff.enabled = enabled;
        self.touch();
        self.save()
    }

    /// 员工自己改密码：要求旧密码正确。
    pub fn change_staff_password(
        &mut self,
        staff_id: &str,
        current: &str,
        new_password: &str,
    ) -> Result<(), String> {
        if new_password.chars().count() < 6 {
            return Err("新密码至少 6 位".into());
        }
        let pos = self
            .doc
            .agents
            .iter()
            .enumerate()
            .find_map(|(i, a)| a.staff.iter().position(|s| s.id == staff_id).map(|j| (i, j)));
        let Some((i, j)) = pos else {
            return Err("没有这个员工".into());
        };
        let staff = &self.doc.agents[i].staff[j];
        if !check_password(&staff.password_salt, &staff.password_hash, current) {
            return Err("当前密码不对".into());
        }
        let salt = uid("s_");
        let hash = hash_password(&salt, new_password);
        let staff = &mut self.doc.agents[i].staff[j];
        staff.password_salt = salt;
        staff.password_hash = hash;
        self.touch();
        self.save()
    }

    pub fn delete_staff(&mut self, agent_id: &str, staff_id: &str) -> Result<(), String> {
        let Some(agent) = self.doc.agents.iter_mut().find(|a| a.id == agent_id) else {
            return Err(format!("没有部门 {agent_id}"));
        };
        agent.staff.retain(|s| s.id != staff_id);
        self.touch();
        self.save()
    }

    /// 晋升或调岗通过之后才改职务、换部门。账号和口令跟着人走。
    pub fn post_staff(
        &mut self,
        staff_id: &str,
        next_title: &str,
        next_agent_id: &str,
    ) -> Result<(), String> {
        self.doc.post_staff(staff_id, next_title, next_agent_id)?;
        self.touch();
        self.save()
    }

    /// 离职通过之后停用账号，不删除这个人，也不改部门里的订单。
    pub fn disable_staff_id(&mut self, staff_id: &str) -> Result<(), String> {
        self.doc.disable_staff(staff_id)?;
        self.touch();
        self.save()
    }

    /// 欢迎向导最后一步：按选择收敛 Agent / 工作流，设置 SQL 项目与客户文件夹，改密码。
    pub fn apply_setup(&mut self, req: SetupRequest) -> Result<(), String> {
        if !req.company.trim().is_empty() {
            self.doc.settings.company = req.company.trim().to_string();
        }
        let admin = req.admin_account.trim();
        if !admin.is_empty() {
            if admin.len() < 3 || admin.len() > 32 || admin.contains(char::is_whitespace) {
                return Err("管理员账号需 3–32 位且不含空格".into());
            }
            self.doc.settings.admin_account = admin.to_string();
        }
        for person in &req.staff {
            if person.name.trim().is_empty() || person.account.trim().is_empty() {
                continue;
            }
            let pwd = if person.password.trim().is_empty() { "123456" } else { person.password.trim() };
            self.add_staff(
                &person.dept_id,
                &person.name,
                &person.account,
                &person.phone,
                &person.title,
                pwd,
            )?;
        }
        for choice in &req.agents {
            if !choice.id.is_empty() {
                if let Some(agent) = self.doc.agents.iter_mut().find(|a| a.id == choice.id) {
                    agent.enabled = choice.enabled;
                }
            } else if !choice.custom_name.trim().is_empty() {
                let name = choice.custom_name.trim().to_string();
                let id = uid("ag_");
                self.doc.agents.push(AgentSpec {
                    id: id.clone(),
                    name: name.clone(),
                    role: "自定义部门".into(),
                    model: "deepseek-chat".into(),
                    temperature: 0.3,
                    system_prompt: format!("你是{name}，负责……（请在部门配置里补充职能、规则与技能）"),
                    enabled: choice.enabled,
                    rules: vec![],
                    skills: vec![],
                    staff: vec![],
                    provider: default_provider("deepseek-chat", 0.3),
                    context: default_context("自定义部门"),
                    tools: vec![],
                    workbench: Workbench::default(),
                });
            }
        }
        for choice in &req.workflows {
            if let Some(wf) = self.doc.workflows.iter_mut().find(|w| w.id == choice.id) {
                wf.enabled = choice.enabled;
            }
        }
        if let Some(project) = self.doc.sql_projects.first_mut() {
            if !req.project_name.trim().is_empty() {
                project.name = req.project_name.trim().to_string();
            }
            if !req.project_purpose.trim().is_empty() {
                project.purpose = req.project_purpose.trim().to_string();
            }
            project.updated_at = now_ms();
        }
        if !req.customers.is_empty() {
            let folders: Vec<String> = if req.folders.is_empty() {
                vec!["01 合同".into(), "02 订单".into(), "03 技术资料".into(), "04 售后工单".into(), "05 沟通记录".into()]
            } else {
                req.folders.iter().map(|f| f.trim().to_string()).filter(|f| !f.is_empty()).collect()
            };
            self.doc.customers = req
                .customers
                .iter()
                .filter(|c| !c.name.trim().is_empty())
                .enumerate()
                .map(|(i, c)| {
                    let account = if c.account.trim().is_empty() {
                        format!("cust{:02}", i + 1)
                    } else {
                        c.account.trim().to_string()
                    };
                    let pwd = if c.password.trim().is_empty() {
                        "123456"
                    } else {
                        c.password.trim()
                    };
                    let salt = uid("s_");
                    let hash = hash_password(&salt, pwd);
                    CustomerFolder {
                        id: uid("cf_"),
                        name: c.name.trim().into(),
                        company: c.name.trim().into(),
                        contact: c.contact.trim().into(),
                        phone: c.phone.trim().into(),
                        folders: folders.clone(),
                        updated_at: now_ms(),
                        account,
                        password_salt: salt,
                        password_hash: hash,
                        enabled: true,
                    }
                })
                .collect();
        }
        if !req.password.is_empty() {
            self.set_admin_password(&req.password)?;
        }
        self.doc.settings.wizard_done = true;
        self.doc.settings.must_change_password = false;
        self.touch();
        self.save()
    }

    pub fn push_run(&mut self, run: RunRecord) -> Result<(), String> {
        self.doc.runs.insert(0, run);
        self.doc.runs.truncate(100);
        self.touch();
        self.save()
    }
}

/* ------------------------------------------------------------------ 种子 */

fn parse_temperature(model: &str) -> f64 {
    model
        .split('·')
        .find_map(|part| {
            part.trim()
                .strip_prefix("温度")
                .map(|t| t.trim().to_string())
        })
        .and_then(|t| t.parse::<f64>().ok())
        .unwrap_or(0.3)
}

fn default_tools(agent_id: &str) -> Vec<ToolSpec> {
    let orders = ToolSpec {
        id: "orders.lookup".into(),
        name: "查订单".into(),
        kind: "builtin".into(),
        timeout_ms: 300,
        cache_ttl_ms: 2000,
        ..Default::default()
    };
    let catalog = ToolSpec {
        id: "catalog.search".into(),
        name: "查产品".into(),
        kind: "builtin".into(),
        timeout_ms: 300,
        cache_ttl_ms: 2000,
        ..Default::default()
    };
    match agent_id {
        "procurement" => vec![catalog, orders],
        "cs" => vec![orders, catalog],
        _ => vec![orders],
    }
}

fn default_provider(model: &str, temperature: f64) -> ProviderConfig {
    ProviderConfig {
        model: model.to_string(),
        temperature,
        ..Default::default()
    }
}

fn default_context(purpose: &str) -> ContextConfig {
    ContextConfig {
        instructions: format!("业务口径：{purpose}。只使用订单/产品/知识库里的真实数据。"),
        knowledge_ids: vec!["kb_manual".into()],
        top_k: 4,
        max_chars: 2400,
    }
}

fn apply_handoff_presets(workflows: &mut [Workflow]) {
    for wf in workflows {
        for step in wf.steps.iter_mut() {
            let (to, required, accept, note) = match step.id.as_str() {
                "st_intake" => ("tech", "customer|客户\nmodel|机型\nqty|数量\nduty|工况", "customer\nmodel\nqty>0\nduty", "需求单交技术做分析；缺客户、机型、数量或工况任一不收。"),
                "st_snapshot" => ("tech", "billId|账单ID\ncustomer|客户\namount|金额\nrunId|运行ID", "billId\ncustomer\namount>0\nrunId", "快照落库后把账单号、客户、金额交技术分析；无账单号退回。"),
                "st_tech" => ("procurement", "parts|零件明细\nbom|BOM 版本\nmodel|数模说明", "parts\nbom\nmodel", "技术方案交采购比价；缺零件明细、BOM 或数模说明不收。"),
                "st_procurement" => ("finance", "missing|缺料\narrival|到货建议\nbudget|采购预算", "missing\narrival\nbudget>0", "采购预算审批通过后交财务核价；缺料、到货与预算缺一不可。"),
                "st_finance" => ("warehouse", "amount|金额\ncredit|信用结论", "amount>0\ncredit", "财务结论通过后交仓储登记来料；金额必须是人填的。"),
                "st_warehouse" => ("manufacturing", "item|物料\nqty|数量\nwhere|去向", "item\nqty>0\nwhere", "登记完成后交制造领料试制；没有实点写未实点，不改库存。"),
                "st_trial" => ("tech", "batchId|试制批次\nstart|开工\nfinish|完工\nrisk|风险", "batchId\nstart\nfinish", "试制完成交技术测试；日期不是承诺交期。"),
                "st_test" => ("manufacturing", "report|测试记录\nmeasured|实测值\nlimit|限值", "report\nmeasured\nlimit", "测试记录经人工放行后转批量生产；替人写通过或不通过不收。"),
                "st_mass" => ("delivery", "batch|量产批次\nqty|合格数量\npacking|装箱单", "batch\nqty>0\npacking", "出厂检验通过后交交付发运；无人工放行不交交付。"),
                "st_ship" => ("cs", "waybill|运单号\ncarrier|承运\nsignedBy|签收人\nsignedAt|签收时间", "waybill\ncarrier\nsignedBy\nsignedAt", "交付签收后回传客服闭环；签收不是验收记录。"),
                "sc_read" => ("cs", "summary|需求摘要", "summary", "自检：读需求后交下一步写快照。"),
                "sc_snapshot" => ("delivery", "billId|账单ID\nrows|写入行数", "billId\nrows>0", "自检：快照写入行数必须大于 0。"),
                "sc_event" => ("finance", "eventId|事件ID\nworkflow|工作流", "eventId\nworkflow", "自检：事件写入后交汇总。"),
                "sc_summary" => ("cs", "runId|运行ID\nstatus|状态\nwrites|写入数", "runId\nstatus\nwrites>=0", "自检：汇总运行结果，状态与写入数必须存在。"),
                _ => ("", "", "", ""),
            };
            if !to.is_empty() {
                step.handoff_to = to.into();
                step.handoff_required = required.into();
                step.handoff_accept = accept.into();
                step.handoff_note = note.into();
            }
        }
    }
}

/// 「询价到交付」默认工作流：与九环订单流程、现有岗位（客服/技术/采购/财务/仓储/制造/交付）一一对应。
fn quote_workflow() -> Workflow {
    let step = |id: &str, name: &str, kind: StepKind, agent_id: &str, approval: bool, instructions: &str, inputs: &str, outputs: &str, sla: &str| Step {
        id: id.into(),
        name: name.into(),
        kind,
        agent_id: agent_id.into(),
        instructions: instructions.into(),
        inputs: inputs.into(),
        outputs: outputs.into(),
        approval,
        sla: sla.into(),
        enabled: true,
        ..Default::default()
    };
    let snapshot = Step {
        id: "st_snapshot".into(),
        name: "写入订单快照".into(),
        kind: StepKind::Sql,
        agent_id: "cs".into(),
        instructions: "把本次运行的订单快照写进 SQL 项目的 order_snapshots 表，供复盘与对账。".into(),
        inputs: "run_id、订单号、客户、金额".into(),
        outputs: "order_snapshots 一行".into(),
        approval: false,
        sla: "1 秒".into(),
        enabled: true,
        sql_project_id: "sp_agent_ops".into(),
        sql: "INSERT INTO order_snapshots (run_id, order_id, customer, amount, owned_by, at)\nVALUES ('{{run_id}}', '{{order_id}}', '{{customer}}', {{amount}}, 'cs', '{{at}}');".into(),
        ..Default::default()
    };
    Workflow {
        id: "wf_quote_to_delivery".into(),
        name: "询价到交付".into(),
        description: "客户在门户下单或客服建单后，按九环流程从订单确认走到交付发运；六个环节人工审批；运行数据写进 SQL 项目。".into(),
        trigger: "门户新询价 / 客服建单".into(),
        enabled: true,
        steps: vec![
            step("st_intake", "订单确认", StepKind::Task, "cs", false, "确认客户、机型、数量、工况与交期，建立订单；只写需求，不编价格与交期。", "客户原话、机型、排量、数量、工况", "需求单 + 结构倾向", "3 分钟"),
            snapshot,
            step("st_tech", "技术分析", StepKind::Task, "tech", false, "零件明细、CAD 数模与 BOM 分析，输出技术方案草稿；未确认的尺寸、材料与验收标准写「待技术确认」。", "需求单、产品目录、零件表", "零件明细 + 数模说明", "4 小时"),
            step("st_procurement", "采购确认", StepKind::Approval, "procurement", true, "按 BOM 比价、锁交期，提交采购预算审批；齐套不是采购订单，参考价不是成交价。", "零件明细、BOM", "齐套清单 + 采购预算审批", "1 天"),
            step("st_finance", "资金确定", StepKind::Approval, "finance", true, "核价、信用额度与资金安排；金额与信用结论由人填写，超限挂审批。", "采购预算、成本卡", "金额 + 信用结论", "2 小时"),
            step("st_warehouse", "货物登记", StepKind::Task, "warehouse", false, "物料入库、生产领料与去向登记，数量以实点为准；没有实点写「未实点」，不改库存。", "齐套清单、到货单", "入库与领料登记", "4 小时"),
            step("st_trial", "样件制造", StepKind::Approval, "manufacturing", true, "技术交数模、仓储领料，完成试制样件；开工、完工与风险写成草稿，日期不是承诺交期。", "数模说明、领料登记", "试制样件 + 试制记录", "1 天"),
            step("st_test", "技术测试", StepKind::Approval, "tech", true, "台架与性能验证，只写实测值与限值；通过转批量生产，不通过退回制造重跑。", "试制样件、试制记录", "测试记录 + 实测值/限值", "1 天"),
            step("st_mass", "批量生产", StepKind::Approval, "manufacturing", true, "爬坡、良率、出厂检验与装箱；放行后才能开两班量产。", "测试记录", "量产与出厂检验记录", "2 天"),
            step("st_ship", "交付发运", StepKind::Approval, "delivery", true, "排运、在途跟踪、现场安装、签收与售后；签收和验收由人确认。", "装箱单、出厂检验记录", "运单 + 签收记录", "8 小时"),
        ],
        updated_at: now_ms(),
    }
}

/// 旧版七步「询价到交付」升级为九环流程同名步骤（员工/岗位与「订单流程」一致）。
fn upgrade_quote_workflow(doc: &mut Studio) {
    const LEGACY: [&str; 7] = ["st_intake", "st_snapshot", "st_quote", "st_bom", "st_trial", "st_release", "st_ship"];
    let Some(wf) = doc.workflows.iter_mut().find(|w| w.id == "wf_quote_to_delivery") else {
        return;
    };
    let is_legacy = wf.steps.len() == LEGACY.len()
        && wf.steps.iter().zip(LEGACY).all(|(s, id)| s.id == id);
    if !is_legacy {
        return;
    }
    let mut fresh = quote_workflow();
    apply_handoff_presets(std::slice::from_mut(&mut fresh));
    wf.description = fresh.description;
    wf.trigger = fresh.trigger;
    wf.steps = fresh.steps;
    wf.updated_at = now_ms();
}

fn seed() -> Studio {
    let mut agents = Vec::new();
    for a in ma_model::agents() {
        let rules = a
            .rules
            .iter()
            .enumerate()
            .map(|(i, r)| Rule {
                id: format!("{}.r{}", a.id, i + 1),
                title: r.split('。').next().unwrap_or(r).chars().take(18).collect(),
                content: r.clone(),
                enabled: true,
                tags: vec![],
            })
            .collect();
        let skills = a
            .skills
            .iter()
            .enumerate()
            .map(|(i, s)| Skill {
                id: format!("{}.s{}", a.id, i + 1),
                name: s.name.clone(),
                kind: SkillKind::Prompt,
                config: s.desc.clone(),
                enabled: true,
            })
            .collect();
        let system_prompt = format!(
            "你是{}，负责{}。\n{}\n\n必须遵守：\n{}",
            a.name,
            a.role,
            a.purpose,
            a.rules
                .iter()
                .enumerate()
                .map(|(i, r)| format!("{}. {}", i + 1, r))
                .collect::<Vec<_>>()
                .join("\n")
        );
        agents.push(AgentSpec {
            id: a.id.clone(),
            name: a.name.clone(),
            role: a.role.clone(),
            model: a
                .model
                .split(" · ")
                .next()
                .unwrap_or("deepseek-chat")
                .to_string(),
            temperature: parse_temperature(&a.model),
            system_prompt,
            enabled: true,
            rules,
            skills,
            staff: default_staff(&a.id),
            provider: default_provider(
                a.model.split(" · ").next().unwrap_or("deepseek-chat"),
                parse_temperature(&a.model),
            ),
            context: default_context(&a.purpose),
            tools: default_tools(&a.id),
            workbench: preset_workbench(&a.id),
        });
    }

    let quote_workflow = quote_workflow();

    let selfcheck_workflow = Workflow {
        id: "wf_agent_selfcheck".into(),
        name: "Agent 自检（不停顿）".into(),
        description: "没有审批节点，用来验证工作流引擎与 SQL 写入链路：读需求 → 写快照 → 写事件 → 汇总。".into(),
        trigger: "手动运行 / 冒烟测试".into(),
        enabled: true,
        steps: vec![
            Step {
                id: "sc_read".into(),
                name: "读取需求".into(),
                kind: StepKind::Task,
                agent_id: "cs".into(),
                instructions: "读取当前演示订单，输出机型、排量、数量与客户。".into(),
                inputs: "演示订单".into(),
                outputs: "需求摘要".into(),
                approval: false,
                sla: "—".into(),
                enabled: true,
                sql_project_id: String::new(),
                sql: String::new(),
                ..Default::default()
            },
            Step {
                id: "sc_snapshot".into(),
                name: "写订单快照".into(),
                kind: StepKind::Sql,
                agent_id: "cs".into(),
                instructions: "把订单快照写入 order_snapshots。".into(),
                inputs: "run_id、订单".into(),
                outputs: "1 行".into(),
                approval: false,
                sla: "—".into(),
                enabled: true,
                sql_project_id: "sp_agent_ops".into(),
                sql: "INSERT INTO order_snapshots (run_id, order_id, customer, amount, owned_by, at)\nVALUES ('{{run_id}}', '{{order_id}}', '{{customer}}', {{amount}}, 'cs', '{{at}}');".into(),
                ..Default::default()
            },
            Step {
                id: "sc_event".into(),
                name: "写 Agent 事件".into(),
                kind: StepKind::Sql,
                agent_id: "delivery".into(),
                instructions: "把交付 Agent 的处理记录写入 agent_writes。".into(),
                inputs: "run_id、workflow".into(),
                outputs: "1 行".into(),
                approval: false,
                sla: "—".into(),
                enabled: true,
                sql_project_id: "sp_agent_ops".into(),
                sql: "INSERT INTO agent_writes (run_id, agent_id, target, payload, at)\nVALUES ('{{run_id}}', 'delivery', 'order_snapshots', '自检链路完成：{{workflow_name}}', '{{at}}');".into(),
                ..Default::default()
            },
            Step {
                id: "sc_summary".into(),
                name: "汇总".into(),
                kind: StepKind::Auto,
                agent_id: "finance".into(),
                instructions: "汇总本次写入行数与状态，交给工作台展示。".into(),
                inputs: "执行结果".into(),
                outputs: "运行记录".into(),
                approval: false,
                sla: "—".into(),
                enabled: true,
                sql_project_id: String::new(),
                sql: String::new(),
                ..Default::default()
            },
        ],
        updated_at: now_ms(),
    };

    let ddl = r#"CREATE TABLE IF NOT EXISTS agent_runs (
  run_id        TEXT PRIMARY KEY,
  workflow_id   TEXT NOT NULL,
  workflow_name TEXT NOT NULL,
  started_at    TEXT NOT NULL,
  status        TEXT NOT NULL,
  writes        INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS agent_writes (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id   TEXT NOT NULL,
  agent_id TEXT NOT NULL,
  target   TEXT NOT NULL,
  payload  TEXT NOT NULL,
  at       TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS order_snapshots (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id   TEXT NOT NULL,
  order_id TEXT NOT NULL,
  customer TEXT NOT NULL,
  amount   INTEGER NOT NULL,
  owned_by TEXT NOT NULL,
  at       TEXT NOT NULL
);"#;

    let notes = "## 这个库是做什么的\n\n工作台的运行库：每次工作流运行、每个 Agent 的写入，都落到这里，用来复盘「谁在什么时候写了什么」。\n\n## 怎么用\n\n1. 工作流的步骤类型选 `sql`，指定本项目和一条 SQL；\n2. 运行时内核用一条语句一条事务地执行，占位符 `{{run_id}}`、`{{at}}`、`{{order_id}}`、`{{customer}}`、`{{amount}}` 会被替换；\n3. 结果与执行耗时写进运行记录，失败原因写进 `sql_audit`。\n\n## 怎么写\n\n- 一次只写一条语句（分号结尾可以）；\n- `CREATE TABLE IF NOT EXISTS` 可以重复执行；改 DDL 后保存即增量应用；\n- 需要清空重建时，明确点「重建数据库」，不会自动删数据；\n- 禁止 `ATTACH`、`PRAGMA`、`VACUUM INTO`：项目库只在自己的目录里。\n\n## 作用\n\n把「Agent 的产出」变成可查询的数据：订单快照可对账，写入事件可审计，运行表可算成功率和耗时。";

    let sql_project = SqlProject {
        id: "sp_agent_ops".into(),
        name: "Agent 运行库".into(),
        purpose: "记录工作流运行、Agent 写入与订单快照".into(),
        dialect: "sqlite".into(),
        ddl: ddl.to_string(),
        notes: notes.to_string(),
        tables: vec![
            TableNote {
                name: "agent_runs".into(),
                purpose: "每次工作流运行一行：状态、写入次数，用来算成功率与耗时".into(),
                columns: vec![
                    ColumnNote {
                        name: "run_id".into(),
                        purpose: "运行主键（run_ 开头）".into(),
                    },
                    ColumnNote {
                        name: "workflow_id".into(),
                        purpose: "所属工作流".into(),
                    },
                    ColumnNote {
                        name: "status".into(),
                        purpose: "ok / paused / failed".into(),
                    },
                    ColumnNote {
                        name: "writes".into(),
                        purpose: "本次写入行数".into(),
                    },
                ],
            },
            TableNote {
                name: "agent_writes".into(),
                purpose: "Agent 产生的写入事件，用于审计与追责".into(),
                columns: vec![
                    ColumnNote {
                        name: "agent_id".into(),
                        purpose: "哪个部门 Agent 写的".into(),
                    },
                    ColumnNote {
                        name: "target".into(),
                        purpose: "写到哪张表 / 哪个对象".into(),
                    },
                    ColumnNote {
                        name: "payload".into(),
                        purpose: "写入内容摘要".into(),
                    },
                ],
            },
            TableNote {
                name: "order_snapshots".into(),
                purpose: "运行时的订单快照，供对账与复盘".into(),
                columns: vec![
                    ColumnNote {
                        name: "order_id".into(),
                        purpose: "订单号（P 开头）".into(),
                    },
                    ColumnNote {
                        name: "amount".into(),
                        purpose: "订单金额（元）".into(),
                    },
                ],
            },
        ],
        updated_at: now_ms(),
    };

    let mut workflows = vec![quote_workflow, selfcheck_workflow];
    apply_handoff_presets(&mut workflows);
    Studio {
        agents,
        workflows,
        sql_projects: vec![sql_project],
        runs: vec![],
        settings: default_settings(),
        customers: default_customers(),
        knowledge: vec![KnowledgeBase {
            id: "kb_manual".into(),
            name: "产品与工况手册".into(),
            purpose: "选型、台架、再生与报价口径；给 Agent 做检索上下文".into(),
            api: "ollama".into(),
            base_url: "http://127.0.0.1:11434".into(),
            model: "embeddinggemma-2:740m".into(),
            dim: 768,
            api_key: String::new(),
            notes: "embeddinggemma-2 原生 768 维；供应商不可用时自动退回本地哈希向量（结果标注来源），不会假装是 Gemma。".into(),
            updated_at: now_ms(),
        }],
        updated_at: now_ms(),
    }
}

/* ------------------------------------------------------------------ 运行 */

fn esc(value: &str) -> String {
    value.replace('\'', "''")
}

fn fill(template: &str, vars: &HashMap<String, String>) -> String {
    let mut out = template.to_string();
    for (k, v) in vars {
        out = out.replace(&format!("{{{{{k}}}}}"), v);
    }
    out
}

/// 运行一个工作流：顺序执行；审批步骤暂停；SQL 步骤真实写入。
pub fn run_workflow(
    store: &mut StudioStore,
    workflow_id: &str,
    context: Option<Value>,
) -> Result<RunRecord, String> {
    let wf = store
        .workflow(workflow_id)
        .cloned()
        .ok_or_else(|| format!("没有工作流 {workflow_id}"))?;
    if !wf.enabled {
        return Err(format!("工作流「{}」已停用", wf.name));
    }

    let run_id = uid("run_");
    let at = now_iso();
    let mut vars: HashMap<String, String> = HashMap::new();
    vars.insert("run_id".into(), run_id.clone());
    vars.insert("workflow_id".into(), wf.id.clone());
    vars.insert("workflow_name".into(), wf.name.clone());
    vars.insert("at".into(), at.clone());
    // 不写死演示客户：本次运行由调用方传入订单上下文；未传时保持空值。
    vars.insert("order_id".into(), String::new());
    vars.insert("customer".into(), String::new());
    vars.insert("amount".into(), "0".into());
    if let Some(Value::Object(map)) = &context {
        for (k, v) in map {
            let text = match v {
                Value::String(s) => s.clone(),
                other => other.to_string(),
            };
            vars.insert(k.clone(), text);
        }
    }

    let mut results: Vec<StepResult> = Vec::new();
    let mut writes = 0usize;
    let mut status = RunStatus::Ok;
    let mut used_project: Option<String> = None;

    for step in wf.steps.iter().filter(|s| s.enabled) {
        let started = std::time::Instant::now();
        match step.kind {
            StepKind::Sql => {
                let Some(project) = store.project(&step.sql_project_id).cloned() else {
                    results.push(StepResult {
                        step_id: step.id.clone(),
                        name: step.name.clone(),
                        kind: step.kind,
                        agent_id: step.agent_id.clone(),
                        status: "failed".into(),
                        detail: format!("SQL 项目 {} 不存在", step.sql_project_id),
                        changes: 0,
                        ms: 0.0,
                    });
                    status = RunStatus::Failed;
                    break;
                };
                let sql = fill(&step.sql, &vars);
                match store.sql_engine().execute(&project, &sql, &step.agent_id) {
                    Ok(res) => {
                        writes += res.changes;
                        used_project = Some(project.id.clone());
                        results.push(StepResult {
                            step_id: step.id.clone(),
                            name: step.name.clone(),
                            kind: step.kind,
                            agent_id: step.agent_id.clone(),
                            status: "ok".into(),
                            detail: format!(
                                "{} · 影响 {} 行 · {} ms",
                                project.name, res.changes, res.ms
                            ),
                            changes: res.changes,
                            ms: res.ms,
                        });
                    }
                    Err(e) => {
                        results.push(StepResult {
                            step_id: step.id.clone(),
                            name: step.name.clone(),
                            kind: step.kind,
                            agent_id: step.agent_id.clone(),
                            status: "failed".into(),
                            detail: e.clone(),
                            changes: 0,
                            ms: (started.elapsed().as_secs_f64() * 1000.0 * 100.0).round() / 100.0,
                        });
                        status = RunStatus::Failed;
                        break;
                    }
                }
            }
            StepKind::Approval => {
                results.push(StepResult {
                    step_id: step.id.clone(),
                    name: step.name.clone(),
                    kind: step.kind,
                    agent_id: step.agent_id.clone(),
                    status: "waiting".into(),
                    detail: format!("等待人工审批：{}", step.instructions),
                    changes: 0,
                    ms: 0.0,
                });
                status = RunStatus::Paused;
                break;
            }
            _ => {
                let detail = step
                    .instructions
                    .split('\n')
                    .next()
                    .unwrap_or("")
                    .chars()
                    .take(80)
                    .collect::<String>();
                results.push(StepResult {
                    step_id: step.id.clone(),
                    name: step.name.clone(),
                    kind: step.kind,
                    agent_id: step.agent_id.clone(),
                    status: "ok".into(),
                    detail,
                    changes: 0,
                    ms: (started.elapsed().as_secs_f64() * 1000.0 * 100.0).round() / 100.0,
                });
            }
        }
    }

    // 运行表：同一个库里有 agent_runs 就记一行（失败不影响主流程）
    if let Some(pid) = used_project {
        if let Some(project) = store.project(&pid).cloned() {
            let sql = format!(
                "INSERT OR REPLACE INTO agent_runs (run_id, workflow_id, workflow_name, started_at, status, writes) \
                 VALUES ('{}', '{}', '{}', '{}', '{}', {})",
                esc(&run_id),
                esc(&wf.id),
                esc(&wf.name),
                esc(&at),
                status.as_str(),
                writes
            );
            let _ = store.sql_engine().execute(&project, &sql, "studio");
        }
    }

    let run = RunRecord {
        id: run_id,
        workflow_id: wf.id,
        workflow_name: wf.name,
        at: now_ms(),
        status,
        steps: results,
        writes,
        context: context.unwrap_or_else(|| json!({})),
    };
    store.push_run(run.clone())?;
    Ok(run)
}

pub fn now_iso() -> String {
    ma_model::iso8601(now_ms())
}


fn unseal_doc(doc: &mut Studio, sb: &secrets::SecretBox) {
    for a in doc.agents.iter_mut() {
        a.provider.api_key = sb.unseal(&a.provider.api_key);
    }
    for k in doc.knowledge.iter_mut() {
        k.api_key = sb.unseal(&k.api_key);
    }
}

fn seal_doc(doc: &mut Studio, sb: &secrets::SecretBox) {
    for a in doc.agents.iter_mut() {
        a.provider.api_key = sb.seal(&a.provider.api_key);
    }
    for k in doc.knowledge.iter_mut() {
        k.api_key = sb.seal(&k.api_key);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn store(tag: &str) -> StudioStore {
        let dir = std::env::temp_dir().join(format!("ma-studio-test-{}-{tag}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        StudioStore::open(dir).expect("工作台应能初始化")
    }

    fn reset(tag: &str) -> StudioStore {
        let dir = std::env::temp_dir().join(format!("ma-studio-test-{}-{tag}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        StudioStore::open(dir).expect("工作台应能初始化")
    }

    #[test]
    fn seed_has_agents_rules_skills_workflows_and_sql() {
        let s = store("seed");
        let doc = s.doc();
        assert_eq!(doc.agents.len(), 8);
        assert!(doc.agents.iter().any(|a| a.id == "tech"));
        assert!(!doc.agents.iter().any(|a| a.id == "quality" || a.id == "rd"));
        assert!(doc.agents[0].rules.len() >= 3);
        assert!(doc.agents[0].skills.len() >= 3);
        assert_eq!(doc.workflows.len(), 2);
        assert_eq!(doc.sql_projects.len(), 1);
        assert!(doc.sql_projects[0].ddl.contains("order_snapshots"));
        assert!(doc.sql_projects[0].notes.contains("怎么用"));
        assert!(doc
            .agents
            .iter()
            .all(|a| a.system_prompt.contains("必须遵守")));
    }

    #[test]
    fn upsert_and_delete_round_trip() {
        let mut s = reset("crud");
        let mut agent = s.doc().agents[0].clone();
        agent.name = "客服 · 改过的名字".into();
        s.upsert_agent(agent).unwrap();
        assert_eq!(s.doc().agents[0].name, "客服 · 改过的名字");
        let n = s.doc().agents.len();
        s.delete_agent("cs").unwrap();
        assert_eq!(s.doc().agents.len(), n - 1);
        assert!(s
            .doc()
            .workflows
            .iter()
            .all(|w| w.steps.iter().all(|st| st.agent_id != "cs")));
    }

    #[test]
    fn selfcheck_workflow_writes_to_sqlite() {
        let mut s = reset("selfcheck");
        let run = run_workflow(&mut s, "wf_agent_selfcheck", None).expect("自检工作流可运行");
        assert_eq!(run.status, RunStatus::Ok);
        assert!(run.writes >= 2, "应写两行，实际 {}", run.writes);
        let project = s.project("sp_agent_ops").cloned().unwrap();
        let q = s
            .sql_engine()
            .execute(&project, "SELECT COUNT(*) FROM order_snapshots", "test")
            .unwrap();
        assert_eq!(q.rows[0][0], 1);
        let audit = s.sql_engine().audit_log(&project, 5).unwrap();
        assert!(audit.iter().any(|a| a.actor == "cs"));
        assert!(audit.iter().any(|a| a.actor == "delivery"));
        // agent_runs 也应有一行
        let runs = s
            .sql_engine()
            .execute(&project, "SELECT status, writes FROM agent_runs", "test")
            .unwrap();
        assert_eq!(runs.rows[0][0], "ok");
    }

    #[test]
    fn approval_workflow_pauses_after_snapshot_write() {
        let mut s = reset("paused");
        let run = run_workflow(&mut s, "wf_quote_to_delivery", None).unwrap();
        assert_eq!(run.status, RunStatus::Paused);
        assert!(run.writes >= 1);
        let last = run.steps.last().unwrap();
        assert_eq!(last.kind, StepKind::Approval);
        assert_eq!(last.status, "waiting");
        assert_eq!(s.doc().runs.len(), 1);
    }

    #[test]
    fn sql_project_crud_applies_ddl() {
        let mut s = reset("sqlcrud");
        let mut p = s.doc().sql_projects[0].clone();
        p.id = "sp_extra".into();
        p.name = "附加库".into();
        p.ddl = "CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY, body TEXT);".into();
        s.upsert_sql_project(p.clone()).unwrap();
        s.sql_engine()
            .execute(&p, "INSERT INTO notes (body) VALUES ('hello')", "test")
            .unwrap();
        let n = s
            .sql_engine()
            .execute(&p, "SELECT COUNT(*) FROM notes", "test")
            .unwrap();
        assert_eq!(n.rows[0][0], 1);
        s.delete_sql_project("sp_extra").unwrap();
        assert!(s.project("sp_extra").is_none());
        assert!(!s.sql_engine().db_path("sp_extra").exists());
    }

    #[test]
    fn posting_moves_the_person_and_keeps_the_account() {
        let mut doc = Studio::default();
        doc.agents.push(AgentSpec {
            id: "cs".into(),
            name: "客服".into(),
            staff: vec![Staff {
                id: "stf_1".into(),
                name: "李倩".into(),
                account: "cs01".into(),
                title: "客服".into(),
                enabled: true,
                ..Staff::default()
            }],
            ..AgentSpec::default()
        });
        doc.agents.push(AgentSpec {
            id: "finance".into(),
            name: "财务".into(),
            ..AgentSpec::default()
        });
        doc.post_staff("stf_1", "财务主管", "finance").unwrap();
        assert!(doc.agents[0].staff.is_empty());
        assert_eq!(doc.agents[1].staff[0].account, "cs01");
        assert_eq!(doc.agents[1].staff[0].title, "财务主管");
        doc.disable_staff("stf_1").unwrap();
        assert!(!doc.agents[1].staff[0].enabled);
        assert_eq!(doc.agents[1].staff[0].name, "李倩");
    }

    #[test]
    fn quote_workflow_follows_nine_stages_and_current_staff() {
        let mut wf = quote_workflow();
        apply_handoff_presets(std::slice::from_mut(&mut wf));
        let ids: Vec<&str> = wf.steps.iter().map(|s| s.id.as_str()).collect();
        assert_eq!(
            ids,
            vec![
                "st_intake",
                "st_snapshot",
                "st_tech",
                "st_procurement",
                "st_finance",
                "st_warehouse",
                "st_trial",
                "st_test",
                "st_mass",
                "st_ship"
            ]
        );
        for dept in [
            "cs",
            "tech",
            "procurement",
            "finance",
            "warehouse",
            "manufacturing",
            "delivery",
        ] {
            assert!(wf.steps.iter().any(|s| s.agent_id == dept), "工作流缺少岗位 {dept}");
        }
        assert!(wf.steps.iter().all(|s| s.agent_id != "rd" && s.agent_id != "quality"));
        let gates = wf
            .steps
            .iter()
            .filter(|s| s.approval && s.kind == StepKind::Approval)
            .count();
        assert_eq!(gates, 6, "六个环节要人工审批");
        assert!(wf
            .steps
            .iter()
            .all(|s| !s.handoff_to.is_empty() && !s.handoff_required.is_empty()));
        assert_eq!(default_staff("tech")[0].account, "tech01");
        assert_eq!(default_staff("tech")[0].name, "孙工");
    }

    #[test]
    fn legacy_seven_step_workflow_upgrades_in_place() {
        let mut doc = seed();
        let wf = doc
            .workflows
            .iter_mut()
            .find(|w| w.id == "wf_quote_to_delivery")
            .unwrap();
        wf.steps = [
            "st_intake",
            "st_snapshot",
            "st_quote",
            "st_bom",
            "st_trial",
            "st_release",
            "st_ship",
        ]
        .iter()
        .map(|id| Step {
            id: (*id).into(),
            name: "旧步骤".into(),
            ..Default::default()
        })
        .collect();
        upgrade_quote_workflow(&mut doc);
        let wf = doc
            .workflows
            .iter()
            .find(|w| w.id == "wf_quote_to_delivery")
            .unwrap();
        assert_eq!(wf.steps.len(), 10);
        assert_eq!(wf.steps[2].name, "技术分析");
        assert_eq!(wf.steps[2].agent_id, "tech");
        assert_eq!(wf.steps[5].name, "货物登记");
        assert_eq!(wf.steps[5].agent_id, "warehouse");
        assert_eq!(wf.steps[9].handoff_to, "cs");
        // 已是新版就不再改动
        upgrade_quote_workflow(&mut doc);
        let again = doc
            .workflows
            .iter()
            .find(|w| w.id == "wf_quote_to_delivery")
            .unwrap();
        assert_eq!(again.steps.len(), 10);
        assert_eq!(again.steps[3].handoff_to, "finance");
    }
}

#[cfg(test)]
mod secure_store_tests {
    use super::*;

    #[test]
    fn api_key_is_encrypted_at_rest() {
        let dir = std::env::temp_dir().join(format!("ma-store-enc-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let mut store = StudioStore::open(&dir).unwrap();
        let mut agent = store.doc().agents.iter().find(|a| a.id == "cs").unwrap().clone();
        agent.provider.api_key = "sk-demo-secret".into();
        store.upsert_agent(agent).unwrap();
        store.save().unwrap();
        let raw = std::fs::read_to_string(dir.join("studio.json")).unwrap();
        assert!(raw.contains("enc:v1:"), "studio.json 应包含密文");
        assert!(!raw.contains("sk-demo-secret"), "明文 Key 不应落盘");
        let reopened = StudioStore::open(&dir).unwrap();
        let a = reopened.doc().agents.iter().find(|a| a.id == "cs").unwrap();
        assert_eq!(a.provider.api_key, "sk-demo-secret");
        let _ = std::fs::remove_dir_all(&dir);
    }
}

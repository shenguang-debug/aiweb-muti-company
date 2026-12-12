//! 演示种子：由网页工程 `web/src/data/seed.ts` 导出成 JSON，内核直接反序列化。
//! 不手抄数据，避免两端口径漂移。

use ma_model::{now_ms, AppState};
use serde::Deserialize;

#[derive(Deserialize)]
pub struct Accounts {
    pub employee: Vec<Employee>,
    pub customer: Vec<Customer>,
}

#[derive(Deserialize)]
pub struct Employee {
    pub id: String,
    pub name: String,
    pub title: String,
    pub password: String,
}

#[derive(Deserialize)]
pub struct Customer {
    pub id: String,
    pub name: String,
    pub company: String,
    pub contact: String,
    pub phone: String,
    pub password: String,
}

#[derive(Deserialize)]
struct SeedFile {
    #[serde(rename = "SEED")]
    seed: AppState,
    #[serde(rename = "DEMO_ACCOUNTS")]
    accounts: Accounts,
}

fn seed_file() -> &'static SeedFile {
    static FILE: std::sync::OnceLock<SeedFile> = std::sync::OnceLock::new();
    FILE.get_or_init(|| {
        serde_json::from_str(include_str!("../data/seed.json"))
            .expect("state/data/seed.json 必须是网页工程导出的合法 JSON")
    })
}

/// 一份全新的演示状态（深拷贝；调用方随便改）。
pub fn fresh() -> AppState {
    let mut s = seed_file().seed.clone();
    // 内核自己起会话时间：种子里的是导出时的快照，演示时间线保持不变。
    s.created_at = now_ms();
    s
}

pub fn accounts() -> &'static Accounts {
    &seed_file().accounts
}

//! 登录会话落在本机 `var/sessions.json`。勾选「记住该设备」时 Cookie 保留 30 天，否则只跟浏览器窗口。

use ma_studio::LoginInfo;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::Path;

pub const MAX_AGE_SECS: i64 = 30 * 24 * 60 * 60;

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Meta {
    pub expires_at: i64,
    pub remember: bool,
}

#[derive(Serialize, Deserialize)]
struct Row {
    token: String,
    remember: bool,
    expires_at: i64,
    info: LoginInfo,
}

#[derive(Default, Serialize, Deserialize)]
struct File {
    sessions: Vec<Row>,
}

pub fn load(dir: &Path) -> (HashMap<String, LoginInfo>, HashMap<String, Meta>) {
    let now = ma_model::now_ms();
    let text = std::fs::read_to_string(dir.join("sessions.json")).unwrap_or_default();
    let file: File = serde_json::from_str(&text).unwrap_or_default();
    let mut sessions = HashMap::new();
    let mut meta = HashMap::new();
    for row in file.sessions {
        if row.expires_at <= now || row.token.is_empty() {
            continue;
        }
        meta.insert(
            row.token.clone(),
            Meta {
                expires_at: row.expires_at,
                remember: row.remember,
            },
        );
        sessions.insert(row.token, row.info);
    }
    (sessions, meta)
}

pub fn save(dir: &Path, sessions: &HashMap<String, LoginInfo>, meta: &HashMap<String, Meta>) {
    let rows: Vec<Row> = sessions
        .iter()
        .filter_map(|(token, info)| {
            let item = meta.get(token)?;
            Some(Row {
                token: token.clone(),
                remember: item.remember,
                expires_at: item.expires_at,
                info: info.clone(),
            })
        })
        .collect();
    if let Ok(text) = serde_json::to_string(&File { sessions: rows }) {
        let _ = std::fs::write(dir.join("sessions.json"), text);
    }
}

pub fn cookie(token: &str, remember: bool) -> String {
    if remember {
        format!("ma_sid={token}; Path=/; HttpOnly; SameSite=Strict; Max-Age={MAX_AGE_SECS}")
    } else {
        format!("ma_sid={token}; Path=/; HttpOnly; SameSite=Strict")
    }
}

pub fn expiry_ms() -> i64 {
    ma_model::now_ms() + MAX_AGE_SECS * 1000
}

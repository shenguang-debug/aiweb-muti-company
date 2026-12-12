//! 监控：把每次对话（谁问的、哪个部门、调了哪些工具、耗时）留档，供管理员在建设台查看。

use serde::{Deserialize, Serialize};
use std::path::PathBuf;

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct ToolTrace {
    pub id: String,
    pub name: String,
    pub ms: f64,
    pub ok: bool,
    pub cached: bool,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct ChatEntry {
    pub id: String,
    pub at: i64,
    /// owner | employee | visitor
    pub role: String,
    pub name: String,
    pub staff_id: String,
    pub customer_id: String,
    pub dept_id: String,
    pub dept_name: String,
    pub question: String,
    pub answer: String,
    pub model: String,
    pub used: bool,
    pub latency_ms: f64,
    pub context_chars: usize,
    pub sources: usize,
    pub tools: Vec<ToolTrace>,
    pub error: String,
}

#[derive(Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
struct File {
    chats: Vec<ChatEntry>,
}

pub struct Monitor {
    path: PathBuf,
    pub chats: Vec<ChatEntry>,
}

impl Monitor {
    pub fn open(var_dir: impl Into<PathBuf>) -> Monitor {
        let dir = var_dir.into();
        let path = dir.join("chats.json");
        let chats = std::fs::read_to_string(&path)
            .ok()
            .and_then(|s| serde_json::from_str::<File>(&s).ok())
            .map(|f| f.chats)
            .unwrap_or_default();
        Monitor { path, chats }
    }

    pub fn push(&mut self, entry: ChatEntry) {
        self.chats.insert(0, entry);
        if self.chats.len() > 500 {
            self.chats.truncate(500);
        }
        self.save();
    }

    fn save(&self) {
        let file = File {
            chats: self.chats.clone(),
        };
        if let Ok(text) = serde_json::to_string_pretty(&file) {
            let tmp = self.path.with_extension("json.tmp");
            if std::fs::write(&tmp, text).is_ok() {
                let _ = std::fs::rename(&tmp, &self.path);
            }
        }
    }
}

pub fn now_ms() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

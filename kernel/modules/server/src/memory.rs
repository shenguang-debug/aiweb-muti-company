//! 长期记忆与对话上下文。
//!
//! 参考 Hermes Agent 的做法：把「值得长期记住的事」和「最近说过的话」分开存——
//! 记忆条目按 agent / 使用者分区，对话只保留最近若干轮；每次对话前检索相关记忆，
//! 连同最近对话一起注入上下文，答完再把这一轮写回。全部落在 `var/memory.json`。

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct MemoryItem {
    pub id: String,
    pub at: i64,
    /// agent（只给这个 agent 用）/ owner（只给这个人用）/ global（这个 agent 的所有人）
    pub scope: String,
    pub owner: String,
    pub agent_id: String,
    pub text: String,
    pub hits: u64,
    /// 768 维（embeddinggemma-2）；为空表示写入时嵌入不可用
    pub vec: Vec<f32>,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Turn {
    pub at: i64,
    pub owner: String,
    pub agent_id: String,
    /// user | assistant
    pub role: String,
    pub text: String,
}

#[derive(Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
struct File {
    items: Vec<MemoryItem>,
    turns: Vec<Turn>,
}

pub struct MemoryStore {
    path: PathBuf,
    items: Vec<MemoryItem>,
    turns: Vec<Turn>,
}

impl MemoryStore {
    pub fn open(dir: impl Into<PathBuf>) -> MemoryStore {
        let dir = dir.into();
        let path = dir.join("memory.json");
        let mut file = std::fs::read_to_string(&path)
            .ok()
            .and_then(|s| serde_json::from_str::<File>(&s).ok())
            .unwrap_or_default();
        // 老记录里可能存了模型报错，读入时清掉括号里的技术细节
        for turn in file.turns.iter_mut() {
            if let Some(cut) = turn.text.find("（未调用模型：") {
                turn.text.truncate(cut);
            }
        }
        MemoryStore {
            path,
            items: file.items,
            turns: file.turns,
        }
    }

    fn save(&self) {
        let file = File {
            items: self.items.clone(),
            turns: self.turns.clone(),
        };
        if let Ok(text) = serde_json::to_string(&file) {
            let tmp = self.path.with_extension("json.tmp");
            if std::fs::write(&tmp, text).is_ok() {
                let _ = std::fs::rename(&tmp, &self.path);
            }
        }
    }

    pub fn items(&self) -> &[MemoryItem] {
        &self.items
    }

    /// 某 agent + 使用者的可见记忆。
    pub fn visible(&self, agent_id: &str, owner: &str) -> Vec<MemoryItem> {
        self.items
            .iter()
            .filter(|m| m.agent_id == agent_id && (m.scope != "owner" || m.owner == owner))
            .cloned()
            .collect()
    }

    pub fn remember(&mut self, agent_id: &str, owner: &str, scope: &str, text: &str, vec: Vec<f32>) {
        let text = text.trim();
        if text.is_empty() {
            return;
        }
        let scope = if scope.is_empty() { "agent" } else { scope };
        let scope = if scope == "owner" && owner.is_empty() { "agent" } else { scope };
        let key = normalize(text);
        if let Some(existing) = self
            .items
            .iter_mut()
            .find(|m| m.agent_id == agent_id && m.scope == scope && normalize(&m.text) == key)
        {
            existing.at = now_ms();
            existing.hits += 1;
            if !vec.is_empty() {
                existing.vec = vec;
            }
            self.save();
            return;
        }
        let at = now_ms();
        self.items.push(MemoryItem {
            id: format!("mem_{at}_{}", self.items.len() % 1000),
            at,
            scope: scope.to_string(),
            owner: owner.to_string(),
            agent_id: agent_id.to_string(),
            text: text.chars().take(600).collect(),
            hits: 0,
            vec,
        });
        if self.items.len() > 600 {
            self.items.sort_by(|a, b| b.at.cmp(&a.at));
            self.items.truncate(600);
        }
        self.save();
    }

    /// 改一条记忆的可查看对象：agent / global / owner。
    pub fn set_scope(&mut self, id: &str, scope: &str, owner: &str) -> bool {
        let scope = match scope {
            "global" => "global",
            "owner" if !owner.trim().is_empty() => "owner",
            _ => "agent",
        };
        let Some(item) = self.items.iter_mut().find(|m| m.id == id) else {
            return false;
        };
        item.scope = scope.to_string();
        item.owner = if scope == "owner" { owner.trim().to_string() } else { String::new() };
        self.save();
        true
    }

    pub fn all_for_agent(&self, agent_id: &str) -> Vec<MemoryItem> {
        let mut list: Vec<MemoryItem> = self
            .items
            .iter()
            .filter(|m| m.agent_id == agent_id)
            .cloned()
            .collect();
        list.sort_by(|a, b| b.at.cmp(&a.at));
        list
    }

    pub fn clear_history(&mut self, owner: &str, agent_id: &str) {
        self.turns
            .retain(|t| !(t.owner == owner && t.agent_id == agent_id));
        self.save();
    }

    pub fn forget(&mut self, id: &str) -> bool {
        let before = self.items.len();
        self.items.retain(|m| m.id != id);
        let removed = self.items.len() != before;
        if removed {
            self.save();
        }
        removed
    }

    pub fn push_turn(&mut self, owner: &str, agent_id: &str, role: &str, text: &str) {
        if text.trim().is_empty() {
            return;
        }
        let clean = text
            .split("（未调用模型：")
            .next()
            .unwrap_or(text)
            .trim_end();
        self.turns.push(Turn {
            at: now_ms(),
            owner: owner.to_string(),
            agent_id: agent_id.to_string(),
            role: role.to_string(),
            text: clean.chars().take(1200).collect(),
        });
        if self.turns.len() > 4000 {
            self.turns.drain(0..800);
        }
        self.save();
    }

    pub fn history(&self, owner: &str, agent_id: &str, limit: usize) -> Vec<Turn> {
        let mut out: Vec<Turn> = self
            .turns
            .iter()
            .filter(|t| t.owner == owner && t.agent_id == agent_id)
            .cloned()
            .collect();
        let skip = out.len().saturating_sub(limit);
        out.drain(0..skip);
        out
    }

    pub fn agent_turns(&self, agent_id: &str, limit: usize) -> Vec<Turn> {
        let mut out: Vec<Turn> = self
            .turns
            .iter()
            .filter(|t| t.agent_id == agent_id)
            .cloned()
            .collect();
        let skip = out.len().saturating_sub(limit);
        out.drain(0..skip);
        out
    }

    /// 检索：有向量按余弦取前 k。嵌入不可用时按二字窗口打分，不退回「只取最近」。
    pub fn recall(
        &self,
        agent_id: &str,
        owner: &str,
        query: Option<&[f32]>,
        query_text: &str,
        k: usize,
    ) -> Vec<MemoryItem> {
        let mut list = self.visible(agent_id, owner);
        if let Some(q) = query {
            let mut vec_hits: Vec<MemoryItem> = list
                .iter()
                .filter(|m| !m.vec.is_empty() && m.vec.len() == q.len())
                .cloned()
                .collect();
            if !vec_hits.is_empty() {
                vec_hits.sort_by(|a, b| {
                    cosine(&b.vec, q)
                        .partial_cmp(&cosine(&a.vec, q))
                        .unwrap_or(std::cmp::Ordering::Equal)
                });
                vec_hits.truncate(k);
                return vec_hits;
            }
        }
        let q = query_text.trim().to_lowercase();
        if !q.is_empty() {
            list.sort_by(|a, b| {
                text_score(&q, &b.text.to_lowercase())
                    .cmp(&text_score(&q, &a.text.to_lowercase()))
                    .then(b.at.cmp(&a.at))
            });
            list.retain(|m| text_score(&q, &m.text.to_lowercase()) > 0);
            list.truncate(k);
            return list;
        }
        list.sort_by(|a, b| b.at.cmp(&a.at));
        list.truncate(k);
        list
    }

    pub fn context_for(
        &self,
        agent_id: &str,
        owner: &str,
        query: Option<&[f32]>,
        query_text: &str,
        mem_chars: usize,
        hist_chars: usize,
    ) -> (String, String) {
        let mut mem = String::new();
        for item in self.recall(agent_id, owner, query, query_text, 5) {
            if mem.chars().count() + item.text.chars().count() > mem_chars {
                break;
            }
            mem.push_str("· ");
            mem.push_str(item.text.trim());
            mem.push('\n');
        }
        let mut hist = String::new();
        let turns = self.history(owner, agent_id, 8);
        let mut lines: Vec<String> = Vec::new();
        for t in &turns {
            lines.push(format!(
                "{}：{}",
                if t.role == "user" { "用户" } else { "助理" },
                t.text.replace('\n', " ")
            ));
        }
        // 从新往旧拼，保证留下最近的话
        for line in lines.iter().rev() {
            if hist.chars().count() + line.chars().count() > hist_chars {
                break;
            }
            hist.insert_str(0, &format!("{line}\n"));
        }
        (mem, hist)
    }
}

fn normalize(s: &str) -> String {
    s.chars()
        .filter(|c| !c.is_whitespace() && !"，。；：、！？,.!?;:".contains(*c))
        .collect::<String>()
        .to_lowercase()
}

fn cosine(a: &[f32], b: &[f32]) -> f32 {
    a.iter().zip(b).map(|(x, y)| x * y).sum()
}

/// 二字窗口重合数。整句包含时给高分。
pub(crate) fn text_score(query: &str, hay: &str) -> i32 {
    if query.is_empty() {
        return 0;
    }
    if hay.contains(query) {
        return 100;
    }
    let chars: Vec<char> = query.chars().collect();
    let mut score = 0;
    for window in chars.windows(2) {
        let gram: String = window.iter().collect();
        if hay.contains(&gram) {
            score += 1;
        }
    }
    score
}

pub fn now_ms() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

/// 判断一句话是否值得长期记住（参考 Hermes：只记稳定事实与约定，不记寒暄）。
pub fn worth_remembering(text: &str) -> bool {
    const MARKS: [&str; 14] = [
        "记住", "以后", "今后", "我们规定", "约定", "必须", "禁止", "只能", "不要", "不卖",
        "只做", "口径是", "标准是", "默认用",
    ];
    let t = text.trim();
    t.chars().count() >= 6 && MARKS.iter().any(|m| t.contains(m))
}

/// 从对话里抽一条可存储的记忆（截到一句话，去掉客套）。
pub fn extract_memory(text: &str) -> Option<String> {
    if !worth_remembering(text) {
        return None;
    }
    let mut cleaned = text.trim().to_string();
    for prefix in ["记住：", "记住:", "记住，", "记住,", "以后都", "以后", "今后"] {
        if let Some(rest) = cleaned.strip_prefix(prefix) {
            cleaned = rest.trim().to_string();
        }
    }
    Some(cleaned.chars().take(300).collect())
}

/// 记忆条目按 agent 分组统计（给建设台看）。
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn recall_without_vectors_prefers_overlap() {
        let dir = std::env::temp_dir().join(format!("ma-mem-{}-{}", std::process::id(), now_ms()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let mut store = MemoryStore::open(&dir);
        store.remember("cs", "", "agent", "矿卡客户只推箱式侧抽", vec![]);
        store.remember("cs", "", "agent", "报价必须带清灰工时", vec![]);
        let hits = store.recall("cs", "staff:1", None, "矿卡怎么选", 2);
        assert_eq!(hits.first().map(|m| m.text.as_str()), Some("矿卡客户只推箱式侧抽"));
        let _ = std::fs::remove_dir_all(&dir);
    }
}

pub fn stats(items: &[MemoryItem]) -> HashMap<String, usize> {
    let mut map = HashMap::new();
    for item in items {
        *map.entry(item.agent_id.clone()).or_insert(0) += 1;
    }
    map
}

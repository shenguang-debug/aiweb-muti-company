//! 每个 agent 独立记忆：短期对话 + 长期事实，落在 agent 目录 `memory/state.json`。

use serde::{Deserialize, Serialize};
use std::path::PathBuf;

use crate::sandbox::Sandbox;
use crate::types::{now_ms, uid};

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Fact {
    pub id: String,
    pub at: i64,
    pub text: String,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Turn {
    pub at: i64,
    pub role: String,
    pub text: String,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
struct File {
    facts: Vec<Fact>,
    turns: Vec<Turn>,
}

pub struct Memory {
    path: PathBuf,
    max_facts: usize,
    max_turns: usize,
    facts: Vec<Fact>,
    turns: Vec<Turn>,
}

impl Memory {
    pub fn open(sandbox: &Sandbox, max_facts: usize, max_turns: usize) -> Result<Memory, String> {
        let path = sandbox.resolve("memory/state.json")?;
        let file = std::fs::read_to_string(&path)
            .ok()
            .and_then(|s| serde_json::from_str::<File>(&s).ok())
            .unwrap_or_default();
        Ok(Memory {
            path,
            max_facts: if max_facts == 0 { 200 } else { max_facts },
            max_turns: if max_turns == 0 { 20 } else { max_turns },
            facts: file.facts,
            turns: file.turns,
        })
    }

    fn save(&self) {
        let file = File {
            facts: self.facts.clone(),
            turns: self.turns.clone(),
        };
        if let Ok(s) = serde_json::to_string_pretty(&file) {
            if let Some(dir) = self.path.parent() {
                let _ = std::fs::create_dir_all(dir);
            }
            let tmp = self.path.with_extension("json.tmp");
            if std::fs::write(&tmp, s).is_ok() {
                let _ = std::fs::rename(&tmp, &self.path);
            }
        }
    }

    pub fn remember(&mut self, text: &str) -> Fact {
        let text = text.trim().chars().take(600).collect::<String>();
        if let Some(f) = self.facts.iter_mut().find(|f| f.text == text) {
            f.at = now_ms();
            let out = f.clone();
            self.save();
            return out;
        }
        let fact = Fact {
            id: uid("fact_"),
            at: now_ms(),
            text,
        };
        self.facts.push(fact.clone());
        if self.facts.len() > self.max_facts {
            self.facts.sort_by(|a, b| b.at.cmp(&a.at));
            self.facts.truncate(self.max_facts);
        }
        self.save();
        fact
    }

    pub fn add_turn(&mut self, role: &str, text: &str) {
        self.turns.push(Turn {
            at: now_ms(),
            role: role.into(),
            text: text.chars().take(1200).collect(),
        });
        if self.turns.len() > self.max_turns {
            let drop = self.turns.len() - self.max_turns;
            self.turns.drain(0..drop);
        }
        self.save();
    }

    pub fn facts(&self) -> &[Fact] {
        &self.facts
    }

    pub fn turns(&self) -> &[Turn] {
        &self.turns
    }

    /// 关键词/字窗口打分，取前 k 条；没有查询就按时间取最近的。
    pub fn recall(&self, query: &str, k: usize) -> Vec<Fact> {
        if self.facts.is_empty() {
            return Vec::new();
        }
        let q = query.trim().to_lowercase();
        let mut scored: Vec<(i32, &Fact)> = self
            .facts
            .iter()
            .map(|f| (score(&q, &f.text.to_lowercase()), f))
            .collect();
        scored.sort_by(|a, b| b.0.cmp(&a.0).then(b.1.at.cmp(&a.1.at)));
        scored
            .into_iter()
            .filter(|(s, _)| q.is_empty() || *s > 0)
            .take(k)
            .map(|(_, f)| f.clone())
            .collect()
    }

    pub fn context(&self, query: &str, k: usize, max_chars: usize) -> String {
        let mut out = String::new();
        if !self.facts.is_empty() {
            out.push_str("## 长期记忆\n");
            for f in self.recall(query, k) {
                if out.chars().count() + f.text.chars().count() > max_chars {
                    break;
                }
                out.push_str(&format!("- {}\n", f.text));
            }
        }
        if !self.turns.is_empty() {
            out.push_str("\n## 最近对话\n");
            for t in self.turns.iter().rev().take(6).collect::<Vec<_>>().into_iter().rev() {
                out.push_str(&format!(
                    "- {}：{}\n",
                    if t.role == "user" { "用户" } else { "助理" },
                    t.text.replace('\n', " ")
                ));
            }
        }
        out
    }
}

/// 用户明确说「记住 / 以后 / 必须」时才落长期记忆。
pub fn worth_remembering(text: &str) -> bool {
    let t = text.trim();
    ["记住", "以后", "今后", "必须", "禁止", "规定", "口径是"]
        .iter()
        .any(|k| t.contains(k))
}

fn score(query: &str, hay: &str) -> i32 {
    if query.is_empty() {
        return 1;
    }
    if hay.contains(query) {
        return 100;
    }
    let chars: Vec<char> = query.chars().collect();
    let mut s = 0;
    for w in chars.windows(2) {
        let g: String = w.iter().collect();
        if hay.contains(&g) {
            s += 1;
        }
    }
    s
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn remembers_and_recalls() {
        let dir = std::env::temp_dir().join(format!("agentk-mem-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let sb = Sandbox::new(&dir, vec!["memory".into()]).unwrap();
        let mut m = Memory::open(&sb, 10, 4).unwrap();
        m.remember("矿卡客户只推箱式侧抽");
        m.remember("报价必须带清灰工时");
        let hits = m.recall("矿卡 怎么选", 2);
        assert!(!hits.is_empty());
        assert!(hits[0].text.contains("矿卡"));
        m.add_turn("user", "你好");
        assert_eq!(m.turns().len(), 1);
    }
}

//! 管理员 agent 的后台工作：把新聊天按部门压缩进记忆，把已完成账单压缩成经验。
//!
//! - 每 20 秒跑一次（serve 里起线程），启动后先跑一次
//! - 游标存 `var/summary.json`：`lastAt`（已总结到的时间）+ `bills`（已压缩的账单号）
//! - 聊天总结写到对应部门的 agent 记忆里（scope=agent），部门名写进正文
//! - 完成账单写到管理员 agent 的记忆里（scope=agent），供它回答「做过哪些单」

use crate::appdb::AppDb;
use crate::memory::MemoryStore;
use crate::Ctx;
use ma_model::iso8601;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::PathBuf;

#[derive(Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
struct Cursor {
    last_at: i64,
    bills: Vec<String>,
}

fn cursor_path(ctx: &Ctx) -> PathBuf {
    // var 目录 = portal_root 的兄弟？Ctx 没存 var，用 appdb 的 sql 目录往上找
    ctx.appdb.sql_dir().parent().unwrap_or(&ctx.appdb.sql_dir()).join("summary.json")
}

fn load_cursor(path: &PathBuf) -> Cursor {
    std::fs::read_to_string(path)
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

fn save_cursor(path: &PathBuf, c: &Cursor) {
    if let Ok(s) = serde_json::to_string_pretty(c) {
        let tmp = path.with_extension("json.tmp");
        if std::fs::write(&tmp, s).is_ok() {
            let _ = std::fs::rename(&tmp, path);
        }
    }
}

/// 压缩一次：返回（聊天条数, 新增账单数）。
pub fn run(ctx: &Ctx) -> (usize, usize) {
    let path = cursor_path(ctx);
    let mut cursor = load_cursor(&path);
    let (dept_names, agent_ids) = {
        let studio = ctx.studio.lock().unwrap_or_else(|e| e.into_inner());
        let doc = studio.doc();
        let names: BTreeMap<String, String> = doc
            .agents
            .iter()
            .map(|a| (a.id.clone(), a.name.clone()))
            .collect();
        (names, ())
    };
    let _ = agent_ids;

    // 1) 新聊天 → 按部门压缩
    let chats = ctx.appdb.chats(300);
    let mut grouped: BTreeMap<String, Vec<String>> = BTreeMap::new();
    let mut new_count = 0usize;
    let mut max_at = cursor.last_at;
    for c in chats.iter().rev() {
        if c.at <= cursor.last_at {
            continue;
        }
        new_count += 1;
        max_at = max_at.max(c.at);
        let dept = if c.dept_name.is_empty() {
            c.dept_id.clone()
        } else {
            c.dept_name.clone()
        };
        grouped.entry(format!("{}|{}", c.dept_id, dept)).or_default().push(format!(
            "{}问「{}」答「{}」",
            if c.name.is_empty() { "使用者".into() } else { c.name.clone() },
            clip(&strip_prices(&c.question), 40),
            clip(&strip_prices(&c.answer), 60)
        ));
    }
    let mut stored = 0usize;
    for (key, lines) in &grouped {
        let (dept_id, dept_name) = key.split_once('|').unwrap_or((key.as_str(), key.as_str()));
        if !dept_names.contains_key(dept_id) {
            continue;
        }
        let text = format!(
            "【{}】{} 条对话（{}）：{}",
            dept_name,
            lines.len(),
            iso8601(max_at),
            lines.iter().take(6).cloned().collect::<Vec<_>>().join("；")
        );
        let vec = crate::routes::embed_for_agent(ctx, dept_id, &text).unwrap_or_default();
        let mut mem = ctx.memory.lock().unwrap_or_else(|e| e.into_inner());
        mem.remember(dept_id, "", "agent", &text, vec);
        stored += 1;
    }
    if new_count > 0 {
        cursor.last_at = max_at;
    }

    // 2) 已完成账单 → 管理员记忆
    let mut added = 0usize;
    let bills = ctx.appdb.bills(None).unwrap_or_default();
    for b in bills.iter() {
        let done = b.status == "done";
        let key = b.bill_id.clone();
        if !done || key.is_empty() || cursor.bills.contains(&key) {
            continue;
        }
        let text = format!(
            "【已完成账单】{} · {} · {} 套 · 金额 ¥{} · 阶段 {} · 交期 {} · 客户 {}（{}）",
            b.bill_id,
            b.product,
            b.amount,
            b.purchase_amount,
            if b.stage.is_empty() { "已完成" } else { &b.stage },
            crate::routes::fmt_day(b.estimated_delivery_time),
            b.company,
            b.contact
        );
        let vec = crate::routes::embed_for_agent(ctx, "admin", &text).unwrap_or_default();
        let mut mem = ctx.memory.lock().unwrap_or_else(|e| e.into_inner());
        mem.remember("admin", "", "agent", &text, vec);
        cursor.bills.push(key);
        added += 1;
    }
    if added > 0 && cursor.bills.len() > 500 {
        let drop = cursor.bills.len() - 500;
        cursor.bills.drain(0..drop);
    }

    save_cursor(&path, &cursor);
    (stored, added)
}

/// 历史回答里的金额可能已经过期：进记忆前把数字抹掉，只留「¥…」。
fn strip_prices(s: &str) -> String {
    let chars: Vec<char> = s.chars().collect();
    let mut out = String::new();
    let mut i = 0;
    while i < chars.len() {
        if chars[i] == '¥' || chars[i] == '￥' {
            let mut j = i + 1;
            while j < chars.len()
                && (chars[j].is_ascii_digit() || chars[j] == ',' || chars[j] == '.')
            {
                j += 1;
            }
            if j > i + 1 {
                out.push_str("¥…");
                i = j;
                continue;
            }
        }
        out.push(chars[i]);
        i += 1;
    }
    out
}

fn clip(s: &str, n: usize) -> String {
    let mut out: String = s.chars().take(n).collect();
    if s.chars().count() > n {
        out.push('…');
    }
    out
}

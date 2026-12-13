//! 部门助手的两份笔记，做法对齐 Hermes：
//! MEMORY.md 是助手自己的笔记，USER.md 是用户画像。
//! 一次任务做完，再在 skills/<部门>/task-*/SKILL.md 留一份步骤。
//! 笔记里不抄价格、交期、质保和验收标准。

use ma_studio::Rule;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

const MEMORY_HEADER: &str = "# 记忆\n\n助手笔记。一条一条用 § 分开。不写未确认的价格、交期、质保和验收标准。";
const USER_HEADER: &str = "# 用户画像\n\n这个部门常打交道的人。只记称呼和职责，不记账号和口令。";

fn safe_id(id: &str) -> String {
    let cleaned: String = id
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '_' || c == '-' { c } else { '_' })
        .collect();
    if cleaned.is_empty() { "dept".into() } else { cleaned }
}

fn dir_of(var_dir: &Path, agent_id: &str) -> PathBuf {
    var_dir.join("memories").join(safe_id(agent_id))
}

fn read_text(path: &Path) -> String {
    fs::read_to_string(path).unwrap_or_default().replace("\u{feff}", "")
}

fn clip_line(text: &str, n: usize) -> String {
    let flat: String = text
        .chars()
        .map(|c| if c.is_control() { ' ' } else { c })
        .collect::<String>()
        .replace("---", "—");
    flat.split_whitespace().collect::<Vec<_>>().join(" ").chars().take(n).collect()
}

fn rule_body(rules: &[Rule], kind: &str) -> String {
    let (id, title) = if kind == "user" { ("user", "USER") } else { ("memory", "MEMORY") };
    if let Some(hit) = rules.iter().find(|r| r.id == id || r.title == title) {
        return hit.content.clone();
    }
    if kind == "user" {
        return String::new();
    }
    rules
        .iter()
        .filter(|r| r.enabled && r.id != "user" && r.title != "USER")
        .map(|r| r.content.trim())
        .filter(|t| !t.is_empty())
        .collect::<Vec<_>>()
        .join("\n")
}

pub fn read_pair(var_dir: &Path, agent_id: &str) -> (String, String) {
    let dir = dir_of(var_dir, agent_id);
    (read_text(&dir.join("MEMORY.md")), read_text(&dir.join("USER.md")))
}

pub fn save_editor(var_dir: &Path, agent_id: &str, rules: &[Rule]) {
    let dir = dir_of(var_dir, agent_id);
    if fs::create_dir_all(&dir).is_err() {
        return;
    }
    let memory = rule_body(rules, "memory");
    let user = rule_body(rules, "user");
    let memory = if memory.trim().is_empty() { MEMORY_HEADER.to_string() } else { memory };
    let user = if user.trim().is_empty() { USER_HEADER.to_string() } else { user };
    let _ = fs::write(dir.join("MEMORY.md"), keep_task_lines(&dir.join("MEMORY.md"), &memory));
    let _ = fs::write(dir.join("USER.md"), keep_task_lines(&dir.join("USER.md"), &user));
}

fn keep_task_lines(path: &Path, incoming: &str) -> String {
    let existing = read_text(path);
    let mut out = incoming.trim().to_string();
    for part in existing.split("\n§\n").skip(1) {
        let part = part.trim();
        if part.is_empty() || out.contains(part) {
            continue;
        }
        out.push_str("\n§\n");
        out.push_str(part);
    }
    out.push('\n');
    out
}

fn append_entry(path: &Path, header: &str, entry: &str) {
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let mut text = read_text(path);
    if text.trim().is_empty() {
        text = header.to_string();
    }
    text.push_str("\n§\n");
    text.push_str(entry.trim());
    let mut parts: Vec<String> = text.split("\n§\n").map(|s| s.trim().to_string()).filter(|s| !s.is_empty()).collect();
    if parts.len() > 12 {
        let head = parts[0].clone();
        let tail = parts.split_off(parts.len() - 11);
        parts = vec![head];
        parts.extend(tail);
    }
    let _ = fs::write(path, parts.join("\n§\n"));
    let _ = fs::write(path, read_text(path).trim().to_string() + "\n");
}

pub fn prompt_block(skills_dir: &Path, agent_id: &str, rules: &[Rule]) -> String {
    let var_dir = skills_dir.parent().unwrap_or(skills_dir);
    let dir = dir_of(var_dir, agent_id);
    let memory_path = dir.join("MEMORY.md");
    let user_path = dir.join("USER.md");
    if !memory_path.exists() {
        let seeded = rule_body(rules, "memory");
        if !seeded.trim().is_empty() {
            if fs::create_dir_all(&dir).is_ok() {
                let _ = fs::write(&memory_path, seeded);
            }
        }
    }
    if !user_path.exists() {
        let seeded = rule_body(rules, "user");
        if !seeded.trim().is_empty() {
            if fs::create_dir_all(&dir).is_ok() {
                let _ = fs::write(&user_path, seeded);
            }
        }
    }
    let memory = read_text(&memory_path);
    let user = read_text(&user_path);
    let mut out = String::new();
    if !memory.trim().is_empty() {
        out.push_str("\n\n【记忆】\n下面是这个部门助手自己的笔记，是上次留下的，不是本轮新确认的参数。\n");
        out.push_str(memory.trim());
        out.push('\n');
    }
    if !user.trim().is_empty() {
        out.push_str("\n【用户画像】\n只用来认人，不代替权限，也不包含口令。\n");
        out.push_str(user.trim());
        out.push('\n');
    }
    out
}

pub fn recent_skills(skills_dir: &Path, agent_id: &str) -> String {
    let root = skills_dir.join(safe_id(agent_id));
    let Ok(entries) = fs::read_dir(&root) else {
        return String::new();
    };
    let mut files: Vec<(SystemTime, PathBuf)> = Vec::new();
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        if !name.starts_with("task-") {
            continue;
        }
        let path = entry.path().join("SKILL.md");
        if !path.is_file() {
            continue;
        }
        let stamp = entry.metadata().and_then(|m| m.modified()).unwrap_or(UNIX_EPOCH);
        files.push((stamp, path));
    }
    files.sort_by(|a, b| b.0.cmp(&a.0));
    let mut out = String::new();
    for (_, path) in files.into_iter().take(3) {
        let body = read_text(&path);
        if body.trim().is_empty() {
            continue;
        }
        let clipped: String = body.chars().take(900).collect();
        out.push_str("\n## 任务技能\n");
        out.push_str(&clipped);
        out.push('\n');
    }
    out
}

pub fn note_task(var_dir: &Path, agent_id: &str, question: &str, tools: &[&str], who: &str) {
    let question = question.trim();
    if question.chars().count() < 4 {
        return;
    }
    let dir = dir_of(var_dir, agent_id);
    let q = clip_line(question, 80);
    let used = if tools.is_empty() {
        "没有调用工具".to_string()
    } else {
        tools.iter().map(|t| clip_line(t, 24)).collect::<Vec<_>>().join("、")
    };
    append_entry(
        &dir.join("MEMORY.md"),
        MEMORY_HEADER,
        &format!("完成一次任务。问：{q}。用过：{used}。只记步骤，不记数字。"),
    );
    let who = clip_line(who, 40);
    if !who.is_empty() {
        let user_path = dir.join("USER.md");
        let existing = read_text(&user_path);
        if !existing.contains(&who) {
            append_entry(
                &user_path,
                USER_HEADER,
                &format!("协作过的人：{who}。只记称呼，不记账号和口令。"),
            );
        }
    }
    let stamp = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0);
    let skill_dir = var_dir.join("skills").join(safe_id(agent_id)).join(format!("task-{stamp}"));
    if fs::create_dir_all(&skill_dir).is_err() {
        return;
    }
    let body = format!(
        "---\nname: task\ndescription: 助手做完一次任务后留下的步骤，不把当时的数字当成参数。\n---\n\n# 步骤\n\n- 问：{q}\n- 用过：{used}\n- 先对工具结果，再回答。缺的写待确认。\n- 价格、交期、质保和验收标准不写进这份技能。\n"
    );
    let _ = fs::write(skill_dir.join("SKILL.md"), body);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finished_task_writes_skill_and_two_notes() {
        let dir = std::env::temp_dir().join(format!("ma-notes-{}-{}", std::process::id(), line!()));
        let _ = fs::remove_dir_all(&dir);
        note_task(&dir, "cs", "这张单现在到哪一步", &["查账单"], "李倩");
        let memory = read_text(&dir.join("memories/cs/MEMORY.md"));
        let user = read_text(&dir.join("memories/cs/USER.md"));
        assert!(memory.contains("这张单现在到哪一步"));
        assert!(memory.contains('§'));
        assert!(user.contains("李倩"));
        let skills = fs::read_dir(dir.join("skills/cs")).unwrap();
        let skill = skills
            .flatten()
            .find(|e| e.file_name().to_string_lossy().starts_with("task-"))
            .unwrap();
        let text = read_text(&skill.path().join("SKILL.md"));
        assert!(text.starts_with("---\n"));
        assert!(text.contains("name: task"));
        assert!(text.contains("description:"));
        assert!(text.contains("查账单"));
        assert!(text.contains("价格、交期、质保和验收标准不写进这份技能"));
        let block = prompt_block(&dir.join("skills"), "cs", &[]);
        assert!(block.contains("【记忆】"));
        assert!(block.contains("【用户画像】"));
        let _ = fs::remove_dir_all(&dir);
    }
}

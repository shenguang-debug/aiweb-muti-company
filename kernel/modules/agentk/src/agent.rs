//! 一个 agent = 一个文件夹。加载 manifest、提示词、技能，跑一次任务。

use serde::Serialize;
use serde_json::Value;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use crate::memory::Memory;
use crate::model::{self, Model};
use crate::sandbox::Sandbox;
use crate::tools;
use crate::types::{AgentCard, AgentConfig, Capabilities, SkillInfo};

#[derive(Clone, Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ToolTrace {
    pub tool: String,
    pub ok: bool,
    pub result: Value,
    pub error: String,
}

#[derive(Clone, Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RunOut {
    pub text: String,
    pub tools: Vec<ToolTrace>,
}

struct Skill {
    info: SkillInfo,
    body: String,
}

pub struct Agent {
    pub dir: PathBuf,
    pub cfg: AgentConfig,
    pub prompt: String,
    pub card: AgentCard,
    sandbox: Sandbox,
    memory: Mutex<Memory>,
    model: Box<dyn Model>,
    skills: Vec<Skill>,
}

impl Agent {
    pub fn load(dir: &Path) -> Result<Agent, String> {
        let manifest = dir.join("agent.json");
        let raw = std::fs::read_to_string(&manifest)
            .map_err(|e| format!("读 {} 失败：{e}", manifest.display()))?;
        let cfg: AgentConfig =
            serde_json::from_str(&raw).map_err(|e| format!("{} 不是合法 JSON：{e}", manifest.display()))?;
        if cfg.id.trim().is_empty() {
            return Err(format!("{} 缺少 id", manifest.display()));
        }
        // 工具必须在内核注册表里，否则加载就失败（防止 agent 自定义可执行工具）
        for t in &cfg.tools {
            if tools::spec(t).is_none() {
                return Err(format!("agent {} 声明了未知工具 {t}", cfg.id));
            }
        }
        let prompt = std::fs::read_to_string(dir.join("prompt.md")).unwrap_or_default();
        let sandbox = Sandbox::new(dir, cfg.fs_allow.clone())?;
        let memory = Memory::open(&sandbox, cfg.memory.max_facts, cfg.memory.max_turns)?;
        let skills = load_skills(dir)?;
        let card = AgentCard {
            id: cfg.id.clone(),
            name: cfg.name.clone(),
            description: cfg.description.clone(),
            role: cfg.role.clone(),
            version: if cfg.version.is_empty() {
                "0.1.0".into()
            } else {
                cfg.version.clone()
            },
            url: String::new(),
            capabilities: Capabilities::default(),
            skills: skills.iter().map(|s| s.info.clone()).collect(),
            tools: cfg.tools.clone(),
        };
        let model = model::build(&cfg.model);
        Ok(Agent {
            dir: dir.to_path_buf(),
            cfg,
            prompt,
            card,
            sandbox,
            memory: Mutex::new(memory),
            model,
            skills,
        })
    }

    pub fn run(&self, message: &str) -> Result<RunOut, String> {
        let memory_ctx = {
            let m = self.memory.lock().unwrap_or_else(|e| e.into_inner());
            m.context(message, 5, 800)
        };
        let mut system = String::new();
        system.push_str(self.prompt.trim());
        system.push_str("\n\n【工作约束】\n");
        system.push_str("- 你运行在独立沙盒里：只能用清单允许的内置工具，不能联网、不能执行 shell、不能访问其他 agent 的目录。\n");
        system.push_str("- 需要工具时，单独输出一行：TOOL {\"tool\":\"memory.search\",\"input\":{\"query\":\"…\"}}\n");
        system.push_str("- 交接给下一个 agent 时，只写结论 + 交接物内容，不写过程。\n");
        if !self.skills.is_empty() {
            system.push_str("\n【技能】\n");
            for s in &self.skills {
                system.push_str(&format!("### {}\n{}\n", s.info.name, s.body.trim()));
            }
        }
        if !memory_ctx.is_empty() {
            system.push_str(&format!("\n{memory_ctx}\n"));
        }
        if !self.cfg.tools.is_empty() {
            system.push_str("\n【可用工具】\n");
            for id in &self.cfg.tools {
                if let Some(t) = tools::spec(id) {
                    system.push_str(&format!("- {}（{}）：{}\n", t.name, t.id, t.description));
                }
            }
        }

        {
            let mut m = self.memory.lock().unwrap_or_else(|e| e.into_inner());
            m.add_turn("user", message);
        }
        let mut answer = self.model.complete(&system, message)?;
        let mut traces = Vec::new();
        for _ in 0..3 {
            let Some(call) = parse_tool_call(&answer) else { break };
            let tool = call.get("tool").and_then(|v| v.as_str()).unwrap_or("");
            let input = call.get("input").cloned().unwrap_or(Value::Null);
            let (ok, result, error) = {
                let mut mem = self.memory.lock().unwrap_or_else(|e| e.into_inner());
                match tools::run(tool, &input, &mut mem, &self.sandbox, &self.cfg.tools) {
                    Ok(v) => (true, v, String::new()),
                    Err(e) => (false, Value::Null, e),
                }
            };
            traces.push(ToolTrace {
                tool: tool.to_string(),
                ok,
                result: result.clone(),
                error: error.clone(),
            });
            let tool_context = if ok {
                format!("工具 {} 返回：{}", tool, result)
            } else {
                format!("工具 {} 失败：{}", tool, error)
            };
            answer = self
                .model
                .complete(&format!("{system}\n\n【工具结果】\n{tool_context}"), message)?;
        }
        // 「记住…」写进长期记忆
        if crate::memory::worth_remembering(message) {
            let mut m = self.memory.lock().unwrap_or_else(|e| e.into_inner());
            m.remember(message);
        }
        {
            let mut m = self.memory.lock().unwrap_or_else(|e| e.into_inner());
            m.add_turn("assistant", &answer);
        }
        Ok(RunOut {
            text: answer,
            tools: traces,
        })
    }

    pub fn memory_snapshot(&self) -> Value {
        let m = self.memory.lock().unwrap_or_else(|e| e.into_inner());
        serde_json::json!({
            "facts": m.facts().iter().map(|f| serde_json::json!({"id": f.id, "at": f.at, "text": f.text})).collect::<Vec<_>>(),
            "turns": m.turns().len(),
        })
    }

    /// 直接调一个工具（HTTP /agents/{id}/tools/{tool} 用），同样走声明 + 沙盒校验。
    pub fn call_tool(&self, tool: &str, input: &Value) -> Result<Value, String> {
        let mut m = self.memory.lock().unwrap_or_else(|e| e.into_inner());
        tools::run(tool, input, &mut m, &self.sandbox, &self.cfg.tools)
    }

    pub fn write_memory(&self, text: &str) -> Result<Value, String> {
        let mut m = self.memory.lock().unwrap_or_else(|e| e.into_inner());
        Ok(serde_json::to_value(m.remember(text)).unwrap_or(Value::Null))
    }
}

fn load_skills(dir: &Path) -> Result<Vec<Skill>, String> {
    let mut out = Vec::new();
    let skills_dir = dir.join("skills");
    let Ok(entries) = std::fs::read_dir(&skills_dir) else {
        return Ok(out);
    };
    for e in entries.flatten() {
        let p = e.path();
        if p.extension().and_then(|x| x.to_str()) != Some("md") {
            continue;
        }
        let raw = std::fs::read_to_string(&p).map_err(|e| format!("读技能失败：{e}"))?;
        let (meta, body) = split_frontmatter(&raw);
        let stem = p.file_stem().and_then(|x| x.to_str()).unwrap_or("skill");
        let name = meta
            .iter()
            .find(|(k, _)| k == "name")
            .map(|(_, v)| v.clone())
            .unwrap_or_else(|| stem.to_string());
        let description = meta
            .iter()
            .find(|(k, _)| k == "description")
            .map(|(_, v)| v.clone())
            .unwrap_or_default();
        out.push(Skill {
            info: SkillInfo {
                id: stem.to_string(),
                name,
                description,
            },
            body,
        });
    }
    out.sort_by(|a, b| a.info.id.cmp(&b.info.id));
    Ok(out)
}

fn split_frontmatter(raw: &str) -> (Vec<(String, String)>, String) {
    let mut meta = Vec::new();
    let trimmed = raw.trim_start();
    if !trimmed.starts_with("---") {
        return (meta, raw.trim().to_string());
    }
    let mut lines = trimmed.lines();
    let _ = lines.next();
    let mut body = Vec::new();
    let mut in_meta = true;
    for line in lines {
        if in_meta && line.trim() == "---" {
            in_meta = false;
            continue;
        }
        if in_meta {
            if let Some((k, v)) = line.split_once(':') {
                meta.push((k.trim().to_string(), v.trim().trim_matches('"').to_string()));
            }
        } else {
            body.push(line);
        }
    }
    (meta, body.join("\n").trim().to_string())
}

/// 支持单行 `TOOL {...}` 和 ```tool ... ``` 代码块。
pub fn parse_tool_call(text: &str) -> Option<Value> {
    for line in text.lines() {
        let t = line.trim();
        if let Some(rest) = t.strip_prefix("TOOL ") {
            if let Ok(v) = serde_json::from_str::<Value>(rest) {
                return Some(v);
            }
        }
    }
    let start = text.find("```tool")?;
    let rest = &text[start + "```tool".len()..];
    let end = rest.find("```")?;
    let body = rest[..end].trim();
    serde_json::from_str(body).ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn write_agent(dir: &Path, id: &str, tools: &[&str], fs_allow: &[&str]) {
        std::fs::create_dir_all(dir.join("skills")).unwrap();
        std::fs::write(
            dir.join("agent.json"),
            serde_json::json!({
                "id": id, "name": id, "description": "", "role": "测试",
                "model": {"kind": "offline"},
                "tools": tools,
                "fsAllow": fs_allow,
            })
            .to_string(),
        )
        .unwrap();
        std::fs::write(dir.join("prompt.md"), "你是测试助手。").unwrap();
        std::fs::write(
            dir.join("skills").join("office.md"),
            "---\nname: Office\ndescription: 输出结构\n---\n先结论后依据。",
        )
        .unwrap();
    }

    #[test]
    fn loads_and_runs() {
        let dir = std::env::temp_dir().join(format!("agentk-agent-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        write_agent(&dir, "cs", &["memory.write"], &[]);
        let a = Agent::load(&dir).unwrap();
        assert_eq!(a.card.id, "cs");
        assert_eq!(a.card.skills.len(), 1);
        let out = a.run("记住：矿卡只推箱式侧抽").unwrap();
        assert!(out.text.contains("结论"));
        assert!(!a.memory_snapshot()["facts"].as_array().unwrap().is_empty());
    }

    #[test]
    fn rejects_unknown_tool() {
        let dir = std::env::temp_dir().join(format!("agentk-agent-bad-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        write_agent(&dir, "bad", &["shell.exec"], &[]);
        assert!(Agent::load(&dir).is_err());
    }
}

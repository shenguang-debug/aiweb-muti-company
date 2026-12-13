//! 启动和每次对话前核对 `file:` 技能。缺文件就报部署错误，不把「文件缺失」写进提示词。

use ma_studio::AgentSpec;
use std::path::Path;

pub fn startup_error(agents: &[AgentSpec], skills_dir: &Path) -> Result<(), String> {
    let missing = missing_files(agents, skills_dir);
    if missing.is_empty() {
        Ok(())
    } else {
        Err(format!(
            "部署错误：技能文件不完整，服务没有启动。\n{}",
            missing.join("\n")
        ))
    }
}

pub fn request_error(agents: &[AgentSpec], skills_dir: &Path) -> Result<(), String> {
    let missing = missing_files(agents, skills_dir);
    if missing.is_empty() {
        Ok(())
    } else {
        Err(format!(
            "部署错误：技能文件不完整。这次没有调用模型。\n{}",
            missing.join("\n")
        ))
    }
}

pub fn read_config(skills_dir: &Path, config: &str) -> Result<String, String> {
    let Some(rel) = config.trim().strip_prefix("file:") else {
        return Ok(config.to_string());
    };
    let rel = rel.trim();
    if !path_ok(rel) || !skills_dir.join(rel).is_file() {
        return request_error_for(rel);
    }
    std::fs::read_to_string(skills_dir.join(rel)).map_err(|_| request_error_for(rel).unwrap_err())
}

fn request_error_for(rel: &str) -> Result<String, String> {
    Err(format!("部署错误：技能文件不完整。这次没有调用模型。\n{rel}"))
}

fn missing_files(agents: &[AgentSpec], skills_dir: &Path) -> Vec<String> {
    let mut missing = Vec::new();
    for agent in agents {
        for skill in agent.skills.iter().filter(|skill| skill.enabled) {
            let Some(rel) = skill.config.trim().strip_prefix("file:") else {
                continue;
            };
            let rel = rel.trim();
            if rel.is_empty() || !path_ok(rel) || !skills_dir.join(rel).is_file() {
                missing.push(format!("{} · {} · {}", agent.name, skill.name, rel));
            }
        }
    }
    missing.sort();
    missing.dedup();
    missing
}

fn path_ok(rel: &str) -> bool {
    !rel.is_empty()
        && !rel.contains("..")
        && !rel.contains('\\')
        && !rel.starts_with('/')
        && !Path::new(rel).is_absolute()
}

#[cfg(test)]
mod tests {
    use super::*;
    use ma_studio::{Skill, SkillKind};

    fn skill(config: &str) -> AgentSpec {
        AgentSpec {
            name: "客服".into(),
            skills: vec![Skill {
                name: "sql".into(),
                kind: SkillKind::Prompt,
                config: config.into(),
                enabled: true,
                ..Skill::default()
            }],
            ..AgentSpec::default()
        }
    }

    #[test]
    fn missing_skill_file_is_a_deploy_error() {
        let dir = std::env::temp_dir().join(format!("qp-skills-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("sql")).unwrap();
        let agent = skill("file:sql/SKILL.md");
        let err = startup_error(std::slice::from_ref(&agent), &dir).unwrap_err();
        assert!(err.contains("部署错误"));
        assert!(err.contains("服务没有启动"));
        assert!(err.contains("sql/SKILL.md"));
        std::fs::write(dir.join("sql/SKILL.md"), "只使用已经返回的工具结果。").unwrap();
        assert!(startup_error(std::slice::from_ref(&agent), &dir).is_ok());
        let _ = std::fs::remove_dir_all(&dir);
    }
}

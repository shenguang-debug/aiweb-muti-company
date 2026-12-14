//! 沙盒：每个 agent 的根目录就是它的世界。
//!
//! - 所有文件访问只能是 agent 目录内的相对路径
//! - 拒绝绝对路径、`..`、符号链接逃逸
//! - 允许目录由 manifest 的 `fsAllow` 控制；默认只允许 `memory/`
//! - 工具必须是内核注册的内置工具，agent 不能自带可执行代码

use std::path::{Component, Path, PathBuf};

#[derive(Clone, Debug)]
pub struct Sandbox {
    root: PathBuf,
    allow: Vec<String>,
}

impl Sandbox {
    pub fn new(root: impl Into<PathBuf>, allow: Vec<String>) -> Result<Sandbox, String> {
        let root = root.into();
        std::fs::create_dir_all(&root).map_err(|e| format!("建目录失败：{e}"))?;
        let root = root
            .canonicalize()
            .map_err(|e| format!("解析 agent 目录失败：{e}"))?;
        let allow = if allow.is_empty() {
            vec!["memory".to_string()]
        } else {
            allow
        };
        Ok(Sandbox { root, allow })
    }

    pub fn root(&self) -> &Path {
        &self.root
    }

    /// 相对路径 → 绝对路径；越界直接拒绝。
    pub fn resolve(&self, rel: &str) -> Result<PathBuf, String> {
        let rel = rel.trim();
        if rel.is_empty() {
            return Err("路径不能为空".into());
        }
        let p = Path::new(rel);
        if p.is_absolute() {
            return Err(format!("沙盒拒绝绝对路径：{rel}"));
        }
        if p.components().any(|c| matches!(c, Component::ParentDir)) {
            return Err(format!("沙盒拒绝越界路径：{rel}"));
        }
        let first = p
            .components()
            .next()
            .and_then(|c| match c {
                Component::Normal(s) => s.to_str().map(|s| s.to_string()),
                _ => None,
            })
            .unwrap_or_default();
        if !self.allowed(&first) {
            return Err(format!("沙盒只允许访问 {:?}，拒绝：{rel}", self.allow));
        }
        let joined = self.root.join(p);
        let mut ancestor = joined.as_path();
        let mut missing = Vec::new();
        while !ancestor.exists() {
            let name = ancestor.file_name().ok_or_else(|| format!("沙盒拒绝越界路径：{rel}"))?;
            missing.push(name.to_os_string());
            ancestor = ancestor.parent().ok_or_else(|| format!("沙盒拒绝越界路径：{rel}"))?;
        }
        let canon = ancestor.canonicalize().map_err(|e| format!("解析路径失败：{e}"))?;
        if !canon.starts_with(&self.root) {
            return Err(format!("沙盒拒绝越界路径：{rel}"));
        }
        let mut resolved = canon;
        for component in missing.into_iter().rev() {
            resolved.push(component);
        }
        Ok(resolved)
    }

    fn allowed(&self, first: &str) -> bool {
        self.allow
            .iter()
            .any(|a| a != "*" && (a == first || a.trim_end_matches('/') == first))
    }

    pub fn read(&self, rel: &str) -> Result<String, String> {
        let p = self.resolve(rel)?;
        std::fs::read_to_string(&p).map_err(|e| format!("读 {rel} 失败：{e}"))
    }

    pub fn write(&self, rel: &str, text: &str) -> Result<(), String> {
        let p = self.resolve(rel)?;
        if let Some(dir) = p.parent() {
            std::fs::create_dir_all(dir).map_err(|e| format!("建目录失败：{e}"))?;
        }
        std::fs::write(&p, text).map_err(|e| format!("写 {rel} 失败：{e}"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_escape_attempts() {
        let dir = std::env::temp_dir().join(format!("agentk-sb-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let sb = Sandbox::new(&dir, vec!["memory".into()]).unwrap();
        assert!(sb.resolve("memory/state.json").is_ok());
        assert!(sb.resolve("../secret").is_err());
        assert!(sb.resolve("/etc/passwd").is_err());
        assert!(sb.resolve("prompt.md").is_err());
        let outside = std::env::temp_dir().join(format!("agentk-out-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&outside);
        std::fs::create_dir_all(&outside).unwrap();
        std::fs::create_dir_all(dir.join("memory")).unwrap();
        #[cfg(unix)]
        {
            std::os::unix::fs::symlink(&outside, dir.join("memory/link")).unwrap();
            assert!(sb.resolve("memory/link/new.txt").is_err());
        }
        #[cfg(windows)]
        if std::os::windows::fs::symlink_dir(&outside, dir.join("memory/link")).is_ok() {
            assert!(sb.resolve("memory/link/new.txt").is_err());
        }
        assert!(Sandbox::new(&dir, vec!["*".into()]).unwrap().resolve("prompt.md").is_err());
        let _ = std::fs::remove_dir_all(&outside);
        let _ = std::fs::remove_dir_all(&dir);
    }
}

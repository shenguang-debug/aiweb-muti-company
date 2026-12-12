use std::io::Write;
use std::path::Path;
use std::process::{Command, Stdio};
use std::time::Duration;

const DEPARTMENTS: &[&str] = &["cs", "sales", "technology", "finance", "procurement", "manufacturing", "delivery"];

pub fn docker_args(script: &str, department: &str) -> Result<Vec<String>, String> {
    if !DEPARTMENTS.contains(&department) {
        return Err("未知部门，沙箱拒绝运行".into());
    }
    let label = format!("dept={department}");
    Ok([
        "run", "--rm", "-i",
        "--network", "none",
        "--read-only",
        "--cap-drop", "ALL",
        "--security-opt", "no-new-privileges",
        "--pids-limit", "64",
        "--memory", "128m",
        "--cpus", "0.5",
        "--label", &label,
        "-v", &format!("{script}:/opt/check-draft.mjs:ro"),
        "node:24-alpine",
        "node", "/opt/check-draft.mjs",
    ]
    .into_iter()
    .map(str::to_string)
    .collect())
}

pub fn check_draft(script: &str, department: &str, allowed: &[String], draft: &serde_json::Value) -> Result<serde_json::Map<String, serde_json::Value>, String> {
    if script.trim().is_empty() {
        return Err("未配置沙箱脚本，模型草稿未采纳".into());
    }
    if !DEPARTMENTS.contains(&department) {
        return Err("未知部门，沙箱拒绝运行".into());
    }
    let payload = serde_json::json!({ "department": department, "allowed": allowed, "draft": draft }).to_string();
    if docker_ready() {
        if let Ok(args) = docker_args(script, department) {
            if let Some(output) = run_program(&docker_bin(), &args, &payload, Duration::from_secs(45)) {
                if let Some(parsed) = output.as_checker() {
                    return keep_fields(parsed, allowed);
                }
            }
        }
    }
    let local = run_program("node", &[script.to_string()], &payload, Duration::from_secs(10))
        .ok_or_else(|| "沙箱没有运行，模型草稿未采纳".to_string())?;
    let parsed = local.as_checker().ok_or_else(|| "沙箱输出无法解析，模型草稿未采纳".to_string())?;
    keep_fields(parsed, allowed)
}

struct ProgramOutput {
    stdout: Vec<u8>,
}

impl ProgramOutput {
    fn as_checker(&self) -> Option<serde_json::Value> {
        serde_json::from_slice(&self.stdout).ok()
    }
}

fn docker_bin() -> String {
    if let Ok(path) = std::env::var("PATH") {
        for dir in path.split(';') {
            let candidate = Path::new(dir).join("docker.exe");
            if candidate.is_file() {
                return candidate.to_string_lossy().into_owned();
            }
        }
    }
    let root = std::env::var("ProgramFiles").unwrap_or_else(|_| "C:\\Program Files".into());
    let candidate = Path::new(&root).join("Docker").join("Docker").join("resources").join("bin").join("docker.exe");
    if candidate.is_file() {
        return candidate.to_string_lossy().into_owned();
    }
    "docker".into()
}

fn docker_ready() -> bool {
    run_program(&docker_bin(), &["info".to_string()], "", Duration::from_secs(3)).is_some()
}

fn run_program(program: &str, args: &[String], payload: &str, limit: Duration) -> Option<ProgramOutput> {
    let mut command = Command::new(program);
    command.args(args).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped());
    if program.to_ascii_lowercase().contains("docker") {
        if let Some(dir) = Path::new(program).parent() {
            let prefix = dir.to_string_lossy().to_string();
            let path_var = std::env::var("PATH").unwrap_or_default();
            if !path_var.to_ascii_lowercase().contains(&prefix.to_ascii_lowercase()) {
                command.env("PATH", format!("{prefix};{path_var}"));
            }
        }
    }
    if program == "node" {
        let path_var = std::env::var("PATH").unwrap_or_default();
        command.env_clear().env("PATH", path_var);
        if let Ok(value) = std::env::var("SYSTEMROOT") { command.env("SYSTEMROOT", value); }
        if let Ok(value) = std::env::var("WINDIR") { command.env("WINDIR", value); }
        if let Ok(value) = std::env::var("PATHEXT") { command.env("PATHEXT", value); }
        if let Ok(value) = std::env::var("COMSPEC") { command.env("COMSPEC", value); }
    }
    let mut child = command.spawn().ok()?;
    let mut stdin = child.stdin.take();
    let mut stdout = child.stdout.take();
    let mut stderr = child.stderr.take();
    let payload = payload.to_string();
    let writer = std::thread::spawn(move || {
        if let Some(pipe) = stdin.as_mut() {
            pipe.write_all(payload.as_bytes()).ok();
        }
    });
    let out_thread = std::thread::spawn(move || {
        let mut buf = Vec::new();
        if let Some(pipe) = stdout.as_mut() {
            std::io::Read::read_to_end(pipe, &mut buf).ok();
        }
        buf
    });
    let err_thread = std::thread::spawn(move || {
        let mut buf = Vec::new();
        if let Some(pipe) = stderr.as_mut() {
            std::io::Read::read_to_end(pipe, &mut buf).ok();
        }
        buf
    });
    let status = wait_timeout(&mut child, limit).ok()?;
    writer.join().ok();
    let stdout_bytes = out_thread.join().unwrap_or_default();
    let _stderr = err_thread.join().unwrap_or_default();
    if !status.success() && serde_json::from_slice::<serde_json::Value>(&stdout_bytes).is_err() {
        return None;
    }
    Some(ProgramOutput { stdout: stdout_bytes })
}

fn keep_fields(parsed: serde_json::Value, allowed: &[String]) -> Result<serde_json::Map<String, serde_json::Value>, String> {
    if parsed["ok"] != true {
        return Err(parsed["error"].as_str().unwrap_or("沙箱拒绝了这份草稿").to_string());
    }
    let fields = parsed["fields"].as_object().cloned().unwrap_or_default();
    let mut kept = serde_json::Map::new();
    for key in allowed {
        if let Some(value) = fields.get(key).and_then(|item| item.as_str()) {
            let trimmed = value.trim();
            if !trimmed.is_empty() {
                kept.insert(key.clone(), serde_json::Value::String(trimmed.chars().take(2000).collect()));
            }
        }
    }
    Ok(kept)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn script() -> String {
        format!("{}/../../infrastructure/sandbox/check-draft.mjs", env!("CARGO_MANIFEST_DIR"))
    }

    #[test]
    fn checker_still_rejects_without_a_running_docker_daemon() {
        let err = check_draft(&script(), "cs", &["totalAmount".into()], &serde_json::json!({"totalAmount": "1.0000"})).unwrap_err();
        assert!(err.contains("超出"), "{err}");
    }

    #[test]
    fn checker_keeps_a_department_field() {
        let kept = check_draft(&script(), "cs", &["facts".into()], &serde_json::json!({"facts": "箱式"})).unwrap();
        assert_eq!(kept.get("facts").and_then(|item| item.as_str()), Some("箱式"));
    }
}

fn wait_timeout(child: &mut std::process::Child, limit: Duration) -> Result<std::process::ExitStatus, String> {
    let start = std::time::Instant::now();
    loop {
        if let Some(status) = child.try_wait().map_err(|_| "沙箱状态无法读取".to_string())? {
            return Ok(status);
        }
        if start.elapsed() > limit {
            child.kill().ok();
            return Err("沙箱超时，模型草稿未采纳".into());
        }
        std::thread::sleep(Duration::from_millis(30));
    }
}

//! 工作流环节交接：A 按必填项提交，B 按接收标准检查；通过接手，不通过带问题退回。

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::path::{Path, PathBuf};

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct CheckResult {
    pub rule: String,
    pub label: String,
    pub ok: bool,
    pub detail: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct HandoffRecord {
    pub id: String,
    pub workflow_id: String,
    pub step_id: String,
    pub step_name: String,
    pub from_agent: String,
    pub to_agent: String,
    pub status: String,
    pub payload: Value,
    pub issues: Vec<String>,
    pub checks: Vec<CheckResult>,
    pub note: String,
    pub at: i64,
}

pub struct HandoffStore {
    path: PathBuf,
    items: Vec<HandoffRecord>,
}

impl HandoffStore {
    pub fn open(var_dir: &Path) -> HandoffStore {
        let path = var_dir.join("handoffs.json");
        let items = std::fs::read_to_string(&path)
            .ok()
            .and_then(|s| serde_json::from_str::<Vec<HandoffRecord>>(&s).ok())
            .unwrap_or_default();
        HandoffStore { path, items }
    }

    pub fn list(&self, workflow_id: Option<&str>) -> Vec<HandoffRecord> {
        self.items
            .iter()
            .rev()
            .filter(|r| workflow_id.map(|w| r.workflow_id == w).unwrap_or(true))
            .cloned()
            .collect()
    }

    pub fn push(&mut self, rec: HandoffRecord) {
        self.items.push(rec);
        if self.items.len() > 300 {
            let drop = self.items.len() - 300;
            self.items.drain(0..drop);
        }
        self.save();
    }

    fn save(&self) {
        if let Ok(s) = serde_json::to_string_pretty(&self.items) {
            let _ = std::fs::write(&self.path, s);
        }
    }
}

fn text(v: Option<&Value>) -> String {
    match v {
        Some(Value::String(s)) => s.trim().to_string(),
        Some(Value::Number(n)) => n.to_string(),
        Some(Value::Bool(b)) => b.to_string(),
        Some(Value::Null) | None => String::new(),
        Some(other) => other.to_string(),
    }
}

fn number(v: &str) -> Option<f64> {
    v.trim().replace(',', "").replace('¥', "").parse::<f64>().ok()
}

/// required 行：`key|中文名`；accept 行：`key` / `key>0` / `key=值` / `key~文本`。
pub fn evaluate(required: &str, accept: &str, payload: &Map<String, Value>) -> (Vec<CheckResult>, Vec<String>) {
    let mut checks = Vec::new();
    let mut issues = Vec::new();

    for raw in required.lines().map(|l| l.trim()).filter(|l| !l.is_empty() && !l.starts_with('#')) {
        let mut parts = raw.splitn(2, '|');
        let key = parts.next().unwrap_or("").trim();
        let label = parts.next().unwrap_or(key).trim();
        if key.is_empty() {
            continue;
        }
        let got = text(payload.get(key));
        let ok = !got.is_empty();
        if !ok {
            issues.push(format!("缺少必填内容：{label}（{key}）"));
        }
        checks.push(CheckResult {
            rule: format!("必填 {key}"),
            label: label.to_string(),
            ok,
            detail: if ok { format!("已提交：{got}") } else { "未提交".into() },
        });
    }

    let rules: Vec<&str> = accept
        .lines()
        .map(|l| l.trim())
        .filter(|l| !l.is_empty() && !l.starts_with('#'))
        .collect();
    for raw in rules {
        let (key, op, rhs) = if let Some((k, v)) = raw.split_once(">=") {
            (k.trim(), ">=", v.trim())
        } else if let Some((k, v)) = raw.split_once("<=") {
            (k.trim(), "<=", v.trim())
        } else if let Some((k, v)) = raw.split_once('>') {
            (k.trim(), ">", v.trim())
        } else if let Some((k, v)) = raw.split_once('<') {
            (k.trim(), "<", v.trim())
        } else if let Some((k, v)) = raw.split_once('=') {
            (k.trim(), "=", v.trim())
        } else if let Some((k, v)) = raw.split_once('~') {
            (k.trim(), "~", v.trim())
        } else {
            (raw, "exists", "")
        };
        if key.is_empty() {
            continue;
        }
        let got = text(payload.get(key));
        let ok = match op {
            "exists" => !got.is_empty(),
            "=" => got == rhs,
            "~" => got.contains(rhs),
            _ => match (number(&got), number(rhs)) {
                (Some(a), Some(b)) => match op {
                    ">" => a > b,
                    ">=" => a >= b,
                    "<" => a < b,
                    "<=" => a <= b,
                    _ => false,
                },
                _ => false,
            },
        };
        let detail = if ok {
            format!("通过：{got}")
        } else {
            format!("当前值「{got}」，要求 {op} {rhs}")
        };
        if !ok {
            issues.push(format!("接收标准未通过：{raw}（{detail}）"));
        }
        checks.push(CheckResult {
            rule: raw.to_string(),
            label: key.to_string(),
            ok,
            detail,
        });
    }

    (checks, issues)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn accepts_complete_payload() {
        let p = json!({"customer":"东岭","amount":"180000","credit":"通过"}).as_object().unwrap().clone();
        let (checks, issues) = evaluate(
            "customer|客户\namount|金额\ncredit|信用结论",
            "customer\namount>0\ncredit~通过",
            &p,
        );
        assert!(issues.is_empty(), "{issues:?}");
        assert!(checks.iter().all(|c| c.ok));
    }

    #[test]
    fn returns_specific_issues() {
        let p = json!({"customer":"东岭","amount":"0"}).as_object().unwrap().clone();
        let (_, issues) = evaluate("customer|客户\namount|金额", "amount>0\ncredit~通过", &p);
        assert!(issues.iter().any(|x| x.contains("amount>0")));
        assert!(issues.iter().any(|x| x.contains("credit")));
    }
}

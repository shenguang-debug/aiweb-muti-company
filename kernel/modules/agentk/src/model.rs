//! 模型调用在「宿主」侧：agent 只拿到文本，不持有网络能力。
//!
//! - `offline`：确定性回声/模板，测试与断网时用
//! - `ollama`：只允许 127.0.0.1 / localhost，防止把 agent 变成外网客户端

use crate::types::ModelConfig;

pub trait Model: Send + Sync {
    fn complete(&self, system: &str, user: &str) -> Result<String, String>;
}

pub fn build(cfg: &ModelConfig) -> Box<dyn Model> {
    match cfg.kind.as_str() {
        "ollama" => Box::new(Ollama {
            url: cfg.base_url.clone(),
            model: cfg.name.clone(),
            temperature: cfg.temperature,
            timeout_ms: if cfg.timeout_ms == 0 { 90_000 } else { cfg.timeout_ms },
        }),
        _ => Box::new(Offline),
    }
}

/* ---------------------------------------------------------------- offline */

pub struct Offline;

impl Model for Offline {
    fn complete(&self, system: &str, user: &str) -> Result<String, String> {
        let agent = system
            .lines()
            .find(|l| l.starts_with("你是"))
            .map(|l| {
                l.trim_start_matches("你是")
                    .split(['，', '。', '\n'])
                    .next()
                    .unwrap_or("业务助手")
                    .chars()
                    .take(24)
                    .collect::<String>()
            })
            .unwrap_or_else(|| "业务助手".into());
        let task = user
            .lines()
            .find(|l| l.starts_with("【本步任务】"))
            .map(|l| l.trim_start_matches("【本步任务】").trim().to_string())
            .or_else(|| user.lines().next().map(|l| l.trim().to_string()))
            .unwrap_or_default();
        let handoff = user
            .lines()
            .find(|l| l.starts_with("【本步交接物】"))
            .map(|l| l.trim_start_matches("【本步交接物】").trim().to_string())
            .unwrap_or_else(|| "本步产出".into());
        let upstream = user
            .lines()
            .skip_while(|l| !l.contains("【上游交接物】"))
            .skip(1)
            .take(2)
            .collect::<Vec<_>>()
            .join(" ");
        Ok(format!(
            "【{agent}】\n结论：{task}\n交接物「{handoff}」：已按离线规则整理；{}最终结论以人工复核为准。\n下一步：待指派",
            if upstream.trim().is_empty() {
                String::new()
            } else {
                format!("参考上游：{}。", upstream.chars().take(80).collect::<String>())
            }
        ))
    }
}

/* ---------------------------------------------------------------- ollama */

pub struct Ollama {
    url: String,
    model: String,
    temperature: f64,
    timeout_ms: u64,
}

impl Model for Ollama {
    fn complete(&self, system: &str, user: &str) -> Result<String, String> {
        if !loopback(&self.url) {
            return Err(format!(
                "模型地址必须是本机 127.0.0.1/localhost，拒绝 {}",
                self.url
            ));
        }
        let url = format!("{}/api/chat", self.url.trim_end_matches('/'));
        let body = serde_json::json!({
            "model": self.model,
            "stream": false,
            "think": false,
            "messages": [
                {"role": "system", "content": system},
                {"role": "user", "content": user}
            ],
            "options": {"temperature": self.temperature}
        });
        let agent = ureq::AgentBuilder::new()
            .timeout(std::time::Duration::from_millis(self.timeout_ms))
            .build();
        let resp = agent
            .post(&url)
            .set("Content-Type", "application/json")
            .send_json(body)
            .map_err(|e| format!("调用本机模型失败：{e}"))?;
        let v: serde_json::Value = resp
            .into_json()
            .map_err(|e| format!("模型返回不是 JSON：{e}"))?;
        let text = v
            .get("message")
            .and_then(|m| m.get("content"))
            .and_then(|c| c.as_str())
            .unwrap_or("")
            .trim()
            .to_string();
        if text.is_empty() {
            return Err("模型返回空内容".into());
        }
        Ok(text)
    }
}

fn loopback(url: &str) -> bool {
    let host = url
        .split("://")
        .nth(1)
        .unwrap_or(url)
        .split('/')
        .next()
        .unwrap_or("")
        .split(':')
        .next()
        .unwrap_or("");
    matches!(host, "127.0.0.1" | "localhost" | "::1")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn offline_is_deterministic() {
        let m = Offline;
        let a = m.complete("你是客服", "你好").unwrap();
        assert!(a.contains("结论"));
        assert!(a.contains("交接物"));
    }

    #[test]
    fn ollama_only_loopback() {
        assert!(loopback("http://127.0.0.1:11434"));
        assert!(loopback("http://localhost:11434"));
        assert!(!loopback("https://api.deepseek.com"));
    }
}

//! 供应商接口：OpenAI 兼容 / Ollama 的对话与连通性测试。
//!
//! 工作台不绑定某一家：`vendor` 只决定默认端点风格，真正的地址/模型/密钥由 Agent 配置。
//! 所有请求都有硬超时，失败直接返回可读原因，不静默重试。

use crate::ProviderConfig;
use serde_json::{json, Value};
use std::time::{Duration, Instant};

pub struct ChatOut {
    pub text: String,
    pub ms: f64,
    pub model: String,
}

pub fn resolve_key(cfg: &ProviderConfig) -> String {
    if !cfg.api_key.trim().is_empty() {
        return cfg.api_key.trim().to_string();
    }
    for key in ["STUDIO_API_KEY", "DEEPSEEK_API_KEY", "OPENAI_API_KEY"] {
        if let Ok(v) = std::env::var(key) {
            if !v.trim().is_empty() {
                return v.trim().to_string();
            }
        }
    }
    String::new()
}

fn is_ollama(cfg: &ProviderConfig) -> bool {
    cfg.vendor.eq_ignore_ascii_case("ollama") || cfg.base_url.contains("11434")
}

pub fn chat(cfg: &ProviderConfig, system: &str, user: &str) -> Result<ChatOut, String> {
    let base = cfg.base_url.trim().trim_end_matches('/');
    if base.is_empty() {
        return Err("未配置供应商 base URL".into());
    }
    if cfg.model.trim().is_empty() {
        return Err("未配置模型名".into());
    }
    let started = Instant::now();
    let timeout = Duration::from_millis(cfg.timeout_ms.clamp(2000, 120_000));
    let agent = ureq::AgentBuilder::new().timeout(timeout).build();
    let ollama = is_ollama(cfg);
    let (url, body) = if ollama {
        (
            format!("{base}/api/chat"),
            json!({
                "model": cfg.model,
                "stream": false,
                // gemma4 等带思考的本地模型：关掉 thinking，否则 content 为空
                "think": false,
                "messages": [
                    {"role": "system", "content": system},
                    {"role": "user", "content": user}
                ],
                "options": {"temperature": cfg.temperature}
            }),
        )
    } else {
        (
            format!("{base}/chat/completions"),
            json!({
                "model": cfg.model,
                "temperature": cfg.temperature,
                "max_tokens": cfg.max_tokens.max(64),
                "messages": [
                    {"role": "system", "content": system},
                    {"role": "user", "content": user}
                ]
            }),
        )
    };

    let mut req = agent.post(&url).set("Content-Type", "application/json");
    let key = resolve_key(cfg);
    if !key.is_empty() {
        req = req.set("Authorization", &format!("Bearer {key}"));
    }
    let resp = req.send_json(body).map_err(|e| match e {
        ureq::Error::Status(code, r) => {
            let text: String = r.into_string().unwrap_or_default();
            format!("HTTP {code}：{}", text.chars().take(200).collect::<String>())
        }
        ureq::Error::Transport(t) => format!("网络错误：{t}"),
    })?;
    let v: Value = resp.into_json().map_err(|e| format!("响应不是 JSON：{e}"))?;
    let text = if ollama {
        v["message"]["content"].as_str().unwrap_or("")
    } else {
        v["choices"][0]["message"]["content"].as_str().unwrap_or("")
    }
    .trim()
    .to_string();
    if text.is_empty() {
        return Err("供应商返回空内容".into());
    }
    Ok(ChatOut {
        text,
        ms: (started.elapsed().as_secs_f64() * 1000.0 * 10.0).round() / 10.0,
        model: cfg.model.clone(),
    })
}

/// 供应商连通性：发一条最小对话，返回耗时与模型回显。
pub fn test(cfg: &ProviderConfig) -> Value {
    match chat(cfg, "你是连通性测试助手。", "只回复两个字：正常") {
        Ok(out) => json!({
            "ok": true,
            "ms": out.ms,
            "model": out.model,
            "reply": out.text.chars().take(80).collect::<String>(),
            "keySource": if cfg.api_key.trim().is_empty() { "env" } else { "config" }
        }),
        Err(e) => json!({"ok": false, "error": e}),
    }
}

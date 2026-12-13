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
    pub input_tokens: u64,
    pub output_tokens: u64,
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
    let agent = ureq::AgentBuilder::new()
        .timeout_connect(Duration::from_secs(5))
        .timeout_read(timeout)
        .timeout(timeout)
        .build();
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
    let (input_tokens, output_tokens) = if ollama {
        (
            json_u64(&v["prompt_eval_count"]),
            json_u64(&v["eval_count"]),
        )
    } else {
        (
            json_u64(&v["usage"]["prompt_tokens"]),
            json_u64(&v["usage"]["completion_tokens"]),
        )
    };
    Ok(ChatOut {
        text,
        ms: (started.elapsed().as_secs_f64() * 1000.0 * 10.0).round() / 10.0,
        model: cfg.model.clone(),
        input_tokens,
        output_tokens,
    })
}

fn json_u64(value: &Value) -> u64 {
    value
        .as_u64()
        .or_else(|| value.as_f64().map(|n| n.max(0.0) as u64))
        .unwrap_or(0)
}

/// 按地址和密钥读取模型清单。Ollama 读 `/api/tags`，其余按 OpenAI 兼容的 `/models`。
pub fn list_models(cfg: &ProviderConfig) -> Value {
    let base = cfg.base_url.trim().trim_end_matches('/');
    if base.is_empty() {
        return json!({"ok": false, "error": "先填写地址"});
    }
    let ollama = is_ollama(cfg);
    let url = if ollama {
        format!("{base}/api/tags")
    } else if base.ends_with("/models") {
        base.to_string()
    } else {
        format!("{base}/models")
    };
    if let Err(error) = allow_model_url(&url) {
        return json!({"ok": false, "error": error});
    }
    let timeout = Duration::from_millis(cfg.timeout_ms.clamp(2000, 20_000));
    let agent = ureq::AgentBuilder::new().timeout(timeout).build();
    let mut req = agent.get(&url).set("Accept", "application/json");
    let key = resolve_key(cfg);
    if !ollama && !key.is_empty() {
        req = req.set("Authorization", &format!("Bearer {key}"));
    }
    let resp = match req.call() {
        Ok(resp) => resp,
        Err(e) => return json!({"ok": false, "error": provider_error(e)}),
    };
    let value: Value = match resp.into_json() {
        Ok(value) => value,
        Err(e) => return json!({"ok": false, "error": format!("响应不是 JSON：{e}")}),
    };
    let models = model_rows(ollama, &value);
    if models.is_empty() {
        return json!({"ok": false, "error": "这个地址没有返回模型"});
    }
    json!({
        "ok": true,
        "engine": if ollama { "ollama" } else { "openai" },
        "count": models.len(),
        "models": models,
    })
}

fn allow_model_url(raw: &str) -> Result<(), String> {
    let https = raw.starts_with("https://");
    let rest = if https {
        raw.trim_start_matches("https://")
    } else if let Some(rest) = raw.strip_prefix("http://") {
        rest
    } else {
        return Err("地址要以 https:// 开头。本机 Ollama 用 http://127.0.0.1".into());
    };
    let hostport = rest.split('/').next().unwrap_or("");
    if hostport.is_empty() || hostport.contains('@') || hostport.contains(' ') {
        return Err("地址无法识别".into());
    }
    let host = if let Some(inside) = hostport.strip_prefix('[') {
        inside.split(']').next().unwrap_or("").to_string()
    } else {
        hostport.split(':').next().unwrap_or("").to_string()
    };
    let loopback = host.eq_ignore_ascii_case("localhost") || host == "127.0.0.1" || host == "::1";
    if !https && !loopback {
        return Err("外网地址只用 https。本机可以用 http://127.0.0.1".into());
    }
    Ok(())
}

fn model_rows(ollama: bool, value: &Value) -> Vec<Value> {
    let mut rows = Vec::new();
    if ollama {
        let Some(list) = value.get("models").and_then(|item| item.as_array()) else {
            return rows;
        };
        for item in list.iter().take(80) {
            let id = item.get("name").and_then(|name| name.as_str()).unwrap_or("").trim();
            if id.is_empty() {
                continue;
            }
            let details = item.get("details");
            let mut parts = Vec::new();
            for key in ["family", "parameter_size", "quantization_level"] {
                if let Some(text) = details.and_then(|d| d.get(key)).and_then(|v| v.as_str()) {
                    if !text.is_empty() {
                        parts.push(text.to_string());
                    }
                }
            }
            rows.push(json!({"id": id, "detail": parts.join(" · ")}));
        }
        return rows;
    }
    let list = value
        .get("data")
        .and_then(|item| item.as_array())
        .or_else(|| value.as_array());
    let Some(list) = list else {
        return rows;
    };
    for item in list.iter().take(80) {
        let id = item
            .get("id")
            .and_then(|name| name.as_str())
            .or_else(|| item.as_str())
            .unwrap_or("")
            .trim();
        if id.is_empty() {
            continue;
        }
        let owned = item.get("owned_by").and_then(|name| name.as_str()).unwrap_or("").trim();
        rows.push(json!({"id": id, "detail": owned}));
    }
    rows
}

fn provider_error(error: ureq::Error) -> String {
    let text = match error {
        ureq::Error::Status(code, response) => {
            let body = response.into_string().unwrap_or_default();
            format!("HTTP {code}：{body}")
        }
        ureq::Error::Transport(transport) => format!("网络错误：{transport}"),
    };
    redact_secret(&text).chars().take(200).collect()
}

fn redact_secret(text: &str) -> String {
    let mut out = String::new();
    let mut rest = text;
    while let Some(index) = rest.find("sk-") {
        out.push_str(&rest[..index]);
        out.push_str("[key]");
        rest = &rest[index + 3..];
        if let Some(end) = rest.find(char::is_whitespace) {
            rest = &rest[end..];
        } else {
            rest = "";
        }
    }
    out.push_str(rest);
    out.replace("Bearer ", "")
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn model_url_stays_on_https_or_loopback() {
        assert!(allow_model_url("https://example.test/v1/models").is_ok());
        assert!(allow_model_url("http://127.0.0.1:11434/api/tags").is_ok());
        assert!(allow_model_url("http://[::1]:11434/api/tags").is_ok());
        assert!(allow_model_url("http://192.168.1.4:11434/api/tags").is_err());
        assert!(allow_model_url("ftp://example.test/models").is_err());
    }

    #[test]
    fn reads_openai_and_ollama_model_rows() {
        let openai = serde_json::json!({"data":[{"id":"qwen4-max","owned_by":"system"},{"id":""}]});
        let rows = model_rows(false, &openai);
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0]["id"], "qwen4-max");
        let ollama = serde_json::json!({"models":[{"name":"gemma4:e2b-it-qat","details":{"family":"gemma4","parameter_size":"4.6B","quantization_level":"Q4_0"}}]});
        let local = model_rows(true, &ollama);
        assert_eq!(local[0]["detail"], "gemma4 · 4.6B · Q4_0");
    }
}

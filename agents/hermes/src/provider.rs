use serde_json::{json, Value};
use std::time::Duration;

#[derive(Clone, Debug)]
pub struct ProviderConfig {
    pub vendor: String,
    pub base_url: String,
    pub model: String,
    pub api_key: String,
    pub timeout_ms: u64,
}

pub fn validate(vendor: &str, base_url: &str, model: &str, api_key: &str, timeout_ms: u64) -> Result<ProviderConfig, String> {
    let vendor = vendor.trim().to_ascii_lowercase();
    if vendor.is_empty() || vendor == "unset" {
        return Err("未配置供应商".into());
    }
    if vendor != "ollama" && vendor != "openai" && vendor != "deepseek" {
        return Err("供应商只接受 ollama、openai 或 deepseek".into());
    }
    let base_url = base_url.trim().trim_end_matches('/').to_string();
    let model = model.trim().to_string();
    if base_url.is_empty() || model.is_empty() {
        return Err("未配置供应商 base URL 或模型名".into());
    }
    let (scheme, host) = split_origin(&base_url)?;
    if vendor == "ollama" {
        if scheme != "http" || host != "127.0.0.1" {
            return Err("Ollama 只能使用 http://127.0.0.1".into());
        }
    } else if scheme != "https" {
        return Err("云供应商必须使用 https".into());
    }
    if vendor != "ollama" && api_key.trim().is_empty() {
        return Err("未配置供应商密钥".into());
    }
    Ok(ProviderConfig {
        vendor,
        base_url,
        model,
        api_key: api_key.trim().to_string(),
        timeout_ms: timeout_ms.clamp(2_000, 120_000),
    })
}

pub fn from_env() -> Result<ProviderConfig, String> {
    let vendor = std::env::var("AGENT_PROVIDER").unwrap_or_default();
    let base = std::env::var("AGENT_BASE_URL").unwrap_or_default();
    let model = std::env::var("AGENT_MODEL").unwrap_or_default();
    let key = std::env::var("AGENT_API_KEY")
        .or_else(|_| std::env::var("DEEPSEEK_API_KEY"))
        .or_else(|_| std::env::var("OPENAI_API_KEY"))
        .unwrap_or_default();
    let timeout = std::env::var("AGENT_TIMEOUT_MS").ok().and_then(|v| v.parse().ok()).unwrap_or(20_000);
    validate(&vendor, &base, &model, &key, timeout)
}

pub fn chat(cfg: &ProviderConfig, system: &str, user: &str) -> Result<String, String> {
    let ollama = cfg.vendor == "ollama";
    let url = if ollama { format!("{}/api/chat", cfg.base_url) } else { format!("{}/chat/completions", cfg.base_url) };
    let body = if ollama {
        json!({
            "model": cfg.model,
            "stream": false,
            "think": false,
            "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
            "options": {"temperature": 0.2, "num_predict": 800}
        })
    } else {
        json!({
            "model": cfg.model,
            "temperature": 0.2,
            "max_tokens": 800,
            "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}]
        })
    };
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_millis(cfg.timeout_ms))
        .redirects(0)
        .build();
    let mut request = agent.post(&url).set("Content-Type", "application/json");
    if !cfg.api_key.is_empty() {
        request = request.set("Authorization", &format!("Bearer {}", cfg.api_key));
    }
    let response = request.send_json(body).map_err(|error| match error {
        ureq::Error::Status(code, body) => {
            let text = body.into_string().unwrap_or_default();
            format!("供应商 HTTP {code}：{}", text.chars().take(180).collect::<String>())
        }
        ureq::Error::Transport(transport) => format!("网络错误：{transport}"),
    })?;
    let parsed: Value = response.into_json().map_err(|_| "供应商返回的不是 JSON".to_string())?;
    let text = if ollama {
        parsed["message"]["content"].as_str().unwrap_or("")
    } else {
        parsed["choices"][0]["message"]["content"].as_str().unwrap_or("")
    }
    .trim()
    .to_string();
    if text.is_empty() {
        return Err("供应商返回空内容".into());
    }
    Ok(text)
}

fn split_origin(url: &str) -> Result<(&str, &str), String> {
    let Some((scheme, rest)) = url.split_once("://") else {
        return Err("供应商地址无法解析".into());
    };
    let host = rest.split(['/', ':', '?']).next().unwrap_or("");
    if host.is_empty() {
        return Err("供应商地址无法解析".into());
    }
    Ok((scheme, host))
}

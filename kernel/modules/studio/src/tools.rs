//! 快速工具：HTTP 工具的真实执行（硬超时 + TTL 缓存 + 并发执行）。
//!
//! 目标是最小化「一次工具调用的墙钟时间」：连接/读取各有毫秒级超时，
//! 同一请求在 TTL 内直接命中内存缓存，多个工具并行执行而不是排队。

use crate::ToolSpec;
use serde::Serialize;
use serde_json::Value;
use std::collections::HashMap;
use std::time::{Duration, Instant};

pub type ToolCache = HashMap<String, (Instant, String)>;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ToolRun {
    pub id: String,
    pub name: String,
    pub ok: bool,
    pub status: u16,
    pub ms: f64,
    pub body: String,
    pub error: String,
    pub cached: bool,
}

fn enc(s: &str) -> String {
    let mut out = String::new();
    for b in s.bytes() {
        if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'~') {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{b:02X}"));
        }
    }
    out
}

fn build_url(tool: &ToolSpec, input: &str) -> String {
    let base = tool.url.trim();
    if base.contains("{{input}}") {
        return base.replace("{{input}}", &enc(input));
    }
    if input.trim().is_empty() {
        return base.to_string();
    }
    let sep = if base.contains('?') { '&' } else { '?' };
    format!("{base}{sep}q={}", enc(input))
}

fn cache_key(method: &str, url: &str, body: &str) -> String {
    format!("{method} {url} {body}")
}

pub fn run_http(tool: &ToolSpec, input: &str, cache: &mut ToolCache) -> ToolRun {
    let started = Instant::now();
    let method = if tool.method.trim().is_empty() {
        "GET".to_string()
    } else {
        tool.method.trim().to_ascii_uppercase()
    };
    let url = build_url(tool, input);
    let body = tool.body.replace("{{input}}", input);
    let key = cache_key(&method, &url, &body);
    if tool.cache_ttl_ms > 0 {
        if let Some((at, cached_body)) = cache.get(&key) {
            if at.elapsed() < Duration::from_millis(tool.cache_ttl_ms) {
                return ToolRun {
                    id: tool.id.clone(),
                    name: tool.name.clone(),
                    ok: true,
                    status: 0,
                    ms: round_ms(started),
                    body: cached_body.clone(),
                    error: String::new(),
                    cached: true,
                };
            }
        }
    }

    let timeout = Duration::from_millis(tool.timeout_ms.clamp(200, 10_000));
    let agent = ureq::AgentBuilder::new()
        .timeout_connect(Duration::from_millis(tool.timeout_ms.clamp(100, 3000)))
        .timeout(timeout)
        .build();
    let mut req = match method.as_str() {
        "POST" => agent.post(&url),
        "PUT" => agent.put(&url),
        "DELETE" => agent.delete(&url),
        _ => agent.get(&url),
    };
    if let Ok(Value::Object(map)) = serde_json::from_str::<Value>(&tool.headers) {
        for (k, v) in map {
            if let Some(text) = v.as_str() {
                req = req.set(&k, text);
            }
        }
    }
    let result = if method == "POST" || method == "PUT" {
        req.set("Content-Type", "application/json").send_string(&body)
    } else {
        req.call()
    };

    match result {
        Ok(resp) => {
            let status = resp.status();
            let text: String = resp.into_string().unwrap_or_default();
            let body: String = text.chars().take(4000).collect();
            if tool.cache_ttl_ms > 0 {
                cache.insert(key, (Instant::now(), body.clone()));
            }
            ToolRun {
                id: tool.id.clone(),
                name: tool.name.clone(),
                ok: (200..400).contains(&status),
                status,
                ms: round_ms(started),
                body,
                error: String::new(),
                cached: false,
            }
        }
        Err(ureq::Error::Status(code, resp)) => {
            let text: String = resp.into_string().unwrap_or_default();
            ToolRun {
                id: tool.id.clone(),
                name: tool.name.clone(),
                ok: false,
                status: code,
                ms: round_ms(started),
                body: text.chars().take(500).collect(),
                error: format!("HTTP {code}"),
                cached: false,
            }
        }
        Err(ureq::Error::Transport(t)) => ToolRun {
            id: tool.id.clone(),
            name: tool.name.clone(),
            ok: false,
            status: 0,
            ms: round_ms(started),
            body: String::new(),
            error: format!("{t}"),
            cached: false,
        },
    }
}

/// 并行执行一批 HTTP 工具；内置工具由调用方先处理。
/// 返回 (结果, 总耗时, 合并后的缓存)——每个线程各持一份缓存，回来后合并。
pub fn run_parallel(
    tools: Vec<ToolSpec>,
    input: String,
    ttl_cache: ToolCache,
) -> (Vec<ToolRun>, f64, ToolCache) {
    let started = Instant::now();
    let mut handles = Vec::new();
    for tool in tools {
        let input = input.clone();
        let cache = ttl_cache.clone();
        handles.push(std::thread::spawn(move || {
            let mut cache = cache;
            let run = run_http(&tool, &input, &mut cache);
            (run, cache)
        }));
    }
    let mut out = Vec::new();
    let mut merged = ttl_cache;
    for h in handles {
        if let Ok((run, cache)) = h.join() {
            out.push(run);
            merged.extend(cache);
        }
    }
    (out, round_ms(started), merged)
}

fn round_ms(started: Instant) -> f64 {
    (started.elapsed().as_secs_f64() * 1000.0 * 100.0).round() / 100.0
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tool(url: &str) -> ToolSpec {
        ToolSpec {
            id: "t1".into(),
            name: "测试".into(),
            kind: "http".into(),
            method: "GET".into(),
            url: url.into(),
            headers: "{}".into(),
            body: String::new(),
            timeout_ms: 300,
            cache_ttl_ms: 0,
            enabled: true,
        }
    }

    #[test]
    fn bad_host_times_out_fast() {
        let mut cache = ToolCache::new();
        let run = run_http(&tool("http://127.0.0.1:1/nope"), "x", &mut cache);
        assert!(!run.ok);
        assert!(run.ms < 2000.0);
    }

    #[test]
    fn url_encodes_input() {
        assert_eq!(build_url(&tool("http://x/a?y=1"), "矿卡 10L"), "http://x/a?y=1&q=%E7%9F%BF%E5%8D%A1%2010L");
        assert_eq!(build_url(&tool("http://x/a/{{input}}"), "a b"), "http://x/a/a%20b");
    }
}

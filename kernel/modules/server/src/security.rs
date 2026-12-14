//! 基础安全：CSRF 来源校验 + 简单速率限制（按来源 IP/路径）。

use crate::http::{Request, Response};
use serde_json::json;
use std::collections::HashMap;
use std::sync::Mutex;

pub struct RateLimiter {
    buckets: Mutex<HashMap<String, (i64, u32)>>,
}

impl RateLimiter {
    pub fn new() -> Self {
        RateLimiter { buckets: Mutex::new(HashMap::new()) }
    }

    fn allow(&self, key: &str, limit: u32, window_secs: i64) -> bool {
        let now = ma_model::now_ms() / 1000;
        let mut map = self.buckets.lock().unwrap_or_else(|e| e.into_inner());
        if map.len() > 20_000 {
            map.retain(|_, (started, _)| now - *started < window_secs);
        }
        let entry = map.entry(key.to_string()).or_insert((now, 0));
        if now - entry.0 >= window_secs {
            *entry = (now, 0);
        }
        entry.1 += 1;
        entry.1 <= limit
    }
}

fn client_ip(req: &Request) -> String {
    req.header("x-forwarded-for")
        .and_then(|v| v.split(',').next())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .or_else(|| req.header("x-real-ip").map(|s| s.trim().to_string()))
        .unwrap_or_else(|| "local".into())
}

fn origin_ok(req: &Request) -> bool {
    let host = req.header("host").unwrap_or("");
    if host.is_empty() {
        return true;
    }
    if let Some(origin) = req.header("origin") {
        let rest = origin.split("://").nth(1).unwrap_or(origin);
        let origin_host = rest.split('/').next().unwrap_or(rest);
        if !origin_host.eq_ignore_ascii_case(host) {
            return false;
        }
    }
    if req.header("sec-fetch-site").map(|s| s.eq_ignore_ascii_case("cross-site")).unwrap_or(false) {
        return false;
    }
    true
}

/// API 请求进入路由前调用；返回 Some 表示直接拒绝。
pub fn guard(req: &Request, rate: &RateLimiter) -> Option<Response> {
    if !req.path.starts_with("/api/") {
        return None;
    }
    let method = req.method.to_uppercase();
    if method != "GET" && method != "HEAD" && !origin_ok(req) {
        return Some(Response::json(
            403,
            &json!({"ok":false,"error":"csrf_blocked","message":"跨站请求被拒绝"}),
        ));
    }
    let ip = client_ip(req);
    let (limit, window) = if req.path.ends_with("/auth/login") {
        (12, 60)
    } else if req.path.contains("/public/") {
        (60, 60)
    } else {
        (600, 60)
    };
    let key = format!("{ip}|{}|{}", method, req.path);
    if !rate.allow(&key, limit, window) {
        return Some(Response::json(
            429,
            &json!({"ok":false,"error":"rate_limited","message":"请求太频繁，请稍后再试"}),
        ));
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;

    fn req(origin: &str) -> Request {
        let mut headers = HashMap::new();
        headers.insert("host".into(), "[::1]:4310".into());
        headers.insert("origin".into(), origin.into());
        Request { method: "POST".into(), path: "/api/v1/auth/login".into(), query: String::new(), headers, body: vec![] }
    }

    #[test]
    fn csrf_origin() {
        assert!(origin_ok(&req("http://[::1]:4310")));
        assert!(!origin_ok(&req("http://evil.example")));
    }

    #[test]
    fn rate_limit_trips() {
        let r = RateLimiter::new();
        assert!(r.allow("k", 2, 60));
        assert!(r.allow("k", 2, 60));
        assert!(!r.allow("k", 2, 60));
    }
}

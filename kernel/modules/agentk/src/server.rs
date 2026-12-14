//! 极简 A2A HTTP 服务：没有 web 框架，一个 TcpListener + 线程。

use serde_json::{json, Value};
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::Arc;

use crate::kernel::Kernel;

pub fn serve(kernel: Arc<Kernel>, bind: &str) -> Result<(), String> {
    if std::env::var("AGENTK_TOKEN").map(|token| token.len() < 32).unwrap_or(true) {
        return Err("AGENTK_TOKEN 必须设置为至少 32 个字符；A2A 服务不会匿名启动".into());
    }
    let listener = TcpListener::bind(bind).map_err(|e| format!("绑定 {bind} 失败：{e}"))?;
    println!("agentk A2A 已启动：http://{bind}/  （{} 个 agent）", kernel.agents.len());
    for stream in listener.incoming().flatten() {
        let k = kernel.clone();
        std::thread::spawn(move || {
            let _ = handle(stream, &k);
        });
    }
    Ok(())
}

struct Req {
    method: String,
    path: String,
    authorization: String,
    body: Vec<u8>,
}

fn read_req(mut s: &TcpStream) -> Result<Req, String> {
    let mut buf = Vec::new();
    let mut tmp = [0u8; 4096];
    let head_end;
    loop {
        let n = s.read(&mut tmp).map_err(|e| e.to_string())?;
        if n == 0 {
            return Err("连接关闭".into());
        }
        buf.extend_from_slice(&tmp[..n]);
        if let Some(p) = find(&buf, b"\r\n\r\n") {
            head_end = p + 4;
            break;
        }
        if buf.len() > 64 * 1024 {
            return Err("请求头过大".into());
        }
    }
    let head = String::from_utf8_lossy(&buf[..head_end]).to_string();
    let mut lines = head.lines();
    let first = lines.next().unwrap_or("");
    let mut parts = first.split_whitespace();
    let method = parts.next().unwrap_or("").to_string();
    let path = parts.next().unwrap_or("/").to_string();
    let mut len = 0usize;
    let mut authorization = String::new();
    for l in lines {
        if let Some((k, v)) = l.split_once(':') {
            if k.eq_ignore_ascii_case("content-length") {
                len = v.trim().parse().unwrap_or(0);
            }
            if k.eq_ignore_ascii_case("authorization") {
                authorization = v.trim().to_string();
            }
        }
    }
    if len > 1_000_000 {
        return Err("请求体过大".into());
    }
    while buf.len() < head_end + len {
        let n = s.read(&mut tmp).map_err(|e| e.to_string())?;
        if n == 0 {
            break;
        }
        buf.extend_from_slice(&tmp[..n]);
    }
    Ok(Req {
        method,
        path: path.split('?').next().unwrap_or("/").to_string(),
        authorization,
        body: buf[head_end..(head_end + len).min(buf.len())].to_vec(),
    })
}

fn find(hay: &[u8], needle: &[u8]) -> Option<usize> {
    hay.windows(needle.len()).position(|w| w == needle)
}

fn handle(mut s: TcpStream, k: &Kernel) -> Result<(), String> {
    let req = read_req(&s)?;
    if !authorized(&req.authorization) {
        let text = "{\"error\":\"unauthorized\"}";
        let response = format!("HTTP/1.1 401 Unauthorized\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}", text.len(), text);
        s.write_all(response.as_bytes()).map_err(|e| e.to_string())?;
        return Ok(());
    }
    let seg: Vec<&str> = req.path.trim_matches('/').split('/').filter(|x| !x.is_empty()).collect();
    let body: Value = serde_json::from_slice(&req.body).unwrap_or(Value::Null);
    let (status, out) = route(k, &req.method, &seg, &body);
    let text = serde_json::to_string_pretty(&out).unwrap_or_default();
    let status_text = match status { 200 => "OK", 400 => "Bad Request", 401 => "Unauthorized", 404 => "Not Found", 413 => "Payload Too Large", _ => "Error" };
    let resp = format!(
        "HTTP/1.1 {status} {}\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
        status_text,
        text.len(),
        text
    );
    s.write_all(resp.as_bytes()).map_err(|e| e.to_string())?;
    Ok(())
}

fn authorized(header: &str) -> bool {
    let expected = std::env::var("AGENTK_TOKEN").ok();
    authorize_from(expected.as_deref(), header)
}

fn authorize_from(env_token: Option<&str>, header: &str) -> bool {
    let Some(provided) = header.strip_prefix("Bearer ") else { return false };
    let Some(expected) = env_token else { return false };
    if expected.len() < 32 || provided.len() != expected.len() { return false; }
    provided.as_bytes().iter().zip(expected.as_bytes()).fold(0u8, |diff, (a, b)| diff | (a ^ b)) == 0
}

fn route(k: &Kernel, method: &str, seg: &[&str], body: &Value) -> (u16, Value) {
    match (method, seg) {
        ("GET", ["health"]) => (
            200,
            json!({"ok": true, "agents": k.agents.len(), "workflows": k.workflows.len()}),
        ),
        ("GET", ["agents"]) => (200, json!({"agents": k.cards()})),
        ("GET", ["agents", id]) => match k.card(id) {
            Some(c) => (200, c),
            None => (404, json!({"error": "agent_not_found", "message": id})),
        },
        ("GET", ["agents", id, "memory"]) => match k.agents.get(*id) {
            Some(a) => (200, a.memory_snapshot()),
            None => (404, json!({"error": "agent_not_found"})),
        },
        ("POST", ["agents", id, "messages"]) => {
            let text = body.get("text").and_then(|v| v.as_str()).unwrap_or("");
            if text.trim().is_empty() {
                return (400, json!({"error": "missing_text"}));
            }
            match k.dispatch(id, text, body.get("contextId").and_then(|v| v.as_str())) {
                Ok(t) => (200, serde_json::to_value(t).unwrap_or_default()),
                Err(e) => (500, json!({"error": "dispatch_failed", "message": e})),
            }
        }
        ("POST", ["agents", id, "tools", tool]) => match k.agents.get(*id) {
            Some(a) => match a.call_tool(tool, body.get("input").unwrap_or(&Value::Null)) {
                Ok(v) => (200, json!({"ok": true, "result": v})),
                Err(e) => (400, json!({"ok": false, "error": e})),
            },
            None => (404, json!({"error": "agent_not_found"})),
        },
        ("GET", ["tasks", id]) => match k.task(id) {
            Some(t) => (200, serde_json::to_value(t).unwrap_or_default()),
            None => (404, json!({"error": "task_not_found"})),
        },
        ("GET", ["workflows"]) => (
            200,
            json!({"workflows": k.workflows.values().collect::<Vec<_>>()}),
        ),
        ("POST", ["workflows", id, "run"]) => {
            let input = body.get("input").and_then(|v| v.as_str()).unwrap_or("");
            match k.run_workflow(id, input) {
                Ok(r) => (200, serde_json::to_value(r).unwrap_or_default()),
                Err(e) => (404, json!({"error": "workflow_failed", "message": e})),
            }
        }
        ("POST", ["a2a"]) => a2a(k, body),
        _ => (404, json!({"error": "not_found", "path": seg.join("/")})),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a2a_requires_configured_bearer_token() {
        let token = "0123456789abcdef0123456789abcdef";
        assert!(authorize_from(Some(token), &format!("Bearer {token}")));
        assert!(!authorize_from(Some(token), "Bearer short"));
        assert!(!authorize_from(Some(token), ""));
        assert!(!authorize_from(None, &format!("Bearer {token}")));
    }
}

fn a2a(k: &Kernel, body: &Value) -> (u16, Value) {
    let id = body.get("id").cloned().unwrap_or(Value::Null);
    let method = body.get("method").and_then(|v| v.as_str()).unwrap_or("");
    let params = body.get("params").cloned().unwrap_or(Value::Null);
    let result = match method {
        "message/send" => {
            let agent = params
                .get("agentId")
                .and_then(|v| v.as_str())
                .or_else(|| params.get("agent").and_then(|v| v.as_str()))
                .unwrap_or("");
            let text = params
                .get("message")
                .and_then(|m| m.get("parts"))
                .and_then(|p| p.as_array())
                .map(|arr| {
                    arr.iter()
                        .filter_map(|x| x.get("text").and_then(|t| t.as_str()))
                        .collect::<Vec<_>>()
                        .join("\n")
                })
                .unwrap_or_default();
            match k.dispatch(agent, &text, params.get("contextId").and_then(|v| v.as_str())) {
                Ok(t) => serde_json::to_value(t).unwrap_or(Value::Null),
                Err(e) => {
                    return rpc_err(id, -32000, &e);
                }
            }
        }
        "tasks/get" => {
            let tid = params.get("id").and_then(|v| v.as_str()).unwrap_or("");
            match k.task(tid) {
                Some(t) => serde_json::to_value(t).unwrap_or(Value::Null),
                None => return rpc_err(id, -32001, "task not found"),
            }
        }
        "agent/card" => {
            let aid = params.get("agentId").and_then(|v| v.as_str()).unwrap_or("");
            match k.card(aid) {
                Some(c) => c,
                None => return rpc_err(id, -32002, "agent not found"),
            }
        }
        "agents/list" => json!(k.cards()),
        _ => return rpc_err(id, -32601, &format!("unknown method {method}")),
    };
    (200, json!({"jsonrpc": "2.0", "id": id, "result": result}))
}

fn rpc_err(id: Value, code: i64, msg: &str) -> (u16, Value) {
    (
        200,
        json!({"jsonrpc": "2.0", "id": id, "error": {"code": code, "message": msg}}),
    )
}

//! 接口口径（module: api）
//!
//! `/api/v1/agents/{id}/chat | orders | handoff` 三件事的信封格式与网页版 `apiResponse()` 一致：
//! Bearer token、错误体、reply 结构、usage、request_id、at。
//! 差别只有一处：延迟是真测的（网页版为了演示网络，故意加了 18 ms）。

use ma_brain as brain;
use ma_model::*;
use serde_json::{json, Value};
use std::time::Instant;

#[derive(Debug, Clone)]
pub struct ApiResult {
    pub status: u16,
    pub body: Value,
    pub ms: f64,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Action {
    Chat,
    Orders,
    Handoff,
}

impl Action {
    pub fn parse(s: &str) -> Option<Action> {
        match s {
            "chat" => Some(Action::Chat),
            "orders" => Some(Action::Orders),
            "handoff" => Some(Action::Handoff),
            _ => None,
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Action::Chat => "chat",
            Action::Orders => "orders",
            Action::Handoff => "handoff",
        }
    }
}

fn known_agent(state: &AppState, id: &str) -> bool {
    agent_by_id(id).is_some() || state.custom.iter().any(|c| c.id == id)
}

pub fn api_response(
    state: &mut AppState,
    agent_id: &str,
    action: Action,
    body: &Value,
    auth_header: Option<&str>,
) -> ApiResult {
    let started = Instant::now();
    let finish = |status: u16, payload: Value, started: Instant| ApiResult {
        status,
        body: payload,
        ms: (started.elapsed().as_secs_f64() * 1000.0 * 10.0).round() / 10.0,
    };

    if !known_agent(state, agent_id) {
        return finish(
            404,
            json!({"error":"agent_not_found","message": format!("没有 {agent_id} 这个部门 Agent")}),
            started,
        );
    }

    let expect = format!("Bearer {}", brain::api_token(agent_id));
    if let Some(given) = auth_header {
        if given != expect {
            return finish(
                401,
                json!({
                    "error": "unauthorized",
                    "message": "Authorization 需要是部门自己的 Bearer token",
                    "expect": expect
                }),
                started,
            );
        }
    }

    match action {
        Action::Chat => {
            let message = body
                .get("message")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();
            if message.is_empty() {
                return finish(
                    422,
                    json!({"error":"invalid_request","message":"message 不能为空","field":"message"}),
                    started,
                );
            }
            let reply = brain::agent_reply(state, agent_id, &message);
            let model = agent_by_id(agent_id)
                .map(|a| {
                    a.model
                        .split(" · ")
                        .next()
                        .unwrap_or("local-rule-based")
                        .to_string()
                })
                .unwrap_or_else(|| "local-rule-based".to_string());
            let usage_in = brain::text_metrics(&message).0;
            let usage_out = brain::text_metrics(&reply.text).0;
            finish(
                200,
                json!({
                    "object": "agent.reply",
                    "agent": agent_id,
                    "model": model,
                    "request_id": uid("req_"),
                    "at": iso8601(now_ms()),
                    "latency_ms": (started.elapsed().as_secs_f64() * 1000.0 * 10.0).round() / 10.0,
                    "reply": {
                        "text": reply.text,
                        "chips": reply.chips,
                        "handoff": reply.handoff,
                        "order_id": reply.order_id,
                        "card": reply.card,
                    },
                    "usage": { "input_tokens": usage_in, "output_tokens": usage_out }
                }),
                started,
            )
        }

        Action::Orders => {
            // Agent 的订单接口也必须以流程当前阶段为准，不能用历史 owner 放行。
            let mut seen = Vec::new();
            let mine: Vec<&Order> = state
                .orders
                .iter()
                .filter(|o| {
                    if seen.iter().any(|id: &String| id == &o.id) {
                        return false;
                    }
                    seen.push(o.id.clone());
                    true
                })
                .filter(|o| {
                    state
                        .stage(&o.stage_id)
                        .map(|s| s.owner == agent_id)
                        .unwrap_or(false)
                })
                .collect();
            let data: Vec<Value> = mine
                .iter()
                .map(|o| {
                    json!({
                        "order_id": o.id,
                        "customer": o.customer,
                        "product": o.product,
                        "status": o.status,
                        "amount": o.amount,
                        "stage": state.stage(&o.stage_id).map(|s| s.name.clone()),
                        "due_at": iso8601(o.due_at),
                    })
                })
                .collect();
            finish(
                200,
                json!({"object":"list","agent":agent_id,"count": mine.len(),"data": data}),
                started,
            )
        }

        Action::Handoff => {
            let to = body
                .get("to")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let topic = body
                .get("topic")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            if to.is_empty() || topic.is_empty() {
                return finish(
                    422,
                    json!({"error":"invalid_request","message":"to 与 topic 必填"}),
                    started,
                );
            }
            let order_id = body
                .get("order_id")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let target = person(state, &to);
            let summary = body
                .get("summary")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string())
                .unwrap_or_else(|| format!("{agent_id} → {}：{topic}", target.name));
            let ev = A2AEvent {
                id: uid("a"),
                at: now_ms(),
                from: agent_id.to_string(),
                to: to.clone(),
                topic: topic.clone(),
                order_id: order_id.clone(),
                summary,
                status: EventStatus::Delivered,
            };
            state.events.insert(0, ev.clone());
            finish(
                202,
                json!({
                    "object": "handoff",
                    "task_id": ev.id,
                    "status": "accepted",
                    "from": agent_id,
                    "to": to,
                    "target_name": target.name,
                    "topic": topic,
                    "order_id": if order_id.is_empty() { Value::Null } else { Value::String(order_id) },
                    "at": iso8601(ev.at),
                    "next": format!("GET /api/v1/agents/{}/orders", ev.to),
                }),
                started,
            )
        }
    }
}

/// `GET /api/v1/agents`：部门清单与各自的接口地址。
pub fn agents_index() -> Value {
    let data: Vec<Value> = agents()
        .iter()
        .map(|a| {
            json!({
                "id": a.id,
                "name": a.name,
                "short": a.short,
                "role": a.role,
                "dept": a.dept,
                "base": format!("/api/v1/agents/{}", a.id),
                "token": a.token,
                "actions": a.actions,
                "topics": a.topics,
                "sla": a.sla,
                "sample": a.sample,
            })
        })
        .collect();
    json!({"object":"list","count": data.len(),"data": data})
}

/// `GET /api/v1/agents/{id}`：单部门详情 + 接入参数。
pub fn agent_detail(id: &str) -> Option<Value> {
    let a = agent_by_id(id)?;
    Some(json!({
        "object": "agent",
        "id": a.id,
        "name": a.name,
        "role": a.role,
        "dept": a.dept,
        "purpose": a.purpose,
        "model": a.model,
        "rules": a.rules,
        "skills": a.skills,
        "datasets": a.datasets,
        "handoff_to": a.handoff_to,
        "topics": a.topics,
        "sla": a.sla,
        "actions": a.actions,
        "token": a.token,
        "sample": a.sample,
        "endpoints": {
            "chat": "POST /api/v1/agents/{id}/chat",
            "orders": "GET /api/v1/agents/{id}/orders",
            "handoff": "POST /api/v1/agents/{id}/handoff"
        }
    }))
}

/// 机制表：内核里真实使用的原版参数（出处见 docs/MECHANICS.md）。
pub fn mechanisms() -> Value {
    json!({
        "object": "mechanisms",
        "limits": {
            "label_max_length": LIMITS.label_max_length,
            "secret_name_max_length": LIMITS.secret_name_max_length,
            "secret_value_max_kib": LIMITS.secret_value_max_kib,
            "auto_review_max_entries": LIMITS.auto_review_max_entries,
            "binding_code_length": LIMITS.binding_code_length,
            "read_file_max_bytes": LIMITS.read_file_max_bytes,
            "edit_file_max_chars": LIMITS.edit_file_max_chars
        },
        "retry": {
            "max_retries": RETRY.max_retries,
            "base_delay_ms": RETRY.base_delay_ms,
            "factor": RETRY.factor,
            "max_delay_ms": RETRY.max_delay_ms,
            "retry_on": RETRY.retry_on,
            "example_third_attempt_ms": retry_delay_ms(3)
        },
        "permissions": {
            "modes": ["always", "ask", "never"],
            "allow_scope_note": ALLOW_SCOPE_NOTE
        },
        "flow": default_flow().iter().map(|s| json!({
            "id": s.id, "name": s.name, "owner": s.owner,
            "status": s.status, "approval": s.approval, "topic": s.topic
        })).collect::<Vec<_>>(),
        "products": products()
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use ma_state::seed::fresh;

    fn call(
        state: &mut AppState,
        agent: &str,
        action: Action,
        body: Value,
        auth: Option<&str>,
    ) -> ApiResult {
        api_response(state, agent, action, &body, auth)
    }

    #[test]
    fn unknown_agent_is_404() {
        let mut s = fresh();
        let r = call(
            &mut s,
            "nobody",
            Action::Chat,
            json!({"message":"hi"}),
            None,
        );
        assert_eq!(r.status, 404);
        assert_eq!(r.body["error"], "agent_not_found");
    }

    #[test]
    fn wrong_token_is_401_with_expect() {
        let mut s = fresh();
        let r = call(
            &mut s,
            "cs",
            Action::Chat,
            json!({"message":"hi"}),
            Some("Bearer nope"),
        );
        assert_eq!(r.status, 401);
        assert_eq!(r.body["expect"], "Bearer qp_cs_7f3c2a");
        let ok = call(
            &mut s,
            "cs",
            Action::Chat,
            json!({"message":"hi"}),
            Some("Bearer qp_cs_7f3c2a"),
        );
        assert_eq!(ok.status, 200);
    }

    #[test]
    fn empty_message_is_422() {
        let mut s = fresh();
        let r = call(&mut s, "cs", Action::Chat, json!({"message":"   "}), None);
        assert_eq!(r.status, 422);
        assert_eq!(r.body["field"], "message");
    }

    #[test]
    fn chat_envelope_is_complete() {
        let mut s = fresh();
        let r = call(
            &mut s,
            "manufacturing",
            Action::Chat,
            json!({"message":"台架结果怎么样"}),
            None,
        );
        assert_eq!(r.status, 200);
        assert_eq!(r.body["object"], "agent.reply");
        assert_eq!(r.body["agent"], "manufacturing");
        assert_eq!(r.body["model"], "deepseek-chat");
        assert!(r.body["reply"]["text"]
            .as_str()
            .unwrap()
            .contains("16.2 kPa"));
        assert!(r.body["reply"]["card"]["kind"] == "table");
        assert!(r.body["usage"]["input_tokens"].as_u64().unwrap() > 0);
        assert!(r.body["request_id"].as_str().unwrap().starts_with("req_"));
        assert!(r.body["at"].as_str().unwrap().ends_with('Z'));
    }

    #[test]
    fn orders_are_scoped_by_owner() {
        let mut s = fresh();
        let r = call(&mut s, "finance", Action::Orders, json!({}), None);
        assert_eq!(r.status, 200);
        assert_eq!(r.body["count"], 1);
        assert_eq!(r.body["data"][0]["order_id"], "P20261126003");
        assert_eq!(r.body["data"][0]["stage"], "核价与信用");
    }

    #[test]
    fn handoff_requires_fields_and_appends_event() {
        let mut s = fresh();
        let before = s.events.len();
        let bad = call(&mut s, "cs", Action::Handoff, json!({"to":"finance"}), None);
        assert_eq!(bad.status, 422);
        assert_eq!(s.events.len(), before);

        let ok = call(
            &mut s,
            "cs",
            Action::Handoff,
            json!({"to":"finance","topic":"quote.request","order_id":"P20261126102000","summary":"请核价"}),
            None,
        );
        assert_eq!(ok.status, 202);
        assert_eq!(ok.body["target_name"], "财务");
        assert_eq!(ok.body["next"], "GET /api/v1/agents/finance/orders");
        assert_eq!(s.events.len(), before + 1);
        assert_eq!(s.events[0].summary, "请核价");
    }

    #[test]
    fn agent_docs_and_mechanisms_expose_real_values() {
        let index = agents_index();
        assert_eq!(index["count"], 5);
        let one = agent_detail("cs").expect("客服详情");
        assert_eq!(one["token"], "qp_cs_7f3c2a");
        assert!(agent_detail("nobody").is_none());
        let m = mechanisms();
        assert_eq!(m["limits"]["edit_file_max_chars"], 150_000);
        assert_eq!(m["retry"]["example_third_attempt_ms"], 2000);
        assert_eq!(m["flow"].as_array().unwrap().len(), 6);
    }
}

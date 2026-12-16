//! 客服看到的客户对话。只记录客户与客服 AI、以及接管后的人工回复。
//! 不写入员工自己和部门助手的对话。

use crate::http::Response;
use crate::Ctx;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

static GATE: Mutex<()> = Mutex::new(());
static SEQ: AtomicU64 = AtomicU64::new(1);

#[derive(Serialize, Deserialize, Clone, Default)]
struct Book {
    threads: Vec<Thread>,
}

#[derive(Serialize, Deserialize, Clone, Default)]
struct Topic {
    id: String,
    #[serde(default)]
    title: String,
    #[serde(default)]
    at: i64,
}

#[derive(Serialize, Deserialize, Clone)]
struct Thread {
    customer_id: String,
    customer_name: String,
    company: String,
    channel: String,
    mode: String,
    holder_id: String,
    holder_name: String,
    #[serde(default)]
    topics: Vec<Topic>,
    messages: Vec<Turn>,
}

#[derive(Clone)]
pub struct InboxFile {
    pub id: String,
    pub name: String,
    pub kind: String,
    pub detail: String,
}

#[derive(Serialize, Deserialize, Clone, Default)]
struct FileRef {
    id: String,
    name: String,
    kind: String,
    #[serde(default)]
    detail: String,
}

#[derive(Serialize, Deserialize, Clone)]
struct Turn {
    id: String,
    at: i64,
    from: String,
    name: String,
    text: String,
    #[serde(default)]
    topic: String,
    #[serde(default)]
    files: Vec<FileRef>,
}

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

fn next_id() -> String {
    format!("in_{}_{}", now_ms(), SEQ.fetch_add(1, Ordering::Relaxed))
}

fn new_topic_id() -> String {
    format!("tp_{}_{}", now_ms(), SEQ.fetch_add(1, Ordering::Relaxed))
}

fn book_path(ctx: &Ctx) -> PathBuf {
    ctx.var_dir.join("cs-inbox.json")
}

fn topic_ok(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 40
        && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
}

fn topic_display(title: &str) -> String {
    let title = title.trim();
    if title.is_empty() { "新话题".into() } else { title.to_string() }
}

fn title_from(text: &str) -> String {
    let flat: String = text.replace(['\n', '\r'], " ").trim().chars().take(18).collect();
    match flat.trim() {
        "" => String::new(),
        "（图片）" => "图片".into(),
        "（文件）" => "文件".into(),
        "（附件）" => "附件".into(),
        other => other.to_string(),
    }
}

/// 旧数据没有话题：整通对话归到一个话题里；还没归类的消息补到第一个话题。
fn normalize(thread: &mut Thread) {
    if thread.topics.is_empty() && !thread.messages.is_empty() {
        let first_at = thread.messages.first().map(|m| m.at).unwrap_or(0);
        let id = format!("tp_legacy_{first_at}");
        thread.topics.push(Topic { id, title: String::new(), at: first_at });
    }
    let Some(first) = thread.topics.first().map(|t| t.id.clone()) else {
        return;
    };
    let known: Vec<String> = thread.topics.iter().map(|t| t.id.clone()).collect();
    for message in thread.messages.iter_mut() {
        if message.topic.is_empty() || !known.iter().any(|id| id == &message.topic) {
            message.topic = first.clone();
        }
    }
    for index in 0..thread.topics.len() {
        if !thread.topics[index].title.trim().is_empty() {
            continue;
        }
        let id = thread.topics[index].id.clone();
        let title = thread
            .messages
            .iter()
            .find(|m| m.topic == id && m.from == "customer")
            .map(|m| title_from(&m.text))
            .unwrap_or_default();
        thread.topics[index].title = title;
    }
}

fn load(path: &Path) -> Book {
    let mut book: Book = fs::read_to_string(path)
        .ok()
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_default();
    for thread in book.threads.iter_mut() {
        normalize(thread);
    }
    book
}

fn store(path: &Path, book: &Book) {
    if let Some(dir) = path.parent() {
        let _ = fs::create_dir_all(dir);
    }
    let tmp = path.with_extension("json.tmp");
    if let Ok(text) = serde_json::to_string(book) {
        if fs::write(&tmp, text).is_ok() {
            let _ = fs::rename(&tmp, path);
        }
    }
}

fn update(path: &Path, change: impl FnOnce(&mut Book)) {
    let _guard = GATE.lock().unwrap_or_else(|e| e.into_inner());
    let mut book = load(path);
    change(&mut book);
    store(path, &book);
}

fn read(path: &Path) -> Book {
    let _guard = GATE.lock().unwrap_or_else(|e| e.into_inner());
    load(path)
}

pub fn is_human(ctx: &Ctx, customer_id: &str, channel: &str) -> bool {
    is_human_at(&book_path(ctx), customer_id, channel)
}

pub fn ai_paused(ctx: &Ctx, customer_id: &str, channel: &str) -> bool {
    paused_at(&book_path(ctx), customer_id, channel)
}

pub fn mode_of(ctx: &Ctx, customer_id: &str, channel: &str) -> String {
    read(&book_path(ctx))
        .threads
        .iter()
        .find(|t| t.customer_id == customer_id && t.channel == channel)
        .map(|t| t.mode.clone())
        .unwrap_or_else(|| "ai".into())
}

fn is_human_at(path: &Path, customer_id: &str, channel: &str) -> bool {
    read(path).threads.iter().any(|t| {
        t.customer_id == customer_id && t.channel == channel && t.mode == "human"
    })
}

fn paused_at(path: &Path, customer_id: &str, channel: &str) -> bool {
    read(path).threads.iter().any(|t| {
        t.customer_id == customer_id && t.channel == channel && t.mode != "ai"
    })
}

pub fn push_ai(ctx: &Ctx, customer_id: &str, name: &str, company: &str, channel: &str, topic: &str, question: &str, answer: &str, files: &[InboxFile]) {
    let path = book_path(ctx);
    update(&path, |book| {
        let thread = ensure(book, customer_id, name, company, channel);
        let topic_id = resolve_topic(thread, topic);
        push_turn(thread, &topic_id, "customer", name, question, files);
        push_turn(thread, &topic_id, "ai", "客服 AI", answer, &[]);
    });
}

pub fn push_customer(ctx: &Ctx, customer_id: &str, name: &str, company: &str, channel: &str, topic: &str, text: &str, files: &[InboxFile]) {
    let path = book_path(ctx);
    update(&path, |book| {
        let thread = ensure(book, customer_id, name, company, channel);
        let topic_id = resolve_topic(thread, topic);
        push_turn(thread, &topic_id, "customer", name, text, files);
    });
}

fn resolve_topic(thread: &mut Thread, wanted: &str) -> String {
    let wanted = wanted.trim();
    if topic_ok(wanted) {
        if !thread.topics.iter().any(|t| t.id == wanted) {
            thread.topics.push(Topic { id: wanted.to_string(), title: String::new(), at: now_ms() });
        }
        return wanted.to_string();
    }
    if let Some(last) = thread.topics.last() {
        return last.id.clone();
    }
    let id = new_topic_id();
    thread.topics.push(Topic { id: id.clone(), title: String::new(), at: now_ms() });
    id
}

fn ensure<'a>(book: &'a mut Book, customer_id: &str, name: &str, company: &str, channel: &str) -> &'a mut Thread {
    if let Some(index) = book
        .threads
        .iter()
        .position(|t| t.customer_id == customer_id && t.channel == channel)
    {
        if !name.is_empty() {
            book.threads[index].customer_name = name.to_string();
        }
        if !company.is_empty() {
            book.threads[index].company = company.to_string();
        }
        return &mut book.threads[index];
    }
    book.threads.push(Thread {
        customer_id: customer_id.to_string(),
        customer_name: name.to_string(),
        company: company.to_string(),
        channel: channel.to_string(),
        mode: "ai".into(),
        holder_id: String::new(),
        holder_name: String::new(),
        topics: Vec::new(),
        messages: Vec::new(),
    });
    book.threads.last_mut().unwrap()
}

fn push_turn(thread: &mut Thread, topic: &str, from: &str, name: &str, text: &str, files: &[InboxFile]) {
    let mut text = clip(text, 2000);
    if text.is_empty() && files.is_empty() {
        return;
    }
    if text.is_empty() {
        text = "（附件）".into();
    }
    let topic_id = resolve_topic(thread, topic);
    if from == "customer" {
        if let Some(row) = thread.topics.iter_mut().find(|t| t.id == topic_id) {
            if row.title.trim().is_empty() {
                row.title = title_from(&text);
            }
        }
    }
    thread.messages.push(Turn {
        id: next_id(),
        at: now_ms(),
        from: from.to_string(),
        name: name.to_string(),
        text,
        topic: topic_id,
        files: files
            .iter()
            .map(|file| FileRef {
                id: file.id.clone(),
                name: file.name.clone(),
                kind: file.kind.clone(),
                detail: file.detail.clone(),
            })
            .collect(),
    });
    if thread.messages.len() > 200 {
        let extra = thread.messages.len() - 200;
        thread.messages.drain(0..extra);
    }
}

fn clip(text: &str, max: usize) -> String {
    text.trim().chars().take(max).collect()
}

pub fn channel_of(value: Option<&str>) -> &'static str {
    if value == Some("after") { "after" } else { "sales" }
}

pub fn customer_ok(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 40
        && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
}

fn msg_view(message: &Turn) -> Value {
    json!({
        "id": message.id,
        "at": message.at,
        "from": message.from,
        "name": message.name,
        "text": message.text,
        "topicId": message.topic,
        "files": message.files.iter().map(|file| json!({
            "id": file.id,
            "name": file.name,
            "kind": file.kind,
            "detail": file.detail,
        })).collect::<Vec<_>>(),
    })
}

fn topic_view(topic: &Topic) -> Value {
    json!({
        "id": topic.id,
        "title": topic_display(&topic.title),
        "at": topic.at,
    })
}

fn view_thread(thread: &Thread) -> Value {
    json!({
        "customerId": thread.customer_id,
        "name": thread.customer_name,
        "company": thread.company,
        "channel": thread.channel,
        "mode": thread.mode,
        "handoff": thread.mode != "ai",
        "holderName": thread.holder_name,
        "topics": thread.topics.iter().map(topic_view).collect::<Vec<_>>(),
        "messages": thread.messages.iter().map(msg_view).collect::<Vec<_>>()
    })
}

fn summarize(book: &Book, id: &str, name: &str, company: &str, channel: &str) -> Value {
    let thread = book
        .threads
        .iter()
        .find(|t| t.customer_id == id && t.channel == channel);
    let last = thread.and_then(|t| t.messages.last());
    json!({
        "customerId": id,
        "name": thread.map(|t| t.customer_name.as_str()).filter(|s| !s.is_empty()).unwrap_or(name),
        "company": thread.map(|t| t.company.as_str()).filter(|s| !s.is_empty()).unwrap_or(company),
        "channel": channel,
        "mode": thread.map(|t| t.mode.as_str()).unwrap_or("ai"),
        "holderName": thread.map(|t| t.holder_name.as_str()).unwrap_or(""),
        "lastAt": last.map(|m| m.at).unwrap_or(0),
        "preview": last.map(|m| clip(&m.text, 80)).unwrap_or_else(|| "还没有对话".into()),
    })
}

pub fn list(ctx: &Ctx) -> Response {
    let book = read(&book_path(ctx));
    let people = {
        let studio = ctx.studio.lock().unwrap_or_else(|e| e.into_inner());
        studio
            .doc()
            .customers
            .iter()
            .filter(|c| c.enabled && customer_ok(&c.id))
            .map(|c| (c.id.clone(), c.contact.clone(), c.company.clone()))
            .collect::<Vec<_>>()
    };
    let mut seen = std::collections::BTreeSet::new();
    let mut threads = Vec::new();
    for (id, name, company) in &people {
        for channel in ["sales", "after"] {
            seen.insert(format!("{id}\t{channel}"));
            threads.push(summarize(&book, id, name, company, channel));
        }
    }
    for thread in &book.threads {
        let key = format!("{}\t{}", thread.customer_id, thread.channel);
        if seen.contains(&key) || thread.messages.is_empty() {
            continue;
        }
        threads.push(summarize(
            &book,
            &thread.customer_id,
            &thread.customer_name,
            &thread.company,
            &thread.channel,
        ));
    }
    threads.sort_by(|a, b| {
        let at = |row: &Value| row.get("lastAt").and_then(|n| n.as_i64()).unwrap_or(0);
        at(b).cmp(&at(a))
    });
    Response::json(200, &json!({"threads": threads}))
}

pub fn open(ctx: &Ctx, customer_id: &str, channel: &str) -> Response {
    if !customer_ok(customer_id) {
        return Response::json(400, &json!({"error":"bad_customer","message":"客户编号无效"}));
    }
    let book = read(&book_path(ctx));
    let Some(thread) = book.threads.iter().find(|t| t.customer_id == customer_id && t.channel == channel) else {
        return Response::json(200, &json!({
            "customerId": customer_id,
            "channel": channel,
            "mode": "ai",
            "holderName": "",
            "messages": []
        }));
    };
    Response::json(200, &view_thread(thread))
}

pub fn customer_thread(ctx: &Ctx, customer_id: &str, channel: &str) -> Response {
    open(ctx, customer_id, channel)
}

pub fn takeover(ctx: &Ctx, customer_id: &str, name: &str, company: &str, channel: &str, staff_id: &str, staff_name: &str) -> Response {
    if !customer_ok(customer_id) {
        return Response::json(400, &json!({"error":"bad_customer","message":"客户编号无效"}));
    }
    let path = book_path(ctx);
    update(&path, |book| {
        let thread = ensure(book, customer_id, name, company, channel);
        thread.mode = "human".into();
        thread.holder_id = staff_id.to_string();
        thread.holder_name = staff_name.to_string();
    });
    open(ctx, customer_id, channel)
}

pub fn release(ctx: &Ctx, customer_id: &str, channel: &str, staff_id: &str) -> Response {
    if !customer_ok(customer_id) {
        return Response::json(400, &json!({"error":"bad_customer","message":"客户编号无效"}));
    }
    let path = book_path(ctx);
    let mut missing = false;
    let mut held_by_other = false;
    update(&path, |book| {
        let Some(thread) = book.threads.iter_mut().find(|t| t.customer_id == customer_id && t.channel == channel) else {
            missing = true;
            return;
        };
        if thread.mode == "human" && !thread.holder_id.is_empty() && thread.holder_id != staff_id {
            held_by_other = true;
            return;
        }
        thread.mode = "ai".into();
        thread.holder_id.clear();
        thread.holder_name.clear();
    });
    if missing {
        return Response::json(404, &json!({"error":"no_thread","message":"还没有这通客户对话"}));
    }
    if held_by_other {
        return Response::json(403, &json!({"error":"held","message":"这通对话由另一位客服接管着"}));
    }
    open(ctx, customer_id, channel)
}

pub fn request_human(ctx: &Ctx, customer_id: &str, name: &str, company: &str, channel: &str, topic: &str) -> Response {
    if !customer_ok(customer_id) {
        return Response::json(400, &json!({"error":"bad_customer","message":"客户编号无效"}));
    }
    let path = book_path(ctx);
    let mut fresh = false;
    update(&path, |book| {
        let thread = ensure(book, customer_id, name, company, channel);
        if thread.mode == "ai" {
            thread.mode = "waiting".into();
            let topic_id = resolve_topic(thread, topic);
            push_turn(thread, &topic_id, "customer", name, "转人工", &[]);
            fresh = true;
        }
    });
    let opened = open(ctx, customer_id, channel);
    let mut value = serde_json::from_slice::<Value>(&opened.body).unwrap_or_else(|_| json!({}));
    value["fresh"] = json!(fresh);
    value["takenOver"] = json!(true);
    value["answer"] = json!(if fresh {
        "已转给客服同事。请在这里等回复，助手先不继续答。"
    } else {
        ""
    });
    Response::json(opened.status, &value)
}

pub fn reply(ctx: &Ctx, customer_id: &str, channel: &str, staff_id: &str, staff_name: &str, text: &str, files: &[InboxFile]) -> Response {
    if !customer_ok(customer_id) {
        return Response::json(400, &json!({"error":"bad_customer","message":"客户编号无效"}));
    }
    let mut text = clip(text, 2000);
    if text.is_empty() {
        text = if files.iter().any(|file| file.kind == "image") {
            "（图片）".into()
        } else if !files.is_empty() {
            "（文件）".into()
        } else {
            String::new()
        };
    }
    if text.is_empty() {
        return Response::json(400, &json!({"error":"empty","message":"回复不能为空"}));
    }
    let path = book_path(ctx);
    let mut missing = false;
    let mut not_held = false;
    update(&path, |book| {
        let Some(thread) = book.threads.iter_mut().find(|t| t.customer_id == customer_id && t.channel == channel) else {
            missing = true;
            return;
        };
        if thread.mode != "human" || thread.holder_id != staff_id {
            not_held = true;
            return;
        }
        let topic = thread
            .messages
            .last()
            .map(|m| m.topic.clone())
            .filter(|id| !id.is_empty())
            .or_else(|| thread.topics.last().map(|t| t.id.clone()))
            .unwrap_or_default();
        push_turn(thread, &topic, "staff", staff_name, &text, files);
    });
    if missing {
        return Response::json(404, &json!({"error":"no_thread","message":"还没有这通客户对话"}));
    }
    if not_held {
        return Response::json(409, &json!({"error":"not_holding","message":"先接管这通对话，再直接回复客户"}));
    }
    open(ctx, customer_id, channel)
}

fn customer_thread_at<'a>(book: &'a Book, customer_id: &str, channel: &str) -> Option<&'a Thread> {
    book.threads.iter().find(|t| t.customer_id == customer_id && t.channel == channel)
}

/// 客户自己的话题列表（按最近消息时间倒序）。
pub fn customer_topics(ctx: &Ctx, customer_id: &str, channel: &str) -> Response {
    if !customer_ok(customer_id) {
        return Response::json(400, &json!({"error":"bad_customer","message":"客户编号无效"}));
    }
    let book = read(&book_path(ctx));
    let Some(thread) = customer_thread_at(&book, customer_id, channel) else {
        return Response::json(200, &json!({"topics": [], "active": "", "mode": "ai", "holderName": "", "channel": channel}));
    };
    let mut rows: Vec<Value> = thread
        .topics
        .iter()
        .map(|topic| {
            let msgs: Vec<&Turn> = thread.messages.iter().filter(|m| m.topic == topic.id).collect();
            let last = msgs.last();
            json!({
                "id": topic.id,
                "title": topic_display(&topic.title),
                "at": topic.at,
                "lastAt": last.map(|m| m.at).unwrap_or(topic.at),
                "count": msgs.len(),
                "preview": last.map(|m| clip(&m.text, 60)).unwrap_or_default(),
                "from": last.map(|m| m.from.clone()).unwrap_or_default(),
            })
        })
        .collect();
    rows.sort_by(|a, b| {
        let at = |row: &Value| row.get("lastAt").and_then(|n| n.as_i64()).unwrap_or(0);
        at(b).cmp(&at(a))
    });
    Response::json(
        200,
        &json!({
            "topics": rows,
            "active": thread.topics.last().map(|t| t.id.clone()).unwrap_or_default(),
            "mode": thread.mode,
            "holderName": thread.holder_name,
            "channel": thread.channel,
        }),
    )
}

/// 打开客户自己的一个话题；不传 topic_id 时取最近的话题。
pub fn customer_topic(ctx: &Ctx, customer_id: &str, channel: &str, topic_id: &str) -> Response {
    if !customer_ok(customer_id) {
        return Response::json(400, &json!({"error":"bad_customer","message":"客户编号无效"}));
    }
    let book = read(&book_path(ctx));
    let Some(thread) = customer_thread_at(&book, customer_id, channel) else {
        return Response::json(404, &json!({"error":"no_topic","message":"没有这个话题"}));
    };
    let topic = if topic_id.is_empty() {
        thread.topics.last()
    } else {
        thread.topics.iter().find(|t| t.id == topic_id)
    };
    let Some(topic) = topic else {
        return Response::json(404, &json!({"error":"no_topic","message":"没有这个话题"}));
    };
    let messages: Vec<Value> = thread.messages.iter().filter(|m| m.topic == topic.id).map(msg_view).collect();
    Response::json(
        200,
        &json!({
            "customerId": thread.customer_id,
            "channel": thread.channel,
            "mode": thread.mode,
            "handoff": thread.mode != "ai",
            "holderName": thread.holder_name,
            "topic": topic_view(topic),
            "topics": thread.topics.iter().map(topic_view).collect::<Vec<_>>(),
            "messages": messages,
        }),
    )
}

/// 新建一个空话题，返回这个话题的视图。
pub fn create_topic(ctx: &Ctx, customer_id: &str, name: &str, company: &str, channel: &str, title: &str) -> Response {
    if !customer_ok(customer_id) {
        return Response::json(400, &json!({"error":"bad_customer","message":"客户编号无效"}));
    }
    let path = book_path(ctx);
    let mut created = String::new();
    update(&path, |book| {
        let thread = ensure(book, customer_id, name, company, channel);
        let id = new_topic_id();
        let title: String = title.trim().chars().take(30).collect();
        thread.topics.push(Topic { id: id.clone(), title, at: now_ms() });
        created = id;
    });
    let opened = customer_topic(ctx, customer_id, channel, &created);
    let mut value = serde_json::from_slice::<Value>(&opened.body).unwrap_or_else(|_| json!({}));
    if let Some(obj) = value.as_object_mut() {
        obj.insert("created".into(), json!(true));
    }
    Response::json(201, &value)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn customer_threads_do_not_share_a_channel_or_a_staff_chat() {
        let path = std::env::temp_dir().join(format!("cs-inbox-{}.json", std::process::id()));
        let _ = fs::remove_file(&path);
        update(&path, |book| {
            let sales = ensure(book, "cust01", "赵工", "华北矿运", "sales");
            let topic = resolve_topic(sales, "");
            push_turn(sales, &topic, "customer", "赵工", "矿卡怎么选", &[]);
            push_turn(sales, &topic, "ai", "客服 AI", "先看排量", &[]);
        });
        update(&path, |book| {
            let sales = ensure(book, "cust01", "赵工", "华北矿运", "sales");
            sales.mode = "human".into();
            sales.holder_id = "cs02".into();
            let topic = sales.topics.last().map(|t| t.id.clone()).unwrap_or_default();
            push_turn(sales, &topic, "staff", "陈默", "我来接", &[]);
        });
        let book = load(&path);
        assert_eq!(book.threads.len(), 1);
        assert!(is_human_at(&path, "cust01", "sales"));
        assert!(!is_human_at(&path, "cust01", "after"));
        assert!(book.threads[0].messages.iter().all(|m| m.from != "employee"));
        let _ = fs::remove_file(&path);
    }

    #[test]
    fn waiting_pauses_the_assistant_without_taking_the_seat() {
        let path = std::env::temp_dir().join(format!("cs-inbox-wait-{}.json", std::process::id()));
        let _ = fs::remove_file(&path);
        update(&path, |book| {
            let sales = ensure(book, "cust01", "赵工", "华北矿运", "sales");
            sales.mode = "waiting".into();
            let topic = resolve_topic(sales, "");
            push_turn(sales, &topic, "customer", "赵工", "转人工", &[]);
        });
        assert!(paused_at(&path, "cust01", "sales"));
        assert!(!is_human_at(&path, "cust01", "sales"));
        assert!(!paused_at(&path, "cust01", "after"));
        let _ = fs::remove_file(&path);
    }

    #[test]
    fn topics_keep_messages_apart_and_migrate_legacy_threads() {
        let path = std::env::temp_dir().join(format!("cs-inbox-topic-{}.json", std::process::id()));
        let _ = fs::remove_file(&path);
        update(&path, |book| {
            let sales = ensure(book, "cust01", "赵工", "华北矿运", "sales");
            let first = resolve_topic(sales, "");
            push_turn(sales, &first, "customer", "赵工", "矿卡 10L 怎么选", &[]);
            push_turn(sales, &first, "ai", "客服 AI", "先看排量", &[]);
            let second = new_topic_id();
            sales.topics.push(Topic { id: second.clone(), title: String::new(), at: now_ms() });
            push_turn(sales, &second, "customer", "赵工", "再订一单", &[]);
            push_turn(sales, &second, "ai", "客服 AI", "好的", &[]);
        });
        let book = load(&path);
        let thread = &book.threads[0];
        assert_eq!(thread.topics.len(), 2);
        assert_eq!(topic_display(&thread.topics[0].title), "矿卡 10L 怎么选");
        assert_eq!(topic_display(&thread.topics[1].title), "再订一单");
        let first_id = thread.topics[0].id.clone();
        assert_eq!(thread.messages.iter().filter(|m| m.topic == first_id).count(), 2);
        let second_id = thread.topics[1].id.clone();
        assert_eq!(thread.messages.iter().filter(|m| m.topic == second_id).count(), 2);

        // 旧格式（没有 topics / topic 字段）整通归到一个话题，消息不丢。
        let legacy = r#"{"threads":[{"customer_id":"cust02","customer_name":"钱工","company":"鲁中农机","channel":"sales","mode":"ai","holder_id":"","holder_name":"","messages":[{"id":"in_1","at":1797256853084,"from":"customer","name":"钱工","text":"再生灯常亮怎么办","files":[]},{"id":"in_2","at":1797256854000,"from":"ai","name":"客服 AI","text":"先看压差","files":[]}]}]}"#;
        fs::write(&path, legacy).unwrap();
        let book = load(&path);
        let thread = &book.threads[0];
        assert_eq!(thread.topics.len(), 1);
        assert_eq!(thread.topics[0].title, "再生灯常亮怎么办");
        assert!(thread.messages.iter().all(|m| m.topic == thread.topics[0].id));
        let legacy_id = thread.topics[0].id.clone();
        assert!(topic_ok(&legacy_id));
        let again = load(&path);
        assert_eq!(again.threads[0].topics[0].id, legacy_id);
        let _ = fs::remove_file(&path);
    }
}

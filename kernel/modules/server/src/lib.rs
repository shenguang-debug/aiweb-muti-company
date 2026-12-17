//! 内核可执行程序（module: server）
//!
//! 两件事：
//! 1. 把 `web/dist` 原样托管出去（网页代码零改动）；
//! 2. 把 `ma-api` 的接口挂到 `/api/v1/*`，状态在 `ma-state`，判断在 `ma-brain`，
//!    最热的关键词扫描在 C（`ma-accel`）。
//!
//! 不引 web 框架：一个 TcpListener + 线程即可，方便审计也方便嵌到别处。

pub mod affairs;
pub mod answer_cache;
pub mod demand;
pub mod customer_gate;
pub mod duty_gate;
pub mod appdb;
pub mod partlock;
pub mod approval_rules;
pub mod bench;
pub mod http;
pub mod memory;
pub mod presets;
pub mod security;
pub mod handoff;
pub mod handoff_files;
pub mod portal_files;
pub mod ide;
pub mod inbox;
pub mod office;
pub mod viewer;
pub mod tokenizer;
pub mod summary;
pub mod monitor;
pub mod dept_notes;
pub mod routes;
pub mod session;
pub mod skills;
pub mod routing;
pub mod web;

use ma_state::Store;
use ma_studio::{LoginInfo, StudioStore};
use std::collections::HashMap;
use std::net::{TcpListener, TcpStream};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::Instant;

pub struct Config {
    pub bind: String,
    pub web_root: PathBuf,
    pub state_path: Option<PathBuf>,
    /// 工作台前端目录（studio/index.html）
    pub studio_root: PathBuf,
    /// 门户页面目录（welcome / login / workspace）
    pub portal_root: PathBuf,
    /// 工作台文档与 SQL 库的落盘目录
    pub var_dir: PathBuf,
}

impl Config {
    pub fn new(bind: impl Into<String>, web_root: impl Into<PathBuf>) -> Config {
        Config {
            bind: bind.into(),
            web_root: web_root.into(),
            state_path: None,
            studio_root: PathBuf::from("../studio"),
            portal_root: PathBuf::from("../portal"),
            var_dir: PathBuf::from("var"),
        }
    }

    pub fn with_state(mut self, path: impl Into<PathBuf>) -> Config {
        self.state_path = Some(path.into());
        self
    }

    pub fn with_studio(mut self, root: impl Into<PathBuf>) -> Config {
        self.studio_root = root.into();
        self
    }

    pub fn with_portal(mut self, root: impl Into<PathBuf>) -> Config {
        self.portal_root = root.into();
        self
    }

    pub fn with_var(mut self, dir: impl Into<PathBuf>) -> Config {
        self.var_dir = dir.into();
        self
    }
}

#[derive(Default)]
pub struct CacheStats {
    pub tool_hits: u64,
    pub tool_misses: u64,
    pub answer_hits: u64,
    pub answer_misses: u64,
    pub context_tokens: u64,
    pub context_limit: u64,
    pub latency_ms: u64,
}

pub struct Ctx {
    pub store: Mutex<Store>,
    pub studio: Mutex<StudioStore>,
    /// 登录令牌 → 会话。勾选记住设备时写入 sessions.json，有效期 30 天。
    pub sessions: Mutex<HashMap<String, LoginInfo>>,
    pub session_meta: Mutex<HashMap<String, session::Meta>>,
    /// HTTP 工具 TTL 缓存（跨请求复用，按 method+url+body 命中）
    pub tool_cache: Mutex<ma_studio::tools::ToolCache>,
    /// 知识问答的短期答案缓存，以及本进程内的真实命中计数
    pub answer_cache: Mutex<answer_cache::AnswerCache>,
    /// 客户需求的检测/分析缓存：同客户同句在 TTL 内复用订单/工单草稿
    pub demand_cache: Mutex<demand::DemandCache>,
    pub cache_stats: Mutex<CacheStats>,
    /// 对话与工具调用留档（管理员在建设台「监控」里看）
    pub monitor: Mutex<monitor::Monitor>,
    /// 长期记忆与最近对话（按 agent / 使用者分区）
    pub memory: Mutex<memory::MemoryStore>,
    /// 业务库：账号 / 订单 / 零件 / 故障 / 聊天（用户在建设台建的 5 个 SQL 项目）
    pub appdb: appdb::AppDb,
    pub rate: security::RateLimiter,
    pub handoffs: Mutex<handoff::HandoffStore>,
    pub web_root: PathBuf,
    /// var 目录：skills/ 与 chats/ 都在这里
    pub var_dir: PathBuf,
    pub studio_root: PathBuf,
    pub portal_root: PathBuf,
    pub started: Instant,
}

impl Ctx {
    pub fn new(mut store: Store, web_root: PathBuf, var_dir: impl Into<PathBuf>) -> Ctx {
        let var = var_dir.into();
        let mut studio = StudioStore::open(&var)
            .unwrap_or_else(|e| panic!("初始化工作台失败（{}）：{e}", var.display()));
        // 部门提示词、部门工具、管理员 agent（幂等）
        presets::apply(&mut studio, &var);
        // 老订单 / 老工单的接单人、服务人从历史事件里的员工姓名回填（只补空字段）。
        {
            let staff_names: Vec<String> = {
                let doc = studio.doc();
                doc.agents
                    .iter()
                    .flat_map(|a| {
                        a.staff
                            .iter()
                            .filter(|s| s.enabled && !s.name.trim().is_empty())
                            .map(|s| s.name.trim().to_string())
                    })
                    .collect()
            };
            ma_state::ops::backfill_handlers(store.state_mut(), &staff_names);
        }
        let appdb = appdb::AppDb::open(&var);
        if let Err(e) = appdb.ensure() {
            eprintln!("  业务库初始化失败：{e}");
        }
        // 首次启动：把 studio 的账号、state 的订单灌进业务库（幂等）
        let mut synced = (0, 0, 0, 0);
        {
            let studio_ref = studio.doc();
            match appdb.sync_accounts(studio_ref) {
                Ok(n) => synced.0 = n,
                Err(e) => eprintln!("  账号同步失败：{e}"),
            }
            // 只有空库才从 state 灌订单，避免每次启动覆盖 SQL 里的状态/备注
            let empty = appdb.bills(None).map(|v| v.is_empty()).unwrap_or(true);
            if empty {
                let state = store.state();
                let stage_names: std::collections::HashMap<String, String> = state
                    .flow
                    .iter()
                    .map(|s| (s.id.clone(), s.name.clone()))
                    .collect();
                match appdb.sync_orders(&state.orders, &stage_names) {
                    Ok(n) => synced.1 = n,
                    Err(e) => eprintln!("  订单同步失败：{e}"),
                }
            }
        }
        match appdb.seed_parts() {
            Ok(n) => synced.2 = n,
            Err(e) => eprintln!("  零件种子失败：{e}"),
        }
        if let Ok(md) = std::fs::read_to_string(fault_doc_path()) {
            match appdb.seed_faults(&md) {
                Ok(n) => synced.3 = n,
                Err(e) => eprintln!("  故障种子失败：{e}"),
            }
        }
        if synced != (0, 0, 0, 0) {
            println!(
                "  业务库就绪：账号 {} · 订单 {} · 零件 {} · 故障 {}",
                synced.0, synced.1, synced.2, synced.3
            );
        }
        let (sessions, session_meta) = session::load(&var);
        Ctx {
            store: Mutex::new(store),
            studio: Mutex::new(studio),
            appdb,
            rate: security::RateLimiter::new(),
            handoffs: Mutex::new(handoff::HandoffStore::open(&var)),
            sessions: Mutex::new(sessions),
            session_meta: Mutex::new(session_meta),
            tool_cache: Mutex::new(ma_studio::tools::ToolCache::new()),
            answer_cache: Mutex::new(answer_cache::AnswerCache::new()),
            demand_cache: Mutex::new(demand::DemandCache::new()),
            cache_stats: Mutex::new(CacheStats::default()),
            monitor: Mutex::new(monitor::Monitor::open(&var)),
            memory: Mutex::new(memory::MemoryStore::open(&var)),

            web_root,
            var_dir: var.clone(),
            studio_root: PathBuf::from("../studio"),
            portal_root: PathBuf::from("../portal"),
            started: Instant::now(),
        }
    }
}

fn fault_doc_path() -> PathBuf {
    const REL: &str = "柴油/ops/故障诊断词库.md";
    if let Ok(root) = std::env::var("CHONGPAI_KB_ROOT") {
        return PathBuf::from(root).join(REL);
    }
    for root in [
        "infrastructure/knowledge/diesel-reference",
        "../infrastructure/knowledge/diesel-reference",
    ] {
        let path = PathBuf::from(root).join(REL);
        if path.exists() {
            return path;
        }
    }
    PathBuf::from("../infrastructure/knowledge/diesel-reference").join(REL)
}

pub fn serve(config: Config) -> Result<(), String> {
    let store = match &config.state_path {
        Some(path) => Store::open(path)?,
        None => Store::seeded(),
    };
    let mut ctx = Ctx::new(store, config.web_root.clone(), config.var_dir.clone());
    ctx.studio_root = config.studio_root.clone();
    ctx.portal_root = config.portal_root.clone();
    {
        let studio = ctx.studio.lock().unwrap_or_else(|e| e.into_inner());
        skills::startup_error(&studio.doc().agents, &ctx.var_dir.join("skills"))?;
    }
    let listener =
        TcpListener::bind(&config.bind).map_err(|e| format!("绑定 {} 失败：{e}", config.bind))?;
    let addr = listener
        .local_addr()
        .map(|a| a.to_string())
        .unwrap_or(config.bind.clone());
    let ctx = Arc::new(ctx);

    // 管理员 agent 的后台工作：每 20 秒把新聊天/完成账单压进记忆
    {
        let bg = ctx.clone();
        std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_secs(5));
            loop {
                let (groups, bills) = summary::run(&bg);
                if groups > 0 || bills > 0 {
                    println!("管理员总结：{groups} 组聊天 · {bills} 张完成账单");
                }
                std::thread::sleep(std::time::Duration::from_secs(20));
            }
        });
    }

    println!("多智能体内核已启动：http://{addr}/");
    println!(
        "  网页目录：{}  ·  管理台：http://{addr}/workspace/admin/（{}）",
        config.web_root.display(),
        config.studio_root.display()
    );
    println!(
        "  状态：{}",
        config
            .state_path
            .as_ref()
            .map(|p| format!("落盘 {}", p.display()))
            .unwrap_or_else(|| "仅内存（重启回到演示种子；需要持久化加 --state）".into())
    );
    println!(
        "  工作台数据：{}  ·  SQL 库：{}",
        config.var_dir.join("studio.json").display(),
        config.var_dir.join("sql").display()
    );
    println!(
        "  加速层：{} · 关键词 {} 个",
        ma_accel::version(),
        ma_brain::pattern_count()
    );

    serve_listener(listener, ctx)
}

pub fn serve_listener(listener: TcpListener, ctx: Arc<Ctx>) -> Result<(), String> {
    for incoming in listener.incoming() {
        match incoming {
            Ok(mut stream) => {
                let ctx = Arc::clone(&ctx);
                std::thread::spawn(move || {
                    if let Err(e) = handle_stream(&mut stream, &ctx) {
                        eprintln!("请求失败：{e}");
                    }
                });
            }
            Err(e) => eprintln!("接受连接失败：{e}"),
        }
    }
    Ok(())
}

pub fn handle_stream(stream: &mut TcpStream, ctx: &Ctx) -> Result<(), String> {
    let req = match http::read_request(stream) {
        Ok(req) => req,
        Err(e) => {
            let res =
                http::Response::text(400, "text/plain; charset=utf-8", format!("请求无效：{e}"));
            let _ = http::write_response(stream, &res);
            return Err(e);
        }
    };
    let res = routes::route(&req, ctx);
    http::write_response(stream, &res)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{Read, Write};
    use std::net::TcpStream;

    fn temp_web() -> PathBuf {
        let dir = std::env::temp_dir().join(format!("ma-web-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(
            dir.join("index.html"),
            "<!doctype html><title>多智能体</title>清排",
        )
        .unwrap();
        dir
    }

    fn one_shot() -> String {
        let dir = temp_web();
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let addr = listener.local_addr().unwrap().to_string();
        let var = std::env::temp_dir().join(format!("ma-server-test-{}", std::process::id()));
        let ctx = Arc::new(Ctx::new(Store::seeded(), dir, var));
        std::thread::spawn(move || {
            if let Ok((mut stream, _)) = listener.accept() {
                let _ = handle_stream(&mut stream, &ctx);
            }
        });
        addr
    }

    fn call(addr: &str, raw: &str) -> String {
        let mut stream = TcpStream::connect(addr).unwrap();
        stream.write_all(raw.as_bytes()).unwrap();
        let mut out = String::new();
        stream.read_to_string(&mut out).unwrap();
        out
    }

    #[test]
    fn serves_static_and_api_over_one_socket_each() {
        // 静态页（/ 在未完成向导时会先跳 /welcome，这里直接验证 Astro 静态产物）
        let addr = one_shot();
        let res = call(&addr, "GET /preview/ HTTP/1.1\r\nHost: x\r\n\r\n");
        assert!(res.starts_with("HTTP/1.1 200"), "{res}");
        assert!(res.contains("text/html"));
        assert!(res.contains("清排"));

        // 健康检查
        let addr = one_shot();
        let res = call(&addr, "GET /api/v1/health HTTP/1.1\r\nHost: x\r\n\r\n");
        assert!(res.starts_with("HTTP/1.1 200"));
        assert!(res.contains("\"ok\":true"));
        assert!(res.contains("ma-accel"));
    }

    #[test]
    fn post_chat_without_session_is_rejected() {
        let body = r#"{"message":"台架结果怎么样"}"#;
        let raw = format!(
            "POST /api/v1/agents/manufacturing/chat HTTP/1.1\r\nHost: x\r\nContent-Type: application/json\r\nContent-Length: {}\r\n\r\n{}",
            body.len(),
            body
        );
        let addr = one_shot();
        let res = call(&addr, &raw);
        assert!(res.starts_with("HTTP/1.1 401"), "{res}");
        assert!(res.contains("请先登录员工账号"), "{res}");
    }

    #[test]
    fn rejects_path_traversal() {
        let addr = one_shot();
        let res = call(
            &addr,
            "GET /../../Windows/win.ini HTTP/1.1\r\nHost: x\r\n\r\n",
        );
        assert!(res.starts_with("HTTP/1.1 404"), "{res}");
    }
}

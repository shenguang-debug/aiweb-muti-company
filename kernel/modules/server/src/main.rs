//! 内核命令行：`serve` / `chat` / `bench` / `selftest`。

use ma_server::{bench, serve, Config};
use serde_json::json;
use std::path::PathBuf;

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let cmd = args.first().cloned().unwrap_or_else(|| "serve".into());
    let rest = if args.is_empty() {
        &args[..]
    } else {
        &args[1..]
    };
    let code = match cmd.as_str() {
        "serve" => cmd_serve(rest),
        "chat" => cmd_chat(rest),
        "bench" => cmd_bench(rest),
        "selftest" => cmd_selftest(),
        "help" | "-h" | "--help" => {
            usage();
            0
        }
        other => {
            eprintln!("未知命令：{other}\n");
            usage();
            2
        }
    };
    std::process::exit(code);
}

fn usage() {
    println!(
        "多智能体内核 · 用法

  ma-server serve [--port 4310] [--bind [::1]:4310] [--web ../apps/web/dist] [--studio ../studio] [--portal ../portal]
                    [--var var] [--state var/state.json]
      托管网页（web/dist 原样发出）+ 工作台（/studio/）+ 挂载 /api/v1/*。
      工作台文档与 SQL 库落在 --var（默认 var/）。默认只听 [::1]:4310，与网页的 127.0.0.1:4310 共用端口号。

  ma-server chat --agent cs \"矿卡 10L 40 套怎么选？\"
      命令行问一句，打印部门回复、交接与耗时。

  ma-server bench [--iters 2000]
      C11 加速层与朴素 Rust 的实测对比。

  ma-server selftest
      内核自检：种子数据、规则、流程、加速层、网页目录。"
    );
}

fn flag(args: &[String], name: &str) -> Option<String> {
    args.iter()
        .position(|a| a == name)
        .and_then(|i| args.get(i + 1).cloned())
}

fn positional(args: &[String]) -> Vec<String> {
    let mut out = Vec::new();
    let mut i = 0;
    while i < args.len() {
        if args[i] == "--agent" || args[i] == "--message" {
            i += 2;
            continue;
        }
        if args[i].starts_with("--") {
            i += 1;
            continue;
        }
        out.push(args[i].clone());
        i += 1;
    }
    out
}

fn find_web_root(explicit: Option<String>) -> PathBuf {
    if let Some(path) = explicit {
        return PathBuf::from(path);
    }
    if let Ok(path) = std::env::var("MA_WEB_ROOT") {
        return PathBuf::from(path);
    }
    for candidate in ["../apps/web/dist", "../../apps/web/dist", "../web/dist", "web/dist", "dist"] {
        let p = PathBuf::from(candidate);
        if p.is_dir() {
            return p;
        }
    }
    PathBuf::from("../web/dist")
}

fn find_portal_root(explicit: Option<String>) -> PathBuf {
    if let Some(path) = explicit {
        return PathBuf::from(path);
    }
    if let Ok(path) = std::env::var("MA_PORTAL_ROOT") {
        return PathBuf::from(path);
    }
    for candidate in ["../portal", "portal", "../../portal"] {
        let p = PathBuf::from(candidate);
        if p.join("login.html").is_file() {
            return p;
        }
    }
    PathBuf::from("../portal")
}

fn find_studio_root(explicit: Option<String>) -> PathBuf {
    if let Some(path) = explicit {
        return PathBuf::from(path);
    }
    if let Ok(path) = std::env::var("MA_STUDIO_ROOT") {
        return PathBuf::from(path);
    }
    for candidate in ["../studio", "studio", "../../studio"] {
        let p = PathBuf::from(candidate);
        if p.join("index.html").is_file() {
            return p;
        }
    }
    PathBuf::from("../studio")
}

fn cmd_serve(args: &[String]) -> i32 {
    let port = flag(args, "--port").unwrap_or_else(|| "4310".into());
    let bind = flag(args, "--bind").unwrap_or_else(|| format!("[::1]:{port}"));
    let web = find_web_root(flag(args, "--web"));
    let studio = find_studio_root(flag(args, "--studio"));
    let portal = find_portal_root(flag(args, "--portal"));
    let var = PathBuf::from(flag(args, "--var").unwrap_or_else(|| "var".into()));
    let state = flag(args, "--state").map(PathBuf::from);

    let mut config = Config::new(bind, web)
        .with_studio(studio)
        .with_portal(portal)
        .with_var(var);
    if let Some(path) = state {
        config = config.with_state(path);
    }
    match serve(config) {
        Ok(()) => 0,
        Err(e) => {
            eprintln!("启动失败：{e}");
            1
        }
    }
}

fn cmd_chat(args: &[String]) -> i32 {
    let agent = flag(args, "--agent").unwrap_or_else(|| "cs".into());
    let message = flag(args, "--message").unwrap_or_else(|| {
        let words = positional(args);
        words.join(" ")
    });
    if message.trim().is_empty() {
        eprintln!("用法：ma-server chat --agent cs \"矿卡 10L 40 套怎么选？\"");
        return 2;
    }
    let mut state = ma_state::seed::fresh();
    let result = ma_api::api_response(
        &mut state,
        &agent,
        ma_api::Action::Chat,
        &json!({ "message": message }),
        None,
    );
    if result.status != 200 {
        eprintln!("{} {}", result.status, result.body);
        return 1;
    }
    let text = result.body["reply"]["text"].as_str().unwrap_or("");
    println!("{}", ma_model::person(&state, &agent).name);
    println!("{}", text);
    if let Some(h) = result.body["reply"]["handoff"].as_object() {
        println!(
            "\n交接：{} → {} · {}",
            h.get("from").and_then(|v| v.as_str()).unwrap_or(""),
            h.get("to").and_then(|v| v.as_str()).unwrap_or(""),
            h.get("topic").and_then(|v| v.as_str()).unwrap_or("")
        );
    }
    if let Some(chips) = result.body["reply"]["chips"].as_array() {
        if !chips.is_empty() {
            println!(
                "标注：{}",
                chips
                    .iter()
                    .filter_map(|c| c.as_str())
                    .collect::<Vec<_>>()
                    .join(" | ")
            );
        }
    }
    println!("\n{} ms · 内核 {}\n", result.ms, ma_accel::version());
    0
}

fn cmd_bench(args: &[String]) -> i32 {
    let iters = flag(args, "--iters")
        .and_then(|v| v.parse::<usize>().ok())
        .unwrap_or(2000)
        .clamp(1, 1_000_000);
    print!("{}", bench::report(iters));
    0
}

fn cmd_selftest() -> i32 {
    let mut checks: Vec<(&str, bool, String)> = Vec::new();

    let seed = ma_state::seed::fresh();
    checks.push((
        "种子数据",
        seed.orders.len() == 8 && seed.approvals.len() == 5 && seed.flow.len() == 6,
        format!(
            "{} 单 · {} 审批 · {} 环节",
            seed.orders.len(),
            seed.approvals.len(),
            seed.flow.len()
        ),
    ));

    let selection = ma_brain::selection("矿卡 10L，高粉尘，40 套");
    checks.push((
        "选型规则",
        selection.map(|s| s.sku) == Some("EGP-BOX"),
        selection
            .map(|s| s.name.to_string())
            .unwrap_or_else(|| "无命中".into()),
    ));

    let cs = ma_brain::agent_reply(&seed, "cs", "这个多少钱，交期多久？");
    checks.push((
        "价格转财务",
        cs.handoff
            .as_ref()
            .map(|h| (h.from.as_str(), h.to.as_str(), h.topic.as_str()))
            == Some(("cs", "finance", "quote.request")),
        cs.text.lines().next().unwrap_or("").to_string(),
    ));

    let mut state = ma_state::seed::fresh();
    let advanced = ma_state::ops::advance(&mut state, "P20261126102000", "自检");
    checks.push((
        "推进挂审批",
        advanced.ok && advanced.approval.is_some(),
        advanced.message.clone(),
    ));

    let mut state = ma_state::seed::fresh();
    ma_state::ops::decide(
        &mut state,
        "AP-1044",
        ma_model::ApprovalStatus::Approved,
        "自检",
        None,
    );
    checks.push((
        "审批放行推进",
        state.order("P20261124001").map(|o| o.stage_id.as_str()) == Some("ship"),
        "P20261124001 → 发运与签收".into(),
    ));

    let patterns = ma_brain::patterns();
    let matcher = ma_accel::Matcher::new(&patterns);
    let text = "矿卡 10L 高粉尘，台架背压 16.2 kPa，缺料比价，售后安装质保";
    checks.push((
        "C 加速层对拍",
        matcher.scan(text) == ma_accel::fallback::scan(&patterns, text),
        format!("{} 个关键词", patterns.len()),
    ));

    let web_root = find_web_root(None);
    checks.push((
        "网页目录",
        web_root.join("index.html").is_file(),
        web_root.display().to_string(),
    ));

    checks.push((
        "建设台页面",
        web_root.join("studio/index.html").is_file(),
        web_root.join("studio/index.html").display().to_string(),
    ));

    let var = std::env::temp_dir().join(format!("ma-selftest-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&var);
    match ma_studio::StudioStore::open(&var) {
        Ok(mut st) => {
            let seeded = st.doc().agents.len() == 5
                && st.doc().workflows.len() >= 2
                && !st.doc().sql_projects.is_empty();
            checks.push((
                "工作台种子",
                seeded,
                format!(
                    "{} Agent · {} 规则 · {} 工作流 · {} SQL 项目",
                    st.doc().agents.len(),
                    st.doc().agents.iter().map(|a| a.rules.len()).sum::<usize>(),
                    st.doc().workflows.len(),
                    st.doc().sql_projects.len()
                ),
            ));
            match ma_studio::run_workflow(&mut st, "wf_agent_selfcheck", None) {
                Ok(run) => checks.push((
                    "工作流写入 SQL",
                    run.status == ma_studio::RunStatus::Ok && run.writes >= 2,
                    format!("{} 步 · 写入 {} 行", run.steps.len(), run.writes),
                )),
                Err(e) => checks.push(("工作流写入 SQL", false, e)),
            }
        }
        Err(e) => checks.push(("工作台种子", false, e)),
    }
    let _ = std::fs::remove_dir_all(&var);

    println!("内核自检");
    let mut failed = 0;
    for (name, ok, detail) in &checks {
        println!("  {} {:<14} {}", if *ok { "✓" } else { "✗" }, name, detail);
        if !ok {
            failed += 1;
        }
    }
    println!(
        "\n{}/{} 通过 · {} · 关键词 {} 个",
        checks.len() - failed,
        checks.len(),
        ma_accel::version(),
        ma_brain::pattern_count()
    );
    if failed > 0 {
        1
    } else {
        0
    }
}

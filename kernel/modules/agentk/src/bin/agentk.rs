//! agentk 命令行：serve / list / workflow run / 单 agent 对话。

use ma_agentk::Kernel;
use std::path::PathBuf;
use std::sync::Arc;

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let cmd = args.first().map(|s| s.as_str()).unwrap_or("help");
    let mut dir = PathBuf::from("agents");
    let mut port = 8791u16;
    let mut workflow = String::new();
    let mut input = String::new();
    let mut agent = String::new();
    let mut message = String::new();
    let mut i = 1;
    while i < args.len() {
        match args[i].as_str() {
            "--dir" => {
                i += 1;
                dir = PathBuf::from(args.get(i).cloned().unwrap_or_default());
            }
            "--port" => {
                i += 1;
                port = args.get(i).and_then(|v| v.parse().ok()).unwrap_or(8791);
            }
            "--workflow" => {
                i += 1;
                workflow = args.get(i).cloned().unwrap_or_default();
            }
            "--input" => {
                i += 1;
                input = args.get(i).cloned().unwrap_or_default();
            }
            "--agent" => {
                i += 1;
                agent = args.get(i).cloned().unwrap_or_default();
            }
            "--message" => {
                i += 1;
                message = args.get(i).cloned().unwrap_or_default();
            }
            _ => {}
        }
        i += 1;
    }

    let workflows = dir.join("workflows");
    let runs = dir.join("runs");
    let kernel = match Kernel::load(&dir, &workflows, &runs) {
        Ok(k) => k,
        Err(e) => {
            eprintln!("加载 agent 失败：{e}");
            std::process::exit(1);
        }
    };

    match cmd {
        "serve" => {
            let mut k = kernel;
            k.base_url = format!("http://127.0.0.1:{port}");
            if let Err(e) = ma_agentk::server::serve(Arc::new(k), &format!("127.0.0.1:{port}")) {
                eprintln!("{e}");
                std::process::exit(1);
            }
        }
        "list" => {
            for card in kernel.cards() {
                println!(
                    "{} · {} · 技能 {} · 工具 {}",
                    card["id"].as_str().unwrap_or(""),
                    card["name"].as_str().unwrap_or(""),
                    card["skills"].as_array().map(|a| a.len()).unwrap_or(0),
                    card["tools"].as_array().map(|a| a.len()).unwrap_or(0)
                );
            }
        }
        "workflow" => {
            if workflow.is_empty() {
                eprintln!("用法：agentk workflow --workflow <id> --input \"...\"");
                std::process::exit(2);
            }
            match kernel.run_workflow(&workflow, &input) {
                Ok(run) => {
                    println!("{}", serde_json::to_string_pretty(&run).unwrap_or_default());
                }
                Err(e) => {
                    eprintln!("{e}");
                    std::process::exit(1);
                }
            }
        }
        "chat" => {
            if agent.is_empty() || message.is_empty() {
                eprintln!("用法：agentk chat --agent <id> --message \"...\"");
                std::process::exit(2);
            }
            match kernel.dispatch(&agent, &message, None) {
                Ok(t) => {
                    println!("{}", serde_json::to_string_pretty(&t).unwrap_or_default());
                }
                Err(e) => {
                    eprintln!("{e}");
                    std::process::exit(1);
                }
            }
        }
        _ => {
            println!(
                "agentk —— agent 内核（A2A + 沙盒 + 工作流交接）\n\
                 \n\
                 agentk serve   --dir agents --port 8791\n\
                 agentk list    --dir agents\n\
                 agentk chat    --dir agents --agent cs --message \"...\"\n\
                 agentk workflow --dir agents --workflow order-intake --input \"...\"\n"
            );
        }
    }
}

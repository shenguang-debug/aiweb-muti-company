use hermes_agent::{allows_draft, reply, run_turn, TurnIn};
use std::env;
use std::io::{self, Read, Write};

fn main() {
    let mut args = env::args().skip(1);
    match args.next().as_deref() {
        Some("gate") => {
            let action = args.next().unwrap_or_default();
            if allows_draft(&action) {
                println!("draft");
            } else {
                println!("human");
                std::process::exit(2);
            }
        }
        Some("reply") => {
            let mut text = String::new();
            io::stdin().read_to_string(&mut text).ok();
            println!("{}", reply(text.trim()));
        }
        Some("run") => {
            let mut raw = String::new();
            io::stdin().read_to_string(&mut raw).ok();
            let input: TurnIn = match serde_json::from_str(&raw) {
                Ok(input) => input,
                Err(error) => {
                    let _ = writeln!(io::stderr(), "输入不是 JSON：{error}");
                    std::process::exit(1);
                }
            };
            match serde_json::to_string(&run_turn(input)) {
                Ok(out) => println!("{out}"),
                Err(error) => {
                    let _ = writeln!(io::stderr(), "无法输出：{error}");
                    std::process::exit(1);
                }
            }
        }
        _ => {
            eprintln!("用法: hermes-agent gate <动作> | hermes-agent reply | hermes-agent run");
            std::process::exit(1);
        }
    }
}

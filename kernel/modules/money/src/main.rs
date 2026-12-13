//! 财务简介预览 · qp-money 0.3.0.1
//! 只读本机账单库，打印文字摘要。发行包不含源代码。

use rusqlite::{params, Connection};
use serde::Deserialize;
use std::env;
use std::path::{Path, PathBuf};

const BANNER: &str = "参考摘录，不是本案例已确认的产品参数、成本、报价或验收标准。数值未确认。";

#[derive(Deserialize)]
struct AppDbMap {
    accounts: String,
    orders: String,
}

fn main() {
    let code = match run() {
        Ok(()) => 0,
        Err(message) => {
            eprintln!("{message}");
            1
        }
    };
    std::process::exit(code);
}

fn run() -> Result<(), String> {
    let args: Vec<String> = env::args().skip(1).collect();
    if args.iter().any(|a| a == "-h" || a == "--help" || a == "help") {
        usage();
        return Ok(());
    }
    let mut var_dir = PathBuf::from("var");
    let mut i = 0;
    while i < args.len() {
        match args[i].as_str() {
            "--var" => {
                var_dir = PathBuf::from(args.get(i + 1).ok_or("缺少 --var 路径")?);
                i += 2;
            }
            "brief" => i += 1,
            other => return Err(format!("未知参数：{other}")),
        }
    }
    let text = brief(&var_dir)?;
    print!("{text}");
    Ok(())
}

fn usage() {
    println!(
        "qp-money 0.3.0.1（money 预览）

  qp-money brief [--var <内核 var 目录>]
      从账单库生成财务简介，输出到标准输出。

{BANNER}
账单表里的 amount 是套数；deposit / purchase_amount 若出现也只标成库内字段，不作报价。"
    );
}

fn brief(var_dir: &Path) -> Result<String, String> {
    let map: AppDbMap = serde_json::from_str(
        &std::fs::read_to_string(var_dir.join("appdb.json")).map_err(|e| format!("读 appdb.json：{e}"))?,
    )
    .map_err(|e| format!("解析 appdb.json：{e}"))?;
    let orders_path = var_dir.join("sql").join(format!("{}.db", map.orders));
    let accounts_path = var_dir.join("sql").join(format!("{}.db", map.accounts));
    if !orders_path.is_file() {
        return Err(format!("找不到订单库：{}", orders_path.display()));
    }
    let bills = load_bills(&orders_path)?;
    let mut out = String::new();
    out.push_str("# 财务简介（预览 0.3.0.1 · money）\n\n");
    out.push_str(BANNER);
    out.push_str("\n\n");
    let mut counts: Vec<(String, usize)> = Vec::new();
    for bill in &bills {
        let label = status_name(&bill.status);
        if let Some(row) = counts.iter_mut().find(|(s, _)| s == label) {
            row.1 += 1;
        } else {
            counts.push((label.to_string(), 1));
        }
    }
    out.push_str(&format!("共 {} 笔账单。\n\n", bills.len()));
    if !counts.is_empty() {
        out.push_str("## 按状态\n\n");
        for (name, n) in &counts {
            out.push_str(&format!("- {name}：{n}\n"));
        }
        out.push('\n');
    }
    out.push_str("## 清单\n\n");
    out.push_str("| 账单 | 客户 | 产品 | 套数 | 状态 | 阶段 |\n");
    out.push_str("| --- | --- | --- | ---: | --- | --- |\n");
    let clients = ClientMap::open(&accounts_path)?;
    for bill in bills.iter().take(40) {
        let company = clients.company(&bill.id_to_client()).unwrap_or_else(|| "—".into());
        out.push_str(&format!(
            "| {} | {} | {} | {} | {} | {} |\n",
            bill.id,
            esc_cell(&company),
            esc_cell(&bill.product),
            bill.qty,
            status_name(&bill.status),
            if bill.stage.is_empty() { "—" } else { bill.stage.as_str() },
        ));
    }
    if bills.len() > 40 {
        out.push_str(&format!("\n（只列出最近 40 笔，其余 {} 笔未展开。）\n", bills.len() - 40));
    }
    out.push_str("\n库内金额字段本次不写入简介。需要核价、账期或回款口径请在主工作台由人确认。\n");
    Ok(out)
}

fn esc_cell(s: &str) -> String {
    s.replace('|', "\\|").replace('\n', " ")
}

fn status_name(code: &str) -> &str {
    match code {
        "unpaid" => "待支付",
        "making" => "制造中",
        "ready" => "待交付",
        "aftersales" => "售后中",
        "done" => "完成交付",
        "" => "处理中",
        other => other,
    }
}

#[derive(Default)]
struct BillRow {
    id: String,
    client_id: String,
    product: String,
    qty: i64,
    status: String,
    stage: String,
}

impl BillRow {
    fn id_to_client(&self) -> &str {
        &self.client_id
    }
}

fn load_bills(path: &Path) -> Result<Vec<BillRow>, String> {
    let conn = Connection::open(path).map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare(
            "SELECT bill_id, COALESCE(client_id,''), COALESCE(product,''), COALESCE(amount,'0'),
                    COALESCE(status,''), COALESCE(stage,'')
             FROM bill ORDER BY creation_time DESC",
        )
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |r| {
            Ok(BillRow {
                id: r.get(0)?,
                client_id: r.get(1)?,
                product: r.get(2)?,
                qty: parse_i64(&r.get::<_, String>(3)?),
                status: r.get(4)?,
                stage: r.get(5)?,
            })
        })
        .map_err(|e| e.to_string())?;
    let mut out = Vec::new();
    for row in rows {
        out.push(row.map_err(|e| e.to_string())?);
    }
    Ok(out)
}

fn parse_i64(raw: &str) -> i64 {
    raw.trim().parse().unwrap_or(0)
}

struct ClientMap {
    conn: Connection,
}

impl ClientMap {
    fn open(path: &Path) -> Result<Self, String> {
        if !path.is_file() {
            return Ok(Self {
                conn: Connection::open_in_memory().map_err(|e| e.to_string())?,
            });
        }
        Ok(Self {
            conn: Connection::open(path).map_err(|e| e.to_string())?,
        })
    }

    fn company(&self, client_id: &str) -> Option<String> {
        if client_id.is_empty() {
            return None;
        }
        self.conn
            .query_row(
                "SELECT COALESCE(company,'') FROM client WHERE client_id = ?1 LIMIT 1",
                params![client_id],
                |r| r.get(0),
            )
            .ok()
            .filter(|s: &String| !s.is_empty())
    }
}
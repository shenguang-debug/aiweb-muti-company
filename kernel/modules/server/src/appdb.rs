//! 业务库：把建设台里设计的 5 个 SQL 项目落到真实运行的数据上。
//!
//! - 账号存储：`admin` / `staff` / `client` —— 登录以这里为准（studio 文档只做同步源）
//! - 订单 bill + 售后 Work_Order —— 订单状态、进度、交期以 bill 为准
//! - 零件价格 component —— agent「查零件价」工具 + 建设台增删改
//! - 故障 fault —— agent「查故障处理」工具 + 建设台增删改
//! - 聊天记录 chat —— 每段对话存一个 JSON 文件，表里存路径；监控与客户中心都读这张表
//!
//! 设计取舍：SQLite 连接每次操作用完即关（本地单进程，开销可忽略），
//! 避免把 `Connection` 塞进 `Mutex` 后跨线程卡住。

use ma_model::Order;
use ma_studio::Studio;
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};

use crate::monitor::ChatEntry;
use crate::partlock;

/// 5 个 SQL 项目在 `var/sql/{id}.db` 的文件名（首次启动时按名称从 studio.json 里认）。
#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase", default)]
pub struct Ids {
    pub accounts: String,
    pub orders: String,
    pub parts: String,
    pub faults: String,
    pub chats: String,
}

impl Default for Ids {
    fn default() -> Self {
        Ids {
            accounts: "sp_n53jry14".into(),
            orders: "sp_uisv9h5c".into(),
            parts: "sp_fp180ic5".into(),
            faults: "sp_zy45ttgh".into(),
            chats: "sp_p3njgfw1".into(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct DbUser {
    /// owner | employee | customer
    pub kind: String,
    pub account: String,
    pub name: String,
    /// 账号库主键：员工 s00001CS / 客户 c00001 / 管理员 a00001
    pub db_id: String,
    /// 员工：部门名（agent 名）；客户：公司名
    pub company: String,
    pub tel: String,
    pub title: String,
}

#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct BillRow {
    pub bill_id: String,
    /// 兼容字段：等于 bill_id（老接口仍读 bill_no）
    pub bill_no: String,
    pub product: String,
    pub product_number: String,
    pub amount: i64,
    pub status: String,
    pub creation_time: i64,
    pub estimated_delivery_time: i64,
    pub actual_delivery_time: Option<i64>,
    pub delivery_address: String,
    pub client_id: String,
    pub deposit: i64,
    pub purchase_amount: i64,
    pub stage: String,
    pub progress: i64,
    pub extra: String,
    /// 接单人 / 最近服务人（员工姓名）
    pub accepted_by: String,
    pub served_by: String,
    // join client
    pub company: String,
    pub contact: String,
    pub tel: String,
    pub client_account: String,
}

#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct Part {
    /// 零件编号（就是料号本身，字符串主键）
    pub serial_number: String,
    /// 兼容字段：等于 serial_number
    pub part_no: String,
    pub name: String,
    pub amount: i64,
    pub cost: f64,
    pub source: String,
    pub time: String,
    pub product: String,
    pub module: String,
    pub spec: String,
    pub symptoms: String,
}

#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct Fault {
    pub id: i64,
    pub name: String,
    pub content: String,
    pub processing_method: String,
}

pub struct AppDb {
    dir: PathBuf,
    pub ids: Ids,
}

impl AppDb {
    pub fn open(var_dir: impl Into<PathBuf>) -> AppDb {
        let dir = var_dir.into();
        let ids = load_ids(&dir);
        AppDb { dir, ids }
    }

    pub fn sql_dir(&self) -> PathBuf {
        self.dir.join("sql")
    }

    pub fn chats_dir(&self) -> PathBuf {
        self.dir.join("chats")
    }

    fn path(&self, id: &str) -> PathBuf {
        self.sql_dir().join(format!("{id}.db"))
    }

    fn conn(&self, id: &str) -> Result<Connection, String> {
        let p = self.path(id);
        let c = Connection::open(&p).map_err(|e| format!("打开 {} 失败：{e}", p.display()))?;
        let _ = c.busy_timeout(std::time::Duration::from_millis(3000));
        Ok(c)
    }

    pub fn accounts(&self) -> Result<Connection, String> {
        self.conn(&self.ids.accounts)
    }

    pub fn orders(&self) -> Result<Connection, String> {
        self.conn(&self.ids.orders)
    }

    pub fn parts_db(&self) -> Result<Connection, String> {
        self.conn(&self.ids.parts)
    }

    pub fn faults_db(&self) -> Result<Connection, String> {
        self.conn(&self.ids.faults)
    }

    pub fn chats_db(&self) -> Result<Connection, String> {
        self.conn(&self.ids.chats)
    }

    /// 建表 + 补列（用户设计之后，运行需要的少量列）。
    pub fn ensure(&self) -> Result<(), String> {
        std::fs::create_dir_all(self.sql_dir()).map_err(|e| format!("建 sql 目录失败：{e}"))?;
        let schema = schema_sql(&self.ids);
        for (name, conn) in [
            ("accounts", self.accounts()?),
            ("orders", self.orders()?),
            ("parts", self.parts_db()?),
            ("faults", self.faults_db()?),
            ("chats", self.chats_db()?),
        ] {
            let Some(script) = schema.get(name) else { continue };
            for stmt in script.split(';') {
                let sql = stmt.trim();
                if sql.is_empty() || sql.starts_with("--") {
                    continue;
                }
                if let Err(e) = conn.execute_batch(sql) {
                    let msg = e.to_string();
                    if sql.to_uppercase().starts_with("ALTER") && msg.contains("duplicate column") {
                        continue;
                    }
                    return Err(format!("初始化 {name} 库失败（{sql}）：{e}"));
                }
            }
        }
        std::fs::create_dir_all(self.chats_dir()).map_err(|e| format!("建 chats 目录失败：{e}"))?;
        Ok(())
    }

    /* ---------------------------------------------------------------- 同步 */

    /// 把 studio 里的员工 / 客户 / 管理员写进账号库（按 account 覆盖，不删旧行）。
    /// 员工号：s + 5 位工号 + 部门缩写；管理员：a + 同一工号，账号 admin + 工号。
    pub fn sync_accounts(&self, studio: &Studio) -> Result<usize, String> {
        let conn = self.accounts()?;
        let now = now_iso();
        let mut n = 0;
        let mut next_no: i64 = conn
            .query_row(
                "SELECT COALESCE(MAX(CAST(substr(staff_id,2,5) AS INTEGER)),0) FROM staff",
                [],
                |r| r.get(0),
            )
            .unwrap_or(0);

        for agent in &studio.agents {
            for st in &agent.staff {
                if st.account.trim().is_empty() {
                    continue;
                }
                let existing: Option<String> = conn
                    .query_row(
                        "SELECT staff_id FROM staff WHERE account = ?1 LIMIT 1",
                        params![st.account],
                        |r| r.get(0),
                    )
                    .ok();
                let sid = match existing {
                    Some(id) => id,
                    None => {
                        next_no += 1;
                        format!("s{:05}{}", next_no, dept_abbr(&agent.name))
                    }
                };
                let pw = format!("{}${}", st.password_salt, st.password_hash);
                conn.execute(
                    "INSERT INTO staff (staff_id, account, password, department, tel, name, mail, time, \"Position\", enabled)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
                     ON CONFLICT(account) DO UPDATE SET
                       password=excluded.password, department=excluded.department, tel=excluded.tel,
                       name=excluded.name, \"Position\"=excluded.\"Position\", enabled=excluded.enabled",
                    params![sid, st.account, pw, agent.name, st.phone, st.name, "", now, st.title, st.enabled as i64],
                )
                .map_err(|e| format!("同步员工 {} 失败：{e}", st.account))?;
                n += 1;
            }
        }

        for c in &studio.customers {
            if c.account.trim().is_empty() {
                continue;
            }
            let existing: Option<String> = conn
                .query_row(
                    "SELECT client_id FROM client WHERE account = ?1 LIMIT 1",
                    params![c.account],
                    |r| r.get(0),
                )
                .ok();
            let cid = match existing {
                Some(id) => id,
                None => {
                    let next_c: i64 = conn
                        .query_row(
                            "SELECT COALESCE(MAX(CAST(substr(client_id,2) AS INTEGER)),0) FROM client",
                            [],
                            |r| r.get(0),
                        )
                        .unwrap_or(0);
                    format!("c{:05}", next_c + 1)
                }
            };
            let pw = format!("{}${}", c.password_salt, c.password_hash);
            conn.execute(
                "INSERT INTO client (client_id, account, company, mail, tel, password, address, time, contact, enabled)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
                 ON CONFLICT(account) DO UPDATE SET
                   company=excluded.company, tel=excluded.tel, password=excluded.password,
                   contact=excluded.contact, enabled=excluded.enabled",
                params![cid, c.account, c.company, "", c.phone, pw, "", now, c.contact, c.enabled as i64],
            )
            .map_err(|e| format!("同步客户 {} 失败：{e}", c.account))?;
            n += 1;
        }

        // 管理平台删掉/停用的账号，库里同步停用（不物理删，便于留档）
        let admin_account = studio.settings.admin_account.clone();
        let staff_set: Vec<String> = studio
            .agents
            .iter()
            .flat_map(|a| a.staff.iter())
            .filter(|s| s.enabled)
            .map(|s| s.account.clone())
            .collect();
        if let Ok(mut stmt) = conn.prepare("SELECT account FROM staff WHERE COALESCE(enabled,1)=1") {
            let existing: Vec<String> = stmt
                .query_map([], |r| r.get::<_, String>(0))
                .map(|rows| rows.filter_map(|x| x.ok()).collect())
                .unwrap_or_default();
            for acct in existing {
                if !staff_set.contains(&acct) && acct != admin_account {
                    let _ = conn.execute("UPDATE staff SET enabled=0 WHERE account = ?1", params![acct]);
                }
            }
        }
        let client_set: Vec<String> = studio
            .customers
            .iter()
            .filter(|c| c.enabled)
            .map(|c| c.account.clone())
            .collect();
        if let Ok(mut stmt) = conn.prepare("SELECT account FROM client WHERE COALESCE(enabled,1)=1") {
            let existing: Vec<String> = stmt
                .query_map([], |r| r.get::<_, String>(0))
                .map(|rows| rows.filter_map(|x| x.ok()).collect())
                .unwrap_or_default();
            for acct in existing {
                if !client_set.contains(&acct) {
                    let _ = conn.execute("UPDATE client SET enabled=0 WHERE account = ?1", params![acct]);
                }
            }
        }

        // 管理员：a + 工号，账号 admin + 工号，职位与员工表一致
        let admin_no = admin_account
            .strip_prefix("admin")
            .and_then(|x| x.parse::<i64>().ok())
            .filter(|v| *v > 0)
            .unwrap_or_else(|| {
                next_no += 1;
                next_no
            });
        let admin_sid = format!("s{admin_no:05}ADM");
        let admin_id = format!("a{admin_no:05}");
        let st = &studio.settings;
        let pw = format!("{}${}", st.password_salt, st.password_hash);
        conn.execute(
            "INSERT INTO staff (staff_id, account, password, department, tel, name, mail, time, \"Position\", enabled)
             VALUES (?1, ?2, ?3, '管理', '', '管理员', '', ?4, '管理员', 1)
             ON CONFLICT(account) DO UPDATE SET password=excluded.password",
            params![admin_sid, admin_account, pw, now],
        )
        .map_err(|e| format!("同步管理员员工行失败：{e}"))?;
        // 管理员职位取员工表里的职位；没有就写「管理员」
        let admin_position: String = conn
            .query_row(
                "SELECT COALESCE(NULLIF(\"Position\",''),'管理员') FROM staff WHERE staff_id = ?1 LIMIT 1",
                params![admin_sid],
                |r| r.get(0),
            )
            .unwrap_or_else(|_| "管理员".into());
        conn.execute(
            "INSERT INTO admin (admin_id, staff_id, department, password, \"Position\", time, account)
             VALUES (?1, ?2, '管理', ?3, ?4, ?5, ?6)
             ON CONFLICT(account) DO UPDATE SET staff_id=excluded.staff_id, password=excluded.password,
               \"Position\"=excluded.\"Position\"",
            params![admin_id, admin_sid, pw, admin_position, now, admin_account],
        )
        .map_err(|e| format!("同步管理员失败：{e}"))?;
        Ok(n + 1)
    }

    pub fn bill_no_for_order(o: &Order) -> String {
        let created = if o.created_at > 0 { o.created_at } else { ma_model::now_ms() };
        bill_id_from_ms(created)
    }

    /// 把订单写进 bill（按 bill_id 覆盖）。`stage_names` 是 stageId → 中文名。
    pub fn sync_orders(
        &self,
        orders: &[Order],
        stage_names: &HashMap<String, String>,
    ) -> Result<usize, String> {
        let conn = self.orders()?;
        let mut n = 0;
        for o in orders {
            let client_pk = self.client_pk(&o.customer_id, &o.customer)?;
            let stage = stage_names
                .get(&o.stage_id)
                .cloned()
                .unwrap_or_else(|| o.stage_id.clone());
            let created = if o.created_at > 0 { o.created_at } else { ma_model::now_ms() };
            let bill_id = bill_id_from_ms(created);
            conn.execute(
                "INSERT INTO bill (bill_id, product, amount, product_number, status, creation_time,
                    estimated_delivery_time, actual_delivery_time, delivery_address, client_id,
                    deposit, purchase_amount, stage, remark, accepted_by, served_by)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, NULL, ?8, ?9, '0', ?10, ?11, '', ?12, ?13)
                 ON CONFLICT(bill_id) DO UPDATE SET
                   product=excluded.product, amount=excluded.amount, product_number=excluded.product_number,
                   status=excluded.status, estimated_delivery_time=excluded.estimated_delivery_time,
                   client_id=excluded.client_id, purchase_amount=excluded.purchase_amount,
                   stage=excluded.stage, accepted_by=excluded.accepted_by, served_by=excluded.served_by",
                params![
                    bill_id,
                    o.product_name,
                    o.qty.to_string(),
                    o.product,
                    o.status.as_str(),
                    o.created_at.to_string(),
                    o.due_at.to_string(),
                    o.scenario,
                    client_pk,
                    o.amount.to_string(),
                    stage,
                    o.accepted_by,
                    o.served_by
                ],
            )
            .map_err(|e| format!("同步订单 {} 失败：{e}", o.id))?;
            n += 1;
        }
        Ok(n)
    }

    /// 公司名对得上才挂账单。对不上就不要借另一个账号的客户主键。
    pub fn account_for_company(&self, company: &str) -> Option<String> {
        let company = company.trim();
        if company.is_empty() {
            return None;
        }
        let conn = self.accounts().ok()?;
        conn.query_row(
            "SELECT account FROM client WHERE company = ?1 AND account <> '' LIMIT 1",
            params![company],
            |r| r.get(0),
        )
        .ok()
    }

    fn client_pk(&self, account_or_id: &str, company: &str) -> Result<String, String> {
        let conn = self.accounts().map_err(|e| e.to_string())?;
        let company = company.trim();
        if !company.is_empty() {
            return conn
                .query_row(
                    "SELECT client_id FROM client WHERE company = ?1 LIMIT 1",
                    params![company],
                    |r| r.get::<_, String>(0),
                )
                .optional()
                .map_err(|e| e.to_string())
                .map(|v| v.unwrap_or_default());
        }
        let key = account_or_id.trim();
        if key.is_empty() {
            return Ok(String::new());
        }
        conn.query_row(
            "SELECT client_id FROM client WHERE account = ?1 OR client_id = ?1 LIMIT 1",
            params![key],
            |r| r.get::<_, String>(0),
        )
        .optional()
        .map_err(|e| e.to_string())
        .map(|v| v.unwrap_or_default())
    }

    /// 客户资料（客户中心“我的资料”）。
    pub fn customer_profile(&self, client_id: &str, company: &str) -> Option<serde_json::Value> {
        let pk = self.client_pk(client_id, company).ok()?;
        if pk.is_empty() {
            return None;
        }
        let conn = self.accounts().ok()?;
        conn.query_row(
            "SELECT client_id, account, company, contact, tel, mail, address, COALESCE(enabled,1)
             FROM client WHERE client_id = ?1 LIMIT 1",
            params![pk],
            |r| {
                Ok(json!({
                    "clientId": r.get::<_, String>(0)?,
                    "account": r.get::<_, Option<String>>(1)?.unwrap_or_default(),
                    "company": r.get::<_, Option<String>>(2)?.unwrap_or_default(),
                    "contact": r.get::<_, Option<String>>(3)?.unwrap_or_default(),
                    "phone": r.get::<_, Option<String>>(4)?.unwrap_or_default(),
                    "email": r.get::<_, Option<String>>(5)?.unwrap_or_default(),
                    "address": r.get::<_, Option<String>>(6)?.unwrap_or_default(),
                    "enabled": r.get::<_, i64>(7)? != 0,
                }))
            },
        )
        .optional()
        .ok()
        .flatten()
    }

    /// 客户可修改的基础信息：联系人、电话、邮箱、地址；公司与账号不可自助改。
    pub fn update_customer_profile(
        &self,
        client_id: &str,
        company: &str,
        contact: &str,
        tel: &str,
        mail: &str,
        address: &str,
    ) -> Result<(), String> {
        if contact.trim().is_empty() || tel.trim().is_empty() {
            return Err("联系人和电话不能为空".into());
        }
        let pk = self.client_pk(client_id, company).map_err(|e| e.to_string())?;
        if pk.is_empty() {
            return Err("客户不存在".into());
        }
        let conn = self.accounts().map_err(|e| e.to_string())?;
        let n = conn
            .execute(
                "UPDATE client SET contact=?1, tel=?2, mail=?3, address=?4 WHERE client_id=?5",
                params![contact.trim(), tel.trim(), mail.trim(), address.trim(), pk],
            )
            .map_err(|e| format!("保存客户资料失败：{e}"))?;
        if n == 0 {
            return Err("客户不存在".into());
        }
        Ok(())
    }

    /// 注销客户：校验密码后停用账号并让密码失效；历史账单保留。
    pub fn cancel_customer(&self, client_id: &str, company: &str, password: &str) -> Result<(), String> {
        let pk = self.client_pk(client_id, company).map_err(|e| e.to_string())?;
        if pk.is_empty() {
            return Err("客户不存在".into());
        }
        let conn = self.accounts().map_err(|e| e.to_string())?;
        let pw: Option<String> = conn
            .query_row(
                "SELECT password FROM client WHERE client_id = ?1 LIMIT 1",
                params![pk],
                |r| r.get::<_, Option<String>>(0),
            )
            .optional()
            .map_err(|e| e.to_string())?
            .flatten();
        let Some(pw) = pw else {
            return Err("客户不存在".into());
        };
        if !verify(&pw, password) {
            return Err("密码不正确，无法注销".into());
        }
        conn.execute(
            "UPDATE client SET enabled=0, password='!' WHERE client_id=?1",
            params![pk],
        )
        .map_err(|e| format!("注销失败：{e}"))?;
        Ok(())
    }

    /// 账号是否存在于账号库，以及是否启用；用于阻止“库里已停用、studio 又兜底登录”。
    pub fn account_state(&self, account: &str) -> Option<bool> {
        let acct = account.trim();
        if acct.is_empty() {
            return None;
        }
        let conn = self.accounts().ok()?;
        if conn
            .query_row("SELECT 1 FROM admin WHERE account = ?1 LIMIT 1", params![acct], |r| r.get::<_, i64>(0))
            .optional()
            .ok()
            .flatten()
            .is_some()
        {
            return Some(true);
        }
        if let Ok(Some(v)) = conn
            .query_row(
                "SELECT COALESCE(enabled,1) FROM staff WHERE account = ?1 OR tel = ?1 LIMIT 1",
                params![acct],
                |r| r.get::<_, i64>(0),
            )
            .optional()
        {
            return Some(v != 0);
        }
        if let Ok(Some(v)) = conn
            .query_row(
                "SELECT COALESCE(enabled,1) FROM client WHERE account = ?1 OR tel = ?1 LIMIT 1",
                params![acct],
                |r| r.get::<_, i64>(0),
            )
            .optional()
        {
            return Some(v != 0);
        }
        None
    }

    pub fn authenticate(&self, account: &str, password: &str) -> Option<DbUser> {
        let acct = account.trim();
        if acct.is_empty() || password.is_empty() {
            return None;
        }
        let conn = self.accounts().ok()?;
        // 1) 管理员（a + 工号）
        if let Ok(Some((admin_id, dept, title, pw))) = conn
            .query_row(
                "SELECT admin_id, department, \"Position\", password
                 FROM admin WHERE account = ?1 LIMIT 1",
                params![acct],
                |r| {
                    Ok((
                        r.get::<_, String>(0)?,
                        r.get::<_, Option<String>>(1)?.unwrap_or_default(),
                        r.get::<_, Option<String>>(2)?.unwrap_or_default(),
                        r.get::<_, Option<String>>(3)?.unwrap_or_default(),
                    ))
                },
            )
            .optional()
        {
            if verify(&pw, password) {
                return Some(DbUser {
                    kind: "owner".into(),
                    db_id: admin_id,
                    account: acct.into(),
                    name: "管理员".into(),
                    company: dept,
                    tel: String::new(),
                    title,
                });
            }
        }
        // 2) 员工（账号或手机号）
        if let Ok(Some(u)) = conn
            .query_row(
                "SELECT staff_id, account, name, department, tel, COALESCE(\"Position\",''), password
                 FROM staff WHERE (account = ?1 OR tel = ?1) AND COALESCE(enabled,1)=1 LIMIT 1",
                params![acct],
                |r| {
                    Ok((
                        r.get::<_, String>(0)?,
                        r.get::<_, String>(1)?,
                        r.get::<_, Option<String>>(2)?.unwrap_or_default(),
                        r.get::<_, Option<String>>(3)?.unwrap_or_default(),
                        r.get::<_, Option<String>>(4)?.unwrap_or_default(),
                        r.get::<_, String>(5)?,
                        r.get::<_, Option<String>>(6)?.unwrap_or_default(),
                    ))
                },
            )
            .optional()
        {
            let (staff_id, acct_db, name, dept, tel, title, pw) = u;
            if verify(&pw, password) {
                return Some(DbUser {
                    kind: "employee".into(),
                    db_id: staff_id,
                    account: acct_db,
                    name: if name.is_empty() { acct.into() } else { name },
                    company: dept,
                    tel,
                    title,
                });
            }
        }
        // 3) 客户（账号或电话）
        if let Ok(Some(u)) = conn
            .query_row(
                "SELECT client_id, account, company, contact, tel, address, password
                 FROM client WHERE (account = ?1 OR tel = ?1) AND COALESCE(enabled,1)=1 LIMIT 1",
                params![acct],
                |r| {
                    Ok((
                        r.get::<_, String>(0)?,
                        r.get::<_, Option<String>>(1)?.unwrap_or_default(),
                        r.get::<_, Option<String>>(2)?.unwrap_or_default(),
                        r.get::<_, Option<String>>(3)?.unwrap_or_default(),
                        r.get::<_, Option<String>>(4)?.unwrap_or_default(),
                        r.get::<_, Option<String>>(5)?.unwrap_or_default(),
                        r.get::<_, Option<String>>(6)?.unwrap_or_default(),
                    ))
                },
            )
            .optional()
        {
            let (client_id, acct_db, company, contact, tel, address, pw) = u;
            if verify(&pw, password) {
                return Some(DbUser {
                    kind: "customer".into(),
                    db_id: client_id,
                    account: acct_db,
                    name: if contact.is_empty() { company.clone() } else { contact },
                    company,
                    tel,
                    title: address,
                });
            }
        }
        None
    }

    pub fn set_staff_password(&self, account: &str, salt: &str, hash: &str) -> Result<(), String> {
        let conn = self.accounts()?;
        conn.execute(
            "UPDATE staff SET password = ?2 WHERE account = ?1",
            params![account, format!("{salt}${hash}")],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn set_client_password(&self, account: &str, salt: &str, hash: &str) -> Result<(), String> {
        let conn = self.accounts()?;
        conn.execute(
            "UPDATE client SET password = ?2 WHERE account = ?1",
            params![account, format!("{salt}${hash}")],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn set_owner_password(&self, account: &str, salt: &str, hash: &str) -> Result<(), String> {
        let conn = self.accounts()?;
        conn.execute(
            "UPDATE admin SET password = ?2 WHERE account = ?1",
            params![account, format!("{salt}${hash}")],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    /* ---------------------------------------------------------------- 订单 */

    pub fn bills(&self, client_id: Option<&str>) -> Result<Vec<BillRow>, String> {
        let conn = self.orders()?;
        let sql = "SELECT bill_id, COALESCE(product,''), COALESCE(product_number,''), COALESCE(amount,'0'),
                COALESCE(status,''), COALESCE(creation_time,'0'), COALESCE(estimated_delivery_time,'0'),
                actual_delivery_time, COALESCE(delivery_address,''), COALESCE(client_id,''),
                COALESCE(deposit,'0'), COALESCE(purchase_amount,'0'), COALESCE(stage,''),
                COALESCE(remark,''), COALESCE(accepted_by,''), COALESCE(served_by,'')
             FROM bill ORDER BY creation_time DESC";
        let map = |r: &rusqlite::Row| -> rusqlite::Result<BillRow> {
            let bill_id: String = r.get(0)?;
            let stage: String = r.get(12)?;
            let remark: String = r.get(13)?;
            Ok(BillRow {
                bill_no: bill_id.clone(),
                bill_id,
                product: r.get(1)?,
                product_number: r.get(2)?,
                amount: parse_i64(&r.get::<_, String>(3)?),
                status: r.get(4)?,
                creation_time: parse_i64(&r.get::<_, String>(5)?),
                estimated_delivery_time: parse_i64(&r.get::<_, String>(6)?),
                actual_delivery_time: r
                    .get::<_, Option<String>>(7)?
                    .map(|v| parse_i64(&v))
                    .filter(|v| *v > 0),
                delivery_address: r.get(8)?,
                client_id: r.get(9)?,
                deposit: parse_i64(&r.get::<_, String>(10)?),
                purchase_amount: parse_i64(&r.get::<_, String>(11)?),
                stage: stage.clone(),
                progress: stage_progress(&stage),
                extra: serde_json::json!({"remark": remark, "events": []}).to_string(),
                accepted_by: r.get(14)?,
                served_by: r.get(15)?,
                company: String::new(),
                contact: String::new(),
                tel: String::new(),
                client_account: String::new(),
            })
        };
        let mut stmt = conn.prepare(sql).map_err(|e| e.to_string())?;
        let iter = stmt.query_map([], map).map_err(|e| e.to_string())?;
        let mut rows = Vec::new();
        for r in iter {
            let mut row = r.map_err(|e| e.to_string())?;
            if let Some(filter) = client_id {
                if row.client_id != filter {
                    continue;
                }
            }
            let (company, contact, tel, acct) = self.client_by_pk(&row.client_id);
            row.company = company;
            row.contact = contact;
            row.tel = tel;
            row.client_account = acct;
            rows.push(row);
        }
        Ok(rows)
    }

    fn client_by_pk(&self, pk: &str) -> (String, String, String, String) {
        if pk.is_empty() {
            return Default::default();
        }
        let Ok(conn) = self.accounts() else {
            return Default::default();
        };
        conn.query_row(
            "SELECT COALESCE(company,''), COALESCE(contact,''), COALESCE(tel,''), COALESCE(account,'')
             FROM client WHERE client_id = ?1 LIMIT 1",
            params![pk],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
        )
        .unwrap_or_default()
    }

    pub fn update_bill(
        &self,
        bill_id: &str,
        status: Option<&str>,
        _progress: Option<i64>,
        eta: Option<i64>,
    ) -> Result<bool, String> {
        let conn = self.orders()?;
        let n = conn
            .execute(
                "UPDATE bill SET status = COALESCE(?2, status),
                    estimated_delivery_time = COALESCE(?3, estimated_delivery_time)
                 WHERE bill_id = ?1",
                params![bill_id, status, eta.map(|v| v.to_string())],
            )
            .map_err(|e| e.to_string())?;
        Ok(n > 0)
    }

    pub fn bill_by_no(&self, id: &str) -> Result<Option<BillRow>, String> {
        Ok(self
            .bills(None)?
            .into_iter()
            .find(|b| b.bill_id.eq_ignore_ascii_case(id)))
    }

    pub fn work_orders(&self, bill_id: &str) -> Result<Vec<Value>, String> {
        let conn = self.orders()?;
        let mut stmt = conn
            .prepare(
                "SELECT order_id, COALESCE(bill_id,''), COALESCE(staff_id,''),
                        COALESCE(creation_time,''), COALESCE(completion_time,''),
                        COALESCE(process_amount,'0'), COALESCE(process_content,''),
                        COALESCE(remark,''), COALESCE(status,''),
                        COALESCE(product_sku,''), COALESCE(parts_json,''), COALESCE(identity_json,''),
                        COALESCE(accepted_by,''), COALESCE(repairer,''), COALESCE(service,'')
                 FROM Work_Order WHERE bill_id = ?1 ORDER BY order_id DESC",
            )
            .map_err(|e| e.to_string())?;
        let iter = stmt
            .query_map(params![bill_id], |r| Ok(work_order_json(r)))
            .map_err(|e| e.to_string())?;
        Ok(iter.filter_map(|x| x.ok()).collect())
    }

    pub fn work_order_by_id(&self, order_id: &str) -> Result<Option<Value>, String> {
        let conn = self.orders()?;
        conn.query_row(
            "SELECT order_id, COALESCE(bill_id,''), COALESCE(staff_id,''),
                    COALESCE(creation_time,''), COALESCE(completion_time,''),
                    COALESCE(process_amount,'0'), COALESCE(process_content,''),
                    COALESCE(remark,''), COALESCE(status,''),
                    COALESCE(product_sku,''), COALESCE(parts_json,''), COALESCE(identity_json,''),
                    COALESCE(accepted_by,''), COALESCE(repairer,''), COALESCE(service,'')
             FROM Work_Order WHERE order_id = ?1 LIMIT 1",
            params![order_id],
            |r| Ok(work_order_json(r)),
        )
        .optional()
        .map_err(|e| e.to_string())
    }

    /// 更新售后工单：受理人、维修人、提供的服务、状态；`completed` 为真时写完成日期。
    pub fn update_work_order(
        &self,
        order_id: &str,
        accepted_by: Option<&str>,
        repairer: Option<&str>,
        service: Option<&str>,
        status: Option<&str>,
        completed: bool,
    ) -> Result<Option<Value>, String> {
        let conn = self.orders()?;
        let today = now_iso().get(0..10).unwrap_or("").to_string();
        let n = conn
            .execute(
                "UPDATE Work_Order SET
                    accepted_by = COALESCE(?2, accepted_by),
                    repairer = COALESCE(?3, repairer),
                    service = COALESCE(?4, service),
                    status = COALESCE(?5, status),
                    completion_time = CASE WHEN ?6 = 1 THEN ?7 ELSE completion_time END
                 WHERE order_id = ?1",
                params![order_id, accepted_by, repairer, service, status, completed as i64, today],
            )
            .map_err(|e| e.to_string())?;
        if n == 0 {
            return Ok(None);
        }
        self.work_order_by_id(order_id)
    }

    /// 新建售后工单（写入账单库 Work_Order 表），返回与 `work_orders` 相同形状的记录。
    /// 工单号：Q + yyyyMMddHHmmss，同一秒内重复时补两位序号。
    pub fn create_work_order(
        &self,
        bill_id: &str,
        staff_id: &str,
        process_content: &str,
        remark: &str,
        status: &str,
    ) -> Result<Value, String> {
        self.create_work_order_locked(
            bill_id,
            staff_id,
            process_content,
            remark,
            status,
            "",
            None,
            &[],
            &Value::Null,
            "",
            "",
            "",
        )
    }

    pub fn create_work_order_locked(
        &self,
        bill_id: &str,
        staff_id: &str,
        process_content: &str,
        remark: &str,
        status: &str,
        product_sku: &str,
        locked_part: Option<&Value>,
        related_parts: &[Value],
        identity: &Value,
        accepted_by: &str,
        repairer: &str,
        service: &str,
    ) -> Result<Value, String> {
        let conn = self.orders()?;
        let now = now_iso();
        let date = now.get(0..10).unwrap_or("").to_string();
        let compact: String = now.chars().filter(|c| c.is_ascii_digit()).collect();
        let base = format!("Q{}", compact.chars().take(14).collect::<String>());
        let mut order_id = base.clone();
        let mut seq = 1;
        loop {
            let exists: i64 = conn
                .query_row(
                    "SELECT COUNT(*) FROM Work_Order WHERE order_id = ?1",
                    params![order_id],
                    |r| r.get(0),
                )
                .unwrap_or(0);
            if exists == 0 {
                break;
            }
            seq += 1;
            order_id = format!("{base}{seq:02}");
        }
        let status = if status.trim().is_empty() { "待受理" } else { status.trim() };
        let has_lock = locked_part.map(|v| !v.is_null()).unwrap_or(false) || !related_parts.is_empty();
        let parts_json = if has_lock {
            json!({
                "lockedPart": locked_part.cloned().unwrap_or(Value::Null),
                "relatedParts": related_parts,
            })
            .to_string()
        } else {
            String::new()
        };
        let identity_json = if identity.is_null() {
            String::new()
        } else {
            identity.to_string()
        };
        let accepted_by = accepted_by.trim();
        let repairer = repairer.trim();
        let service = service.trim();
        conn.execute(
            "INSERT INTO Work_Order (order_id, bill_id, staff_id, creation_time, completion_time,
                process_amount, process_content, remark, status, product_sku, parts_json, identity_json,
                accepted_by, repairer, service)
             VALUES (?1, ?2, ?3, ?4, '', '0', ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
            params![
                order_id,
                bill_id,
                staff_id,
                date,
                process_content,
                remark,
                status,
                product_sku,
                parts_json,
                identity_json,
                accepted_by,
                repairer,
                service
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(json!({
            "orderId": order_id,
            "billId": bill_id,
            "staffId": staff_id,
            "creationTime": date,
            "completionTime": "",
            "processAmount": "0",
            "processContent": process_content,
            "remark": remark,
            "status": status,
            "productSku": product_sku,
            "lockedPart": locked_part.cloned().unwrap_or(Value::Null),
            "relatedParts": related_parts,
            "identity": identity,
            "acceptedBy": accepted_by,
            "repairer": repairer,
            "service": service,
        }))
    }

    /// 部门里第一个启用的员工（新建工单时指派给交付）。
    pub fn first_staff_in_dept(&self, dept: &str) -> Option<String> {
        let conn = self.accounts().ok()?;
        conn.query_row(
            "SELECT staff_id FROM staff WHERE department = ?1 AND COALESCE(enabled, 1) = 1
             ORDER BY staff_id LIMIT 1",
            params![dept],
            |r| r.get(0),
        )
        .optional()
        .ok()
        .flatten()
    }

    /* ---------------------------------------------------------------- 聊天 */

    pub fn staff_title_by_name(&self, name: &str, dept: &str) -> Option<String> {
        let conn = self.accounts().ok()?;
        conn.query_row(
            "SELECT COALESCE(\"Position\", '') FROM staff WHERE name = ?1 AND (?2 = '' OR department = ?2) LIMIT 1",
            params![name, dept],
            |r| r.get::<_, String>(0),
        )
        .optional()
        .ok()
        .flatten()
    }

    /// 员工岗位（Position），IDE 审批权限按岗位分级。
    pub fn staff_title(&self, staff_id: &str) -> Option<String> {
        let conn = self.accounts().ok()?;
        conn.query_row(
            "SELECT COALESCE(\"Position\", '') FROM staff WHERE staff_id = ?1 LIMIT 1",
            params![staff_id],
            |r| r.get::<_, String>(0),
        )
        .optional()
        .ok()
        .flatten()
    }

    pub fn staff_id_by_name(&self, name: &str) -> Option<String> {
        self.accounts().ok()?.query_row(
            "SELECT staff_id FROM staff WHERE name = ?1 LIMIT 1",
            params![name],
            |r| r.get(0),
        ).ok()
    }

    pub fn client_id_by_contact(&self, name: &str) -> Option<String> {
        self.accounts().ok()?.query_row(
            "SELECT client_id FROM client WHERE contact = ?1 OR company = ?1 LIMIT 1",
            params![name],
            |r| r.get(0),
        ).ok()
    }

    pub fn first_admin_id(&self) -> Option<String> {
        self.accounts().ok()?.query_row(
            "SELECT admin_id FROM admin ORDER BY admin_id LIMIT 1",
            [],
            |r| r.get(0),
        ).ok()
    }

    pub fn archive_chat(&self, entry: &ChatEntry) -> Result<i64, String> {
        let conn = self.chats_db()?;
        // user_id 记「发起对话的人」的账号库主键：s… / c… / a…
        let user_id = match entry.role.as_str() {
            "employee" => self
                .staff_id_by_name(&entry.name)
                .unwrap_or_else(|| entry.staff_id.clone()),
            "customer" => self
                .client_id_by_contact(&entry.name)
                .unwrap_or_else(|| entry.customer_id.clone()),
            "owner" => self.first_admin_id().unwrap_or_else(|| "a00001".into()),
            _ => "visitor".into(),
        };
        conn.execute(
            "INSERT INTO chat (agent, user_id, user_name, file_position, time, turns)
             VALUES (?1, ?2, ?3, '', ?4, 1)",
            params![entry.dept_id, user_id, entry.name, entry.at.to_string()],
        )
        .map_err(|e| format!("写聊天索引失败：{e}"))?;
        let id = conn.last_insert_rowid();
        let file = self.chats_dir().join(format!("{id}.json"));
        let rel = format!("chats/{id}.json");
        if let Ok(text) = serde_json::to_string_pretty(entry) {
            std::fs::create_dir_all(self.chats_dir()).ok();
            std::fs::write(&file, text).map_err(|e| format!("写聊天文件失败：{e}"))?;
        }
        conn.execute(
            "UPDATE chat SET file_position = ?2 WHERE chat_id = ?1",
            params![id, rel],
        )
        .map_err(|e| e.to_string())?;
        Ok(id)
    }

    pub fn chats(&self, limit: usize) -> Vec<ChatEntry> {
        let Ok(conn) = self.chats_db() else {
            return Vec::new();
        };
        let mut stmt = match conn.prepare(
            "SELECT COALESCE(file_position,'') FROM chat ORDER BY chat_id DESC LIMIT ?1",
        ) {
            Ok(s) => s,
            Err(_) => return Vec::new(),
        };
        let paths: Vec<String> = stmt
            .query_map(params![limit as i64], |r| r.get::<_, String>(0))
            .map(|rows| rows.filter_map(|x| x.ok()).collect())
            .unwrap_or_default();
        paths
            .into_iter()
            .filter_map(|rel| {
                let p = if Path::new(&rel).is_absolute() {
                    PathBuf::from(rel)
                } else {
                    self.dir.join(rel)
                };
                std::fs::read_to_string(p)
                    .ok()
                    .and_then(|s| serde_json::from_str::<ChatEntry>(&s).ok())
            })
            .collect()
    }

    /// 某个人与某个 agent 的历史（按聊天表，文件里有完整问答）。
    pub fn history(&self, owner_key: &str, agent: &str, limit: usize) -> Vec<Value> {
        let user_id = owner_key
            .strip_prefix("staff:")
            .or_else(|| owner_key.strip_prefix("cust:"))
            .unwrap_or(owner_key);
        let Ok(conn) = self.chats_db() else {
            return Vec::new();
        };
        let mut stmt = match conn.prepare(
            "SELECT file_position FROM chat WHERE user_id = ?1 AND agent = ?2
             ORDER BY chat_id DESC LIMIT ?3",
        ) {
            Ok(s) => s,
            Err(_) => return Vec::new(),
        };
        let paths: Vec<String> = stmt
            .query_map(params![user_id, agent, limit as i64], |r| r.get::<_, String>(0))
            .map(|rows| rows.filter_map(|x| x.ok()).collect())
            .unwrap_or_default();
        let mut turns = Vec::new();
        for rel in paths.into_iter().rev() {
            let p = self.dir.join(rel);
            let Some(entry) = std::fs::read_to_string(p)
                .ok()
                .and_then(|s| serde_json::from_str::<ChatEntry>(&s).ok())
            else {
                continue;
            };
            turns.push(serde_json::json!({"role":"user","text":entry.question,"at":entry.at}));
            turns.push(serde_json::json!({"role":"assistant","text":entry.answer,"at":entry.at}));
        }
        turns
    }

    pub fn chat_count(&self, user_id: &str, agent: &str) -> i64 {
        let Ok(conn) = self.chats_db() else {
            return 0;
        };
        conn.query_row(
            "SELECT COUNT(*) FROM chat WHERE user_id = ?1 AND agent = ?2",
            params![user_id, agent],
            |r| r.get(0),
        )
        .unwrap_or(0)
    }

    /* ---------------------------------------------------------------- 零件 */

    pub fn parts(&self) -> Vec<Part> {
        let Ok(conn) = self.parts_db() else {
            return Vec::new();
        };
        let mut stmt = match conn.prepare(
            "SELECT serial_number, COALESCE(name,''), COALESCE(amount,'0'),
                    COALESCE(cost,'0'), COALESCE(source,''), COALESCE(time,''),
                    COALESCE(product,''), COALESCE(module,''), COALESCE(spec,''),
                    COALESCE(symptoms,'')
             FROM component ORDER BY serial_number",
        ) {
            Ok(s) => s,
            Err(_) => return Vec::new(),
        };
        stmt.query_map([], |r| {
            let code: String = r.get(0)?;
            Ok(Part {
                part_no: code.clone(),
                serial_number: code,
                name: r.get(1)?,
                amount: parse_i64(&r.get::<_, String>(2)?),
                cost: r.get::<_, String>(3)?.parse().unwrap_or(0.0),
                source: r.get(4)?,
                time: r.get(5)?,
                product: r.get(6)?,
                module: r.get(7)?,
                spec: r.get(8)?,
                symptoms: r.get(9)?,
            })
        })
        .map(|rows| rows.filter_map(|x| x.ok()).collect())
        .unwrap_or_default()
    }

    pub fn add_part(&self, p: &Part) -> Result<String, String> {
        let conn = self.parts_db()?;
        let code = if !p.serial_number.trim().is_empty() {
            p.serial_number.trim().to_string()
        } else {
            p.part_no.trim().to_string()
        };
        if code.is_empty() {
            return Err("零件编号不能为空".into());
        }
        partlock::validate_part_no(&code)?;
        conn.execute(
            "INSERT INTO component (serial_number, name, amount, cost, source, time,
                product, module, spec, symptoms)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
             ON CONFLICT(serial_number) DO UPDATE SET name=excluded.name, amount=excluded.amount,
               cost=excluded.cost, source=excluded.source, time=excluded.time,
               product=excluded.product, module=excluded.module, spec=excluded.spec,
               symptoms=excluded.symptoms",
            params![
                code,
                p.name,
                p.amount.to_string(),
                format!("{}", p.cost),
                p.source,
                if p.time.is_empty() { now_iso() } else { p.time.clone() },
                p.product,
                p.module,
                p.spec,
                p.symptoms
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(code)
    }

    pub fn parts_for_model(&self, sku: &str) -> Vec<Part> {
        let sku = sku.trim();
        if sku.is_empty() {
            return Vec::new();
        }
        let mut rows: Vec<Part> = self
            .parts()
            .into_iter()
            .filter(|p| p.product == sku || p.product == "*")
            .collect();
        if rows.is_empty() {
            rows = partlock::static_candidates(sku)
                .into_iter()
                .map(|c| Part {
                    serial_number: c.part_no.clone(),
                    part_no: c.part_no,
                    name: c.name,
                    product: c.product,
                    module: c.module,
                    spec: c.spec,
                    symptoms: c.symptoms,
                    ..Default::default()
                })
                .collect();
        }
        rows.sort_by(|a, b| {
            let ap = a.product == sku;
            let bp = b.product == sku;
            bp.cmp(&ap).then_with(|| a.part_no.cmp(&b.part_no))
        });
        rows
    }

    pub fn candidates_for_model(&self, sku: &str) -> Vec<partlock::Candidate> {
        self.parts_for_model(sku)
            .into_iter()
            .map(|p| partlock::Candidate {
                part_no: p.part_no,
                name: p.name,
                product: p.product,
                module: p.module,
                spec: p.spec,
                symptoms: p.symptoms,
            })
            .collect()
    }

    pub fn delete_part(&self, id: &str) -> Result<(), String> {
        self.parts_db()?
            .execute("DELETE FROM component WHERE serial_number = ?1", params![id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn search_parts(&self, q: &str, limit: usize) -> Vec<Part> {
        let q = q.trim().to_lowercase();
        let mut rows: Vec<(i32, Part)> = self
            .parts()
            .into_iter()
            .filter_map(|p| {
                let score = text_score(&q, &p.name)
                    .max(text_score(&q, &p.serial_number))
                    .max(text_score(&q, &p.source));
                if q.is_empty() || score >= 2 {
                    Some((score, p))
                } else {
                    None
                }
            })
            .collect();
        rows.sort_by(|a, b| b.0.cmp(&a.0));
        rows.into_iter().map(|(_, p)| p).take(limit).collect()
    }

    /* ---------------------------------------------------------------- 故障 */

    pub fn faults(&self) -> Vec<Fault> {
        let Ok(conn) = self.faults_db() else {
            return Vec::new();
        };
        let mut stmt = match conn.prepare(
            "SELECT id, COALESCE(name,''), COALESCE(content,''), COALESCE(processing_method,'')
             FROM fault ORDER BY id",
        ) {
            Ok(s) => s,
            Err(_) => return Vec::new(),
        };
        stmt.query_map([], |r| {
            Ok(Fault {
                id: r.get(0)?,
                name: r.get(1)?,
                content: r.get(2)?,
                processing_method: r.get(3)?,
            })
        })
        .map(|rows| rows.filter_map(|x| x.ok()).collect())
        .unwrap_or_default()
    }

    pub fn add_fault(&self, f: &Fault) -> Result<i64, String> {
        let conn = self.faults_db()?;
        conn.execute(
            "INSERT INTO fault (name, content, processing_method) VALUES (?1, ?2, ?3)",
            params![f.name, f.content, f.processing_method],
        )
        .map_err(|e| e.to_string())?;
        Ok(conn.last_insert_rowid())
    }

    pub fn delete_fault(&self, id: i64) -> Result<(), String> {
        self.faults_db()?
            .execute("DELETE FROM fault WHERE id = ?1", params![id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn search_faults(&self, q: &str, limit: usize) -> Vec<Fault> {
        let q = q.trim().to_lowercase();
        let mut rows: Vec<(i32, Fault)> = self
            .faults()
            .into_iter()
            .filter_map(|f| {
                let score = text_score(&q, &f.name).max(
                    text_score(&q, &f.content) / 2 + text_score(&q, &f.processing_method) / 3,
                );
                if q.is_empty() || score >= 2 {
                    Some((score, f))
                } else {
                    None
                }
            })
            .collect();
        rows.sort_by(|a, b| b.0.cmp(&a.0));
        rows.into_iter().map(|(_, f)| f).take(limit).collect()
    }

    /// 补上还没有的零件。已有编号不改，避免盖掉手改过的单价。
    /// 三款总成的数字来自产品目录里已有的演示参考价，不是报价。
    /// 易损件清单没有单价，成本保持 0。
    pub fn seed_parts(&self) -> Result<usize, String> {
        let have: HashSet<String> = self.parts().into_iter().map(|p| p.serial_number).collect();
        let seed = [
            ("DEMO-DPF-CORE", "DPF 滤芯总成（示意）", 0.0, "DEMO易损件清单，单价未录入"),
            ("DEMO-DPS-TUBE", "压差管", 0.0, "DEMO易损件清单，单价未录入"),
            ("DEMO-DPS-SENSOR", "压差传感器", 0.0, "DEMO易损件清单，单价未录入"),
            ("DEMO-TEMP-SENSOR", "排温传感器", 0.0, "DEMO易损件清单，单价未录入"),
            ("DEMO-NOX-SENSOR", "氮氧传感器", 0.0, "DEMO易损件清单，单价未录入"),
            ("DEMO-CLAMP-KIT", "卡箍+螺栓套件", 0.0, "DEMO易损件清单，单价未录入"),
            ("DEMO-GASKET", "法兰垫片", 0.0, "DEMO易损件清单，单价未录入"),
            ("DEMO-UREA-NOZ", "尿素喷嘴示意", 0.0, "DEMO易损件清单，单价未录入"),
            ("DEMO-MIXER", "混合器示意件", 0.0, "DEMO易损件清单，单价未录入"),
            ("DEMO-DOC-CORE", "DOC 载体示意", 0.0, "DEMO易损件清单，单价未录入"),
            ("DEMO-SCR-CORE", "SCR 载体示意", 0.0, "故障词库已列名称，单价未录入"),
            ("DEMO-ASC-CORE", "ASC 载体示意", 0.0, "故障词库已列名称，单价未录入"),
            ("DEMO-UREA-PUMP", "尿素泵示意", 0.0, "故障词库已列名称，单价未录入"),
            ("DEMO-UREA-HEAT", "尿素加热器示意", 0.0, "故障词库已列名称，单价未录入"),
            ("DEMO-HARNESS", "线束接插件示意", 0.0, "故障词库已列名称，单价未录入"),
            ("EGP-INLINE", "筒式集成", 21500.0, "产品目录演示参考价，不是已确认报价"),
            ("EGP-U", "U 型集成", 24300.0, "产品目录演示参考价，不是已确认报价"),
            ("EGP-BOX", "箱式 / 侧抽", 22400.0, "产品目录演示参考价，不是已确认报价"),
        ];
        let mut n = 0;
        for (no, name, cost, source) in seed {
            if have.contains(no) {
                continue;
            }
            self.add_part(&Part {
                serial_number: no.into(),
                part_no: no.into(),
                name: name.into(),
                amount: 0,
                cost,
                source: source.into(),
                time: now_iso(),
                ..Default::default()
            })?;
            n += 1;
        }
        let mut have: HashSet<String> = self.parts().into_iter().map(|p| p.serial_number).collect();
        for b in partlock::BOM {
            if have.contains(b.part_no) {
                continue;
            }
            self.add_part(&Part {
                serial_number: b.part_no.into(),
                part_no: b.part_no.into(),
                name: b.name.into(),
                amount: 0,
                cost: 0.0,
                source: "零件编号规则 BOM 种子，价格待财务确认".into(),
                time: now_iso(),
                product: b.product.into(),
                module: b.module.into(),
                spec: b.spec.into(),
                symptoms: b.symptoms.into(),
            })?;
            have.insert(b.part_no.into());
            n += 1;
        }
        Ok(n)
    }

    /// 补上故障词库里还没有的行：常见故障、四列表、征兆、故障码和口语对照。
    /// 已有名称不重复写入。
    pub fn seed_faults(&self, markdown: &str) -> Result<usize, String> {
        let mut have: HashSet<String> = self.faults().into_iter().map(|f| f.name).collect();
        let mut n = 0;
        for line in markdown.lines() {
            let t = line.trim();
            if !t.starts_with('|') || t.contains("---") {
                continue;
            }
            let cells: Vec<String> = t
                .trim_matches('|')
                .split('|')
                .map(|c| c.trim().replace("**", "").trim_matches('"').trim().to_string())
                .filter(|c| !c.is_empty())
                .collect();
            let Some((name, content, method)) = fault_from_cells(&cells) else {
                continue;
            };
            if have.contains(&name) {
                continue;
            }
            self.add_fault(&Fault {
                name: name.clone(),
                content,
                processing_method: method,
                ..Default::default()
            })?;
            have.insert(name);
            n += 1;
        }
        Ok(n)
    }
}

fn work_order_json(r: &rusqlite::Row) -> Value {
    let parts_raw: String = r.get(10).unwrap_or_default();
    let parts: Value = serde_json::from_str(&parts_raw).unwrap_or(Value::Null);
    let identity_raw: String = r.get(11).unwrap_or_default();
    let identity: Value = serde_json::from_str(&identity_raw).unwrap_or(Value::Null);
    json!({
        "orderId": r.get::<_, String>(0).unwrap_or_default(),
        "billId": r.get::<_, String>(1).unwrap_or_default(),
        "staffId": r.get::<_, String>(2).unwrap_or_default(),
        "creationTime": r.get::<_, String>(3).unwrap_or_default(),
        "completionTime": r.get::<_, String>(4).unwrap_or_default(),
        "processAmount": r.get::<_, String>(5).unwrap_or_default(),
        "processContent": r.get::<_, String>(6).unwrap_or_default(),
        "remark": r.get::<_, String>(7).unwrap_or_default(),
        "status": r.get::<_, String>(8).unwrap_or_default(),
        "productSku": r.get::<_, String>(9).unwrap_or_default(),
        "lockedPart": parts.get("lockedPart").cloned().unwrap_or(Value::Null),
        "relatedParts": parts.get("relatedParts").cloned().unwrap_or_else(|| json!([])),
        "identity": identity,
        "acceptedBy": r.get::<_, String>(12).unwrap_or_default(),
        "repairer": r.get::<_, String>(13).unwrap_or_default(),
        "service": r.get::<_, String>(14).unwrap_or_default(),
    })
}

fn fault_from_cells(cells: &[String]) -> Option<(String, String, String)> {
    if cells.is_empty() {
        return None;
    }
    let head = cells[0].as_str();
    const SKIP: &[&str] = &[
        "故障",
        "用户典型描述",
        "用户典型描述（口语/现象）",
        "用户描述",
        "可能专业原因",
        "可能原因",
        "常见故障码",
        "初判追问",
        "初判方向",
        "征兆",
        "用户可能怎么说",
        "烟色",
        "用户说的",
        "优先匹配",
        "次要考虑",
        "用户口语",
        "专业术语",
        "部位",
        "故障码",
        "含义",
        "关联部件",
        "#",
    ];
    if SKIP.contains(&head) {
        return None;
    }
    if head.chars().all(|c| c.is_ascii_digit()) && cells.len() >= 3 {
        return Some((
            cells[1].clone(),
            format!("征兆：{}；用户可能怎么说：{}", cells[1], cells[2]),
            "先对上词库里的说法，再交给人复核。不把这一条写成已查明。".into(),
        ));
    }
    if head.starts_with('P') && head.len() >= 5 && cells.len() >= 3 {
        return Some((
            format!("{} {}", head, cells[1]),
            format!("含义：{}；关联部件：{}", cells[1], cells[2]),
            "故障码只作对照，以实车读码为准。".into(),
        ));
    }
    if cells.len() >= 4 {
        let content = if cells.len() >= 5 {
            format!("现象：{}；原因：{}；常见故障码：{}", cells[1], cells[2], cells[3])
        } else {
            format!("现象：{}；原因：{}", cells[1], cells[2])
        };
        let method = format!("初判：{}", cells.last().unwrap_or(&String::new()));
        return Some((head.to_string(), content, method));
    }
    if cells.len() == 3 {
        return Some((
            head.to_string(),
            format!("{} → {}", cells[1], cells[2]),
            "只作口语对照，不是诊断结论。".into(),
        ));
    }
    None
}

fn load_ids(var: &Path) -> Ids {
    let map_path = var.join("appdb.json");
    if let Ok(s) = std::fs::read_to_string(&map_path) {
        if let Ok(ids) = serde_json::from_str::<Ids>(&s) {
            return ids;
        }
    }
    let mut ids = Ids::default();
    if let Ok(s) = std::fs::read_to_string(var.join("studio.json")) {
        if let Ok(v) = serde_json::from_str::<Value>(&s) {
            if let Some(list) = v.get("sqlProjects").and_then(|x| x.as_array()) {
                for p in list {
                    let id = p.get("id").and_then(|x| x.as_str()).unwrap_or("");
                    let name = p.get("name").and_then(|x| x.as_str()).unwrap_or("");
                    if id.is_empty() {
                        continue;
                    }
                    if name.contains("账号") {
                        ids.accounts = id.into();
                    } else if name.contains("订单") || name.contains("bill") {
                        ids.orders = id.into();
                    } else if name.contains("零件") {
                        ids.parts = id.into();
                    } else if name.contains("故障") {
                        ids.faults = id.into();
                    } else if name.contains("聊天") {
                        ids.chats = id.into();
                    }
                }
            }
        }
    }
    if let Ok(s) = serde_json::to_string_pretty(&ids) {
        let _ = std::fs::write(map_path, s);
    }
    ids
}

fn schema_sql(ids: &Ids) -> HashMap<&'static str, String> {
    let mut m = HashMap::new();
    m.insert(
        "accounts",
        format!(
            r#"
CREATE TABLE IF NOT EXISTS admin (admin_id TEXT PRIMARY KEY, staff_id TEXT,
  department TEXT, password TEXT, "Position" TEXT, time TEXT, account TEXT UNIQUE);
CREATE TABLE IF NOT EXISTS client (client_id TEXT PRIMARY KEY NOT NULL,
  company TEXT, mail TEXT, tel TEXT NOT NULL, password TEXT NOT NULL, address TEXT, time TEXT,
  account TEXT UNIQUE, contact TEXT, enabled INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS staff (staff_id TEXT PRIMARY KEY, password TEXT,
  department TEXT, tel TEXT, name TEXT, mail TEXT, time TEXT, "Position" TEXT, account TEXT UNIQUE,
  enabled INTEGER DEFAULT 1);
CREATE UNIQUE INDEX IF NOT EXISTS idx_admin_account ON admin(account);
CREATE UNIQUE INDEX IF NOT EXISTS idx_staff_account ON staff(account);
CREATE UNIQUE INDEX IF NOT EXISTS idx_client_account ON client(account);
-- 账号库不需要 sql_audit；忽略
"#
        ),
    );
    m.insert(
        "orders",
        r#"
CREATE TABLE IF NOT EXISTS bill (bill_id TEXT PRIMARY KEY, product TEXT,
  amount TEXT, product_number TEXT, status TEXT, creation_time TEXT, estimated_delivery_time TEXT,
  actual_delivery_time TEXT, delivery_address TEXT, client_id TEXT, deposit TEXT, purchase_amount TEXT,
  stage TEXT, remark TEXT, accepted_by TEXT DEFAULT '', served_by TEXT DEFAULT '');
ALTER TABLE bill ADD COLUMN accepted_by TEXT DEFAULT '';
ALTER TABLE bill ADD COLUMN served_by TEXT DEFAULT '';
CREATE TABLE IF NOT EXISTS Work_Order (order_id TEXT PRIMARY KEY, bill_id TEXT,
  staff_id TEXT, creation_time TEXT, completion_time TEXT, process_amount TEXT, process_content TEXT,
  remark TEXT, status TEXT, product_sku TEXT DEFAULT '', parts_json TEXT DEFAULT '',
  identity_json TEXT DEFAULT '', accepted_by TEXT DEFAULT '', repairer TEXT DEFAULT '',
  service TEXT DEFAULT '');
ALTER TABLE Work_Order ADD COLUMN product_sku TEXT DEFAULT '';
ALTER TABLE Work_Order ADD COLUMN parts_json TEXT DEFAULT '';
ALTER TABLE Work_Order ADD COLUMN identity_json TEXT DEFAULT '';
ALTER TABLE Work_Order ADD COLUMN accepted_by TEXT DEFAULT '';
ALTER TABLE Work_Order ADD COLUMN repairer TEXT DEFAULT '';
ALTER TABLE Work_Order ADD COLUMN service TEXT DEFAULT '';
"#
        .to_string(),
    );
    m.insert(
        "parts",
        r#"
CREATE TABLE IF NOT EXISTS component (serial_number TEXT PRIMARY KEY, amount TEXT,
  cost TEXT, source TEXT, time TEXT, name TEXT, product TEXT DEFAULT '', module TEXT DEFAULT '',
  spec TEXT DEFAULT '', symptoms TEXT DEFAULT '');
ALTER TABLE component ADD COLUMN product TEXT DEFAULT '';
ALTER TABLE component ADD COLUMN module TEXT DEFAULT '';
ALTER TABLE component ADD COLUMN spec TEXT DEFAULT '';
ALTER TABLE component ADD COLUMN symptoms TEXT DEFAULT '';
"#
        .to_string(),
    );
    m.insert(
        "faults",
        r#"
CREATE TABLE IF NOT EXISTS fault (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, content TEXT,
  processing_method TEXT);
"#
        .to_string(),
    );
    m.insert(
        "chats",
        r#"
CREATE TABLE IF NOT EXISTS chat (chat_id INTEGER PRIMARY KEY AUTOINCREMENT, agent TEXT, user_id TEXT,
  user_name TEXT, file_position TEXT, time TEXT, turns INTEGER DEFAULT 1);
CREATE INDEX IF NOT EXISTS idx_chat_user ON chat(user_id, agent);
"#
        .to_string(),
    );
    let _ = ids;
    m
}

fn verify(stored: &str, input: &str) -> bool {
    let stored = stored.trim();
    if stored.is_empty() {
        return false;
    }
    if let Some((salt, hash)) = stored.split_once('$') {
        return ma_studio::verify_password(salt, hash, input);
    }
    // 兼容：直接写明文 password 的行（只建议本机演示库用）
    stored == input
}

/// 中文没有空格：整句包含算满分，否则按 2 字窗口命中数打分。
pub fn text_score(query: &str, hay: &str) -> i32 {
    if query.is_empty() {
        return 1;
    }
    let hay = hay.to_lowercase();
    if hay.contains(query) {
        return 100;
    }
    let chars: Vec<char> = query.chars().collect();
    let mut score = 0;
    for w in chars.windows(2) {
        let g: String = w.iter().collect();
        if hay.contains(&g) {
            score += 1;
        }
    }
    score
}

fn stage_progress(stage: &str) -> i64 {
    match stage {
        "接单与选型" => 8,
        "核价与信用" => 20,
        "采购与齐套" => 40,
        "量产与质检" => 70,
        "发运与签收" => 90,
        _ => 0,
    }
}

fn dept_abbr(name: &str) -> &'static str {
    if name.contains("客服") {
        "CS"
    } else if name.contains("财务") {
        "FIN"
    } else if name.contains("采购") {
        "BUY"
    } else if name.contains("制造") {
        "MFG"
    } else if name.contains("交付") {
        "DLV"
    } else {
        "ADM"
    }
}

/// 毫秒时间戳 → bYYYYMMDDHHMMSS（东八区），订单号用同一套时间。
fn bill_id_from_ms(ms: i64) -> String {
    let local = ms / 1000 + 8 * 3600;
    let days = local.div_euclid(86_400);
    let rem = local.rem_euclid(86_400);
    let (y, m, d) = civil_from_days(days);
    format!("b{y:04}{m:02}{d:02}{:02}{:02}{:02}", rem / 3600, (rem % 3600) / 60, rem % 60)
}

fn parse_i64(s: &str) -> i64 {
    s.trim().parse().unwrap_or(0)
}

fn now_iso() -> String {
    let secs = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0);
    // 不引 chrono：用 epoch 秒 + 简单换算到日期
    let days = secs / 86_400;
    let (y, m, d) = civil_from_days(days);
    let rem = secs % 86_400;
    format!(
        "{y:04}-{m:02}-{d:02} {:02}:{:02}:{:02}",
        rem / 3600,
        (rem % 3600) / 60,
        rem % 60
    )
}

/// Howard Hinnant 的 civil_from_days，避免引日期库。
fn civil_from_days(z: i64) -> (i64, i64, i64) {
    let z = z + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    (if m <= 2 { y + 1 } else { y }, m, d)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn password_hash_roundtrip() {
        let salt = "s_test";
        let hash = ma_studio::hash_password(salt, "123456");
        assert!(verify(&format!("{salt}${hash}"), "123456"));
        assert!(!verify(&format!("{salt}${hash}"), "1234567"));
        assert!(verify("plain", "plain"));
    }

    #[test]
    fn civil_dates() {
        assert_eq!(civil_from_days(0), (1970, 1, 1));
        assert_eq!(civil_from_days(20_000), (2024, 10, 4));
    }

    #[test]
    fn creates_work_order_rows() {
        let dir = std::env::temp_dir().join(format!(
            "ma_appdb_wo_{}_{}",
            std::process::id(),
            crate::monitor::now_ms()
        ));
        let app = AppDb::open(dir.clone());
        app.ensure().unwrap();
        let first = app
            .create_work_order("b1", "s1", "侧抽堵了", "联系人：陈经理", "待受理")
            .unwrap();
        let second = app.create_work_order("b1", "s1", "再生灯常亮", "", "").unwrap();
        let id1 = first["orderId"].as_str().unwrap().to_string();
        let id2 = second["orderId"].as_str().unwrap().to_string();
        assert!(id1.starts_with('Q'), "工单号前缀不对：{id1}");
        assert_ne!(id1, id2);
        assert_eq!(second["status"], "待受理");
        assert_eq!(first["creationTime"].as_str().unwrap().len(), 10);
        let rows = app.work_orders("b1").unwrap();
        assert_eq!(rows.len(), 2);
        assert!(rows.iter().any(|r| r["orderId"] == id1 && r["processContent"] == "侧抽堵了"));
        assert_eq!(first["acceptedBy"], "");
        assert_eq!(first["repairer"], "");
        assert_eq!(first["service"], "");

        let updated = app
            .update_work_order(&id1, Some("孙工"), Some("周航"), Some("清灰并更换 DPF 滤芯"), Some("已完成"), true)
            .unwrap()
            .expect("工单应存在");
        assert_eq!(updated["acceptedBy"], "孙工");
        assert_eq!(updated["repairer"], "周航");
        assert_eq!(updated["service"], "清灰并更换 DPF 滤芯");
        assert_eq!(updated["status"], "已完成");
        assert_eq!(updated["completionTime"].as_str().unwrap().len(), 10);
        let rows = app.work_orders("b1").unwrap();
        let row = rows.iter().find(|r| r["orderId"] == id1).unwrap();
        assert_eq!(row["repairer"], "周航");
        assert_eq!(row["service"], "清灰并更换 DPF 滤芯");
        assert!(app.update_work_order("Q-missing", Some("孙工"), None, None, None, false).unwrap().is_none());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn seeds_part_numbering_catalog_and_persists_locked_part() {
        let dir = std::env::temp_dir().join(format!(
            "ma_appdb_parts_{}_{}",
            std::process::id(),
            crate::monitor::now_ms()
        ));
        let app = AppDb::open(dir.clone());
        app.ensure().unwrap();
        let added = app.seed_parts().unwrap();
        assert!(added >= 20);
        let all = app.parts();
        assert!(all.iter().any(|p| p.part_no == "EGP-BOX-DPF-01" && p.product == "EGP-BOX"));
        assert!(all.iter().any(|p| p.part_no == "EGP-CMN-NOX-01" && p.product == "*"));
        let box_parts = app.parts_for_model("EGP-BOX");
        assert_eq!(box_parts.len(), 16);
        assert!(box_parts.iter().all(|p| p.product == "EGP-BOX" || p.product == "*"));
        assert_eq!(box_parts[0].product, "EGP-BOX");
        let cands = app.candidates_for_model("EGP-U");
        let lock = partlock::lock(&cands, "EGP-U", "尿素喷嘴结晶");
        assert_eq!(lock["lockedPart"]["partNo"], "EGP-CMN-NOZ-01");
        let identity = json!({"account":"cust01","company":"东岭工程机械","verifiedBy":"session"});
        let wo = app
            .create_work_order_locked(
                "b-test",
                "s1",
                "尿素喷嘴结晶",
                "锁定零件：EGP-CMN-NOZ-01 尿素喷嘴",
                "待受理",
                "EGP-U",
                Some(&lock["lockedPart"]),
                lock["relatedParts"].as_array().unwrap(),
                &identity,
                "",
                "",
                "",
            )
            .unwrap();
        assert_eq!(wo["productSku"], "EGP-U");
        assert_eq!(wo["lockedPart"]["partNo"], "EGP-CMN-NOZ-01");
        assert_eq!(wo["identity"]["account"], "cust01");
        let rows = app.work_orders("b-test").unwrap();
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0]["productSku"], "EGP-U");
        assert_eq!(rows[0]["lockedPart"]["partNo"], "EGP-CMN-NOZ-01");
        assert_eq!(rows[0]["identity"]["company"], "东岭工程机械");
        assert_eq!(rows[0]["acceptedBy"], "");
        assert!(app.add_part(&Part {
            serial_number: "EGP-BAD-DPF-1".into(),
            name: "坏编号".into(),
            ..Default::default()
        }).is_err());
        let _ = std::fs::remove_dir_all(&dir);
    }
}

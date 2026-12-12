//! SQL 项目运行时：每个项目一个 SQLite 文件，DDL 由工作台维护。
//!
//! 约束（对 agent 写入同样生效）：
//! - 一次只执行一条语句（分号在引号内不算）；
//! - 禁止 ATTACH / DETACH / PRAGMA / VACUUM INTO / LOAD_EXTENSION，避免越出项目目录或读宿主；
//! - 每次执行（成功或失败）都写 `sql_audit`，供工作台审计。

use crate::{SqlProject, TableNote};
use rusqlite::types::ValueRef;
use rusqlite::Connection;
use serde::Serialize;
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::time::Instant;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QueryResult {
    pub kind: &'static str,
    pub columns: Vec<String>,
    pub rows: Vec<Vec<Value>>,
    pub changes: usize,
    pub ms: f64,
    pub at: String,
    pub sql: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ColumnInfo {
    pub name: String,
    pub kind: String,
    pub not_null: bool,
    pub pk: bool,
    pub purpose: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TableInfo {
    pub name: String,
    pub purpose: String,
    pub rows: i64,
    pub columns: Vec<ColumnInfo>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuditEntry {
    pub id: i64,
    pub at: String,
    pub actor: String,
    pub ok: bool,
    pub sql: String,
    pub changes: i64,
    pub error: String,
}

pub struct SqlEngine {
    dir: PathBuf,
}

impl SqlEngine {
    pub fn new(dir: impl Into<PathBuf>) -> SqlEngine {
        SqlEngine { dir: dir.into() }
    }

    pub fn dir(&self) -> &Path {
        &self.dir
    }

    fn safe_id(id: &str) -> String {
        id.chars()
            .map(|c| {
                if c.is_ascii_alphanumeric() || c == '_' || c == '-' {
                    c
                } else {
                    '_'
                }
            })
            .collect()
    }

    pub fn db_path(&self, project_id: &str) -> PathBuf {
        self.dir.join(format!("{}.db", Self::safe_id(project_id)))
    }

    /// 打开（必要时创建）项目库，应用 DDL 与审计表。
    pub fn ensure(&self, project: &SqlProject) -> Result<Connection, String> {
        std::fs::create_dir_all(&self.dir)
            .map_err(|e| format!("创建 SQL 目录 {} 失败：{e}", self.dir.display()))?;
        let path = self.db_path(&project.id);
        let conn =
            Connection::open(&path).map_err(|e| format!("打开 {} 失败：{e}", path.display()))?;
        if !project.ddl.trim().is_empty() {
            conn.execute_batch(&project.ddl)
                .map_err(|e| format!("应用 DDL 失败：{e}"))?;
        }
        conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS sql_audit (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                at TEXT NOT NULL,
                actor TEXT NOT NULL,
                ok INTEGER NOT NULL,
                sql TEXT NOT NULL,
                changes INTEGER NOT NULL DEFAULT 0,
                error TEXT NOT NULL DEFAULT ''
            );",
        )
        .map_err(|e| format!("创建审计表失败：{e}"))?;
        Ok(conn)
    }

    fn audit(conn: &Connection, actor: &str, ok: bool, sql: &str, changes: i64, error: &str) {
        let _ = conn.execute(
            "INSERT INTO sql_audit (at, actor, ok, sql, changes, error) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            rusqlite::params![crate::now_iso(), actor, ok as i64, sql, changes, error],
        );
    }

    /// 执行一条语句；SELECT/PRAGMA 类返回行，其余返回影响行数。
    pub fn execute(
        &self,
        project: &SqlProject,
        sql: &str,
        actor: &str,
    ) -> Result<QueryResult, String> {
        let statement = sql.trim();
        guard(statement)?;
        let started = Instant::now();
        let conn = self.ensure(project)?;

        let mut stmt = match conn.prepare(statement) {
            Ok(s) => s,
            Err(e) => {
                Self::audit(&conn, actor, false, statement, 0, &e.to_string());
                return Err(format!("SQL 语法错误：{e}"));
            }
        };

        if stmt.column_count() > 0 {
            let columns: Vec<String> = stmt.column_names().map(|s| s.to_string()).collect();
            let mut rows_out: Vec<Vec<Value>> = Vec::new();
            let mut rows = match stmt.query([]) {
                Ok(r) => r,
                Err(e) => {
                    Self::audit(&conn, actor, false, statement, 0, &e.to_string());
                    return Err(format!("查询失败：{e}"));
                }
            };
            loop {
                match rows.next() {
                    Ok(Some(row)) => {
                        let mut vals = Vec::with_capacity(columns.len());
                        for i in 0..columns.len() {
                            let v = row.get_ref(i).map_err(|e| e.to_string())?;
                            vals.push(match v {
                                ValueRef::Null => Value::Null,
                                ValueRef::Integer(n) => json!(n),
                                ValueRef::Real(f) => json!(f),
                                ValueRef::Text(t) => {
                                    json!(String::from_utf8_lossy(t).to_string())
                                }
                                ValueRef::Blob(b) => json!(format!("<blob {} 字节>", b.len())),
                            });
                        }
                        rows_out.push(vals);
                        if rows_out.len() >= 500 {
                            break; // 演示上限，避免把工作台拖死
                        }
                    }
                    Ok(None) => break,
                    Err(e) => {
                        Self::audit(&conn, actor, false, statement, 0, &e.to_string());
                        return Err(format!("读取结果失败：{e}"));
                    }
                }
            }
            drop(rows);
            drop(stmt);
            Self::audit(&conn, actor, true, statement, rows_out.len() as i64, "");
            return Ok(QueryResult {
                kind: "select",
                columns,
                rows: rows_out,
                changes: 0,
                ms: round_ms(started),
                at: crate::now_iso(),
                sql: statement.to_string(),
            });
        }
        drop(stmt);

        match conn.execute(statement, []) {
            Ok(changes) => {
                Self::audit(&conn, actor, true, statement, changes as i64, "");
                Ok(QueryResult {
                    kind: "write",
                    columns: vec![],
                    rows: vec![],
                    changes,
                    ms: round_ms(started),
                    at: crate::now_iso(),
                    sql: statement.to_string(),
                })
            }
            Err(e) => {
                Self::audit(&conn, actor, false, statement, 0, &e.to_string());
                Err(format!("执行失败：{e}"))
            }
        }
    }

    /// 删库重建（工作台上是一次明确的操作，不做自动迁移）。
    pub fn rebuild(&self, project: &SqlProject) -> Result<(), String> {
        let path = self.db_path(&project.id);
        for suffix in ["", "-wal", "-shm"] {
            let p = PathBuf::from(format!("{}{}", path.display(), suffix));
            if p.exists() {
                std::fs::remove_file(&p).map_err(|e| format!("删除 {} 失败：{e}", p.display()))?;
            }
        }
        self.ensure(project).map(|_| ())
    }

    pub fn schema(&self, project: &SqlProject) -> Result<Vec<TableInfo>, String> {
        let conn = self.ensure(project)?;
        let mut names: Vec<String> = Vec::new();
        {
            let mut stmt = conn
                .prepare(
                    "SELECT name FROM sqlite_master WHERE type='table' \
                     AND name NOT LIKE 'sqlite_%' AND name <> 'sql_audit' ORDER BY name",
                )
                .map_err(|e| e.to_string())?;
            let rows = stmt
                .query_map([], |r| r.get::<_, String>(0))
                .map_err(|e| e.to_string())?;
            for r in rows {
                names.push(r.map_err(|e| e.to_string())?);
            }
        }

        let mut out = Vec::new();
        for name in names {
            let note: Option<&TableNote> = project.tables.iter().find(|t| t.name == name);
            let mut columns = Vec::new();
            {
                let sql = format!("PRAGMA table_info(\"{}\")", name.replace('"', "\"\""));
                let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
                let mut rows = stmt.query([]).map_err(|e| e.to_string())?;
                while let Some(row) = rows.next().map_err(|e| e.to_string())? {
                    let cname: String = row.get(1).map_err(|e| e.to_string())?;
                    let ctype: String = row.get(2).unwrap_or_default();
                    let notnull: i64 = row.get(3).unwrap_or(0);
                    let pk: i64 = row.get(5).unwrap_or(0);
                    let purpose = note
                        .and_then(|n| n.columns.iter().find(|c| c.name == cname))
                        .map(|c| c.purpose.clone())
                        .unwrap_or_default();
                    columns.push(ColumnInfo {
                        name: cname,
                        kind: ctype,
                        not_null: notnull != 0,
                        pk: pk != 0,
                        purpose,
                    });
                }
            }
            let rows_count: i64 = conn
                .query_row(
                    &format!("SELECT COUNT(*) FROM \"{}\"", name.replace('"', "\"\"")),
                    [],
                    |r| r.get(0),
                )
                .unwrap_or(0);
            out.push(TableInfo {
                name: name.clone(),
                purpose: note.map(|n| n.purpose.clone()).unwrap_or_default(),
                rows: rows_count,
                columns,
            });
        }
        Ok(out)
    }

    pub fn audit_log(&self, project: &SqlProject, limit: usize) -> Result<Vec<AuditEntry>, String> {
        let conn = self.ensure(project)?;
        let mut stmt = conn
            .prepare(
                "SELECT id, at, actor, ok, sql, changes, error FROM sql_audit ORDER BY id DESC LIMIT ?1",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([limit as i64], |r| {
                Ok(AuditEntry {
                    id: r.get(0)?,
                    at: r.get(1)?,
                    actor: r.get(2)?,
                    ok: r.get::<_, i64>(3)? != 0,
                    sql: r.get(4)?,
                    changes: r.get(5)?,
                    error: r.get(6)?,
                })
            })
            .map_err(|e| e.to_string())?;
        let mut out = Vec::new();
        for r in rows {
            out.push(r.map_err(|e| e.to_string())?);
        }
        Ok(out)
    }

}

fn round_ms(started: Instant) -> f64 {
    (started.elapsed().as_secs_f64() * 1000.0 * 100.0).round() / 100.0
}

/// 单条语句 + 危险关键字拦截。
pub fn guard(sql: &str) -> Result<(), String> {
    let trimmed = sql.trim().trim_end_matches(';').trim();
    if trimmed.is_empty() {
        return Err("SQL 不能为空".into());
    }
    let upper = trimmed.to_ascii_uppercase();
    for banned in [
        "ATTACH ",
        "DETACH ",
        "PRAGMA ",
        "VACUUM INTO",
        "LOAD_EXTENSION",
        "WRITABLE_SCHEMA",
        "SQLITE_MASTER",
    ] {
        if upper.contains(banned) {
            return Err(format!("出于安全考虑，禁止在项目库中执行 {banned}"));
        }
    }
    let mut quote: Option<char> = None;
    let mut chars = trimmed.chars().peekable();
    while let Some(c) = chars.next() {
        match quote {
            Some(q) => {
                if c == q {
                    // SQL 里 '' / "" 是转义；跳过重复引号
                    if chars.peek() == Some(&q) {
                        chars.next();
                    } else {
                        quote = None;
                    }
                }
            }
            None => match c {
                '\'' | '"' | '`' => quote = Some(c),
                '[' => quote = Some(']'),
                ';' => return Err("一次只能执行一条语句".into()),
                '-' if chars.peek() == Some(&'-') => {
                    // 行注释：吃掉到行尾
                    for n in chars.by_ref() {
                        if n == '\n' {
                            break;
                        }
                    }
                }
                '/' if chars.peek() == Some(&'*') => {
                    chars.next();
                    let mut prev = '\0';
                    for n in chars.by_ref() {
                        if prev == '*' && n == '/' {
                            break;
                        }
                        prev = n;
                    }
                }
                _ => {}
            },
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn project() -> SqlProject {
        SqlProject {
            id: "sp_test".into(),
            name: "测试库".into(),
            purpose: "单测".into(),
            dialect: "sqlite".into(),
            ddl: "CREATE TABLE IF NOT EXISTS t (id INTEGER PRIMARY KEY, name TEXT);".into(),
            notes: String::new(),
            tables: vec![],
            updated_at: 0,
        }
    }

    fn engine(tag: &str) -> SqlEngine {
        let dir = std::env::temp_dir().join(format!("ma-sql-test-{}-{tag}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        SqlEngine::new(dir)
    }

    #[test]
    fn guard_blocks_dangerous_or_multi_statements() {
        assert!(guard("SELECT 1").is_ok());
        assert!(guard("SELECT ';' AS x;").is_ok());
        assert!(guard("SELECT 1; SELECT 2").is_err());
        assert!(guard("ATTACH DATABASE 'x' AS y").is_err());
        assert!(guard("PRAGMA writable_schema=1").is_err());
        assert!(guard("  ").is_err());
    }

    #[test]
    fn executes_ddl_writes_and_reads_with_audit() {
        let e = engine("rw");
        let p = project();
        e.execute(&p, "INSERT INTO t (name) VALUES ('客服')", "cs")
            .unwrap();
        let r = e.execute(&p, "SELECT id, name FROM t", "cs").unwrap();
        assert_eq!(r.kind, "select");
        assert_eq!(r.columns, vec!["id", "name"]);
        assert_eq!(r.rows.len(), 1);
        assert_eq!(r.rows[0][1], "客服");
        let audit = e.audit_log(&p, 10).unwrap();
        assert!(audit.len() >= 2);
        assert!(audit.iter().all(|a| a.ok));
        let schema = e.schema(&p).unwrap();
        assert_eq!(schema[0].name, "t");
        assert_eq!(schema[0].columns.len(), 2);
        assert_eq!(schema[0].rows, 1);
    }

    #[test]
    fn failed_sql_is_audited_and_reported() {
        let e = engine("fail");
        let p = project();
        let err = e
            .execute(&p, "INSERT INTO nope VALUES (1)", "cs")
            .unwrap_err();
        assert!(
            err.contains("no such table") || err.contains("执行失败"),
            "{err}"
        );
        let audit = e.audit_log(&p, 10).unwrap();
        assert!(!audit[0].ok);
        assert!(audit[0].error.contains("nope"));
    }

    #[test]
    fn rebuild_drops_rows() {
        let e = engine("rebuild");
        let p = project();
        e.execute(&p, "INSERT INTO t (name) VALUES ('x')", "cs")
            .unwrap();
        e.rebuild(&p).unwrap();
        let r = e.execute(&p, "SELECT COUNT(*) FROM t", "cs").unwrap();
        assert_eq!(r.rows[0][0], 0);
    }
}

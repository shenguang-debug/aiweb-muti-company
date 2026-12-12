//! 表结构编辑：加表、加列、改列（SQLite 用重建表实现改类型 / 主键）、删列、删表。
//!
//! 工作台只发「意图」（JSON），SQL 在这里拼，标识符统一加引号转义，类型走白名单。
//! 每次改完都从 `sqlite_master` 重新生成 DDL，保证「重建数据库」还能得到同样的结构。

use crate::sql::SqlEngine;
use crate::{now_ms, ColumnNote, SqlProject, TableNote};
use rusqlite::Connection;
use serde::Deserialize;

const TYPES: &[&str] = &[
    "INTEGER",
    "TEXT",
    "REAL",
    "BLOB",
    "NUMERIC",
    "BOOLEAN",
    "DATE",
    "DATETIME",
    "TIMESTAMP",
    "JSON",
];

#[derive(Deserialize, Debug, Clone, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct ColumnInput {
    pub name: String,
    pub kind: String,
    pub not_null: bool,
    pub pk: bool,
    pub purpose: String,
}

#[derive(Deserialize, Debug)]
#[serde(tag = "action", rename_all = "snake_case")]
pub enum SchemaAction {
    AddTable {
        table: String,
        columns: Vec<ColumnInput>,
        #[serde(default)]
        purpose: String,
    },
    AddColumn {
        table: String,
        column: ColumnInput,
    },
    AlterColumn {
        table: String,
        column: String,
        new: ColumnInput,
    },
    DropColumn {
        table: String,
        column: String,
    },
    DropTable {
        table: String,
    },
}

fn quote_ident(name: &str) -> Result<String, String> {
    let t = name.trim();
    if t.is_empty() {
        return Err("名称不能为空".into());
    }
    if t.chars().count() > 64 {
        return Err("名称最长 64 个字符".into());
    }
    if t.chars().any(|c| c.is_control()) {
        return Err("名称里不能有控制字符".into());
    }
    Ok(format!("\"{}\"", t.replace('"', "\"\"")))
}

fn type_sql(kind: &str) -> Result<String, String> {
    let k = kind.trim().to_ascii_uppercase();
    if TYPES.contains(&k.as_str()) {
        Ok(k)
    } else {
        Err(format!("不支持的类型「{kind}」，请从预选里选"))
    }
}

fn column_sql(col: &ColumnInput, allow_pk: bool) -> Result<String, String> {
    let ident = quote_ident(&col.name)?;
    let kind = type_sql(&col.kind)?;
    let mut out = format!("{ident} {kind}");
    if col.pk {
        if !allow_pk {
            return Err("已有表不能新增主键列；请在新建表时设置主键".into());
        }
        if kind == "INTEGER" {
            out.push_str(" PRIMARY KEY AUTOINCREMENT");
        } else {
            out.push_str(" PRIMARY KEY");
        }
    }
    if col.not_null {
        out.push_str(" NOT NULL");
    }
    Ok(out)
}

fn table_exists(conn: &Connection, table: &str) -> Result<bool, String> {
    let n: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name=?1",
            rusqlite::params![table],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    Ok(n > 0)
}

fn note_mut<'a>(project: &'a mut SqlProject, table: &str) -> &'a mut TableNote {
    if let Some(i) = project.tables.iter().position(|t| t.name == table) {
        return &mut project.tables[i];
    }
    project.tables.push(TableNote {
        name: table.to_string(),
        purpose: String::new(),
        columns: vec![],
    });
    project.tables.last_mut().expect("刚 push")
}

/// 从 live schema 重新生成 DDL（表 + 索引，跳过 sql_audit 与 sqlite_*）。
pub fn canonical_ddl(conn: &Connection) -> Result<String, String> {
    let mut stmt = conn
        .prepare(
            "SELECT sql FROM sqlite_master \
             WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' AND name <> 'sql_audit' \
             AND type IN ('table','index') \
             ORDER BY CASE type WHEN 'table' THEN 0 ELSE 1 END, name",
        )
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |r| r.get::<_, String>(0))
        .map_err(|e| e.to_string())?;
    let mut parts = Vec::new();
    for r in rows {
        parts.push(r.map_err(|e| e.to_string())?);
    }
    if parts.is_empty() {
        return Ok(String::new());
    }
    // sqlite_master 里的 SQL 没有 IF NOT EXISTS；DDL 会在每次打开时重放，必须补上
    let parts: Vec<String> = parts.iter().map(|sql| add_if_not_exists(sql)).collect();
    Ok(format!("{};\n", parts.join(";\n\n")))
}

fn add_if_not_exists(sql: &str) -> String {
    let trimmed = sql.trim();
    let upper = trimmed.to_ascii_uppercase();
    let lower = trimmed.to_string();
    if upper.starts_with("CREATE TABLE ") {
        return format!(
            "CREATE TABLE IF NOT EXISTS {}",
            &trimmed["CREATE TABLE ".len()..]
        );
    }
    if upper.starts_with("CREATE UNIQUE INDEX ") {
        return format!(
            "CREATE UNIQUE INDEX IF NOT EXISTS {}",
            &trimmed["CREATE UNIQUE INDEX ".len()..]
        );
    }
    if upper.starts_with("CREATE INDEX ") {
        return format!(
            "CREATE INDEX IF NOT EXISTS {}",
            &trimmed["CREATE INDEX ".len()..]
        );
    }
    lower
}

struct PragmaCol {
    name: String,
    kind: String,
    not_null: bool,
    pk: bool,
    default: Option<String>,
}

fn pragma_columns(conn: &Connection, table: &str) -> Result<Vec<PragmaCol>, String> {
    let sql = format!("PRAGMA table_info({})", quote_ident(table)?);
    let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
    let mut rows = stmt.query([]).map_err(|e| e.to_string())?;
    let mut out = Vec::new();
    while let Some(row) = rows.next().map_err(|e| e.to_string())? {
        out.push(PragmaCol {
            name: row.get(1).map_err(|e| e.to_string())?,
            kind: row.get::<_, String>(2).unwrap_or_default(),
            not_null: row.get::<_, i64>(3).unwrap_or(0) != 0,
            pk: row.get::<_, i64>(5).unwrap_or(0) != 0,
            default: row.get(4).ok(),
        });
    }
    Ok(out)
}

/// SQLite 不能直接改列类型/主键：建新表 → 复制 → 换名。
fn rebuild_table(
    conn: &Connection,
    project: &mut SqlProject,
    table: &str,
    old_name: &str,
    new: &ColumnInput,
) -> Result<(), String> {
    let cols = pragma_columns(conn, table)?;
    if !cols.iter().any(|c| c.name == old_name) {
        return Err(format!("表 {table} 没有列 {old_name}"));
    }
    let new_kind = type_sql(&new.kind)?;
    let new_name = new.name.trim().to_string();
    if new_name.is_empty() {
        return Err("新列名不能为空".into());
    }

    // 新列定义：其余列保持原样，目标列用新定义
    let mut defs: Vec<String> = Vec::new();
    let mut copy_src: Vec<String> = Vec::new();
    let mut copy_dst: Vec<String> = Vec::new();
    if new.pk && cols.iter().any(|c| c.pk && c.name != old_name) {
        return Err("一张表只支持单列主键；请先取消其它列的主键".into());
    }

    for c in &cols {
        let (name, kind, not_null, pk, default) = if c.name == old_name {
            (
                new_name.clone(),
                new_kind.clone(),
                new.not_null,
                new.pk,
                if new_kind.eq_ignore_ascii_case(&c.kind) {
                    c.default.clone()
                } else {
                    None
                },
            )
        } else {
            (
                c.name.clone(),
                type_sql(&c.kind).unwrap_or(c.kind.clone()),
                c.not_null,
                c.pk,
                c.default.clone(),
            )
        };
        let ident = quote_ident(&name)?;
        let mut d = format!("{ident} {kind}");
        if pk {
            d.push_str(if kind.eq_ignore_ascii_case("INTEGER") {
                " PRIMARY KEY AUTOINCREMENT"
            } else {
                " PRIMARY KEY"
            });
        }
        if not_null {
            d.push_str(" NOT NULL");
        }
        if let Some(expr) = &default {
            d.push_str(&format!(" DEFAULT {expr}"));
        }
        defs.push(d);

        copy_dst.push(ident);
        copy_src.push(quote_ident(&c.name)?);
    }

    let tmp = format!("__ma_rebuild_{}", table.replace(['"', ' ', '.'], "_"));
    let tmp_q = quote_ident(&tmp)?;
    let table_q = quote_ident(table)?;
    let sql = format!(
        "BEGIN;\nDROP TABLE IF EXISTS {tmp_q};\nCREATE TABLE {tmp_q} ({});\nINSERT INTO {tmp_q} ({}) SELECT {} FROM {table_q};\nDROP TABLE {table_q};\nALTER TABLE {tmp_q} RENAME TO {table_q};\nCOMMIT;",
        defs.join(",\n  "),
        copy_dst.join(", "),
        copy_src.join(", ")
    );
    conn.execute_batch(&sql)
        .map_err(|e| format!("重建表失败（会回滚）：{e}"))?;

    let note = note_mut(project, table);
    if let Some(col) = note.columns.iter_mut().find(|c| c.name == old_name) {
        col.name = new_name.clone();
    } else {
        note.columns.push(ColumnNote {
            name: new_name.clone(),
            purpose: new.purpose.clone(),
        });
    }
    if let Some(col) = note.columns.iter_mut().find(|c| c.name == new_name) {
        col.purpose = new.purpose.clone();
    }
    Ok(())
}

/// 执行一条结构变更，并同步 DDL 与字段说明。
pub fn apply(
    engine: &SqlEngine,
    project: &mut SqlProject,
    action: &SchemaAction,
) -> Result<(), String> {
    let conn = engine.ensure(project)?;
    match action {
        SchemaAction::AddTable {
            table,
            columns,
            purpose,
        } => {
            if columns.is_empty() {
                return Err("新表至少要有一列".into());
            }
            if table_exists(&conn, table)? {
                return Err(format!("表 {table} 已存在"));
            }
            let pk_count = columns.iter().filter(|c| c.pk).count();
            if pk_count > 1 {
                return Err("一张表只支持单列主键".into());
            }
            let defs: Vec<String> = columns
                .iter()
                .map(|c| column_sql(c, true))
                .collect::<Result<_, _>>()?;
            let sql = format!(
                "CREATE TABLE {} (\n  {}\n);",
                quote_ident(table)?,
                defs.join(",\n  ")
            );
            conn.execute_batch(&sql)
                .map_err(|e| format!("建表失败：{e}"))?;

            project.tables.retain(|t| t.name != *table);
            project.tables.push(TableNote {
                name: table.trim().to_string(),
                purpose: purpose.trim().to_string(),
                columns: columns
                    .iter()
                    .map(|c| ColumnNote {
                        name: c.name.trim().to_string(),
                        purpose: c.purpose.trim().to_string(),
                    })
                    .collect(),
            });
        }

        SchemaAction::AddColumn { table, column } => {
            if !table_exists(&conn, table)? {
                return Err(format!("没有表 {table}"));
            }
            let sql = format!(
                "ALTER TABLE {} ADD COLUMN {};",
                quote_ident(table)?,
                column_sql(column, false)?
            );
            conn.execute_batch(&sql)
                .map_err(|e| format!("加列失败：{e}"))?;
            note_mut(project, table).columns.push(ColumnNote {
                name: column.name.trim().to_string(),
                purpose: column.purpose.trim().to_string(),
            });
        }

        SchemaAction::AlterColumn { table, column, new } => {
            if !table_exists(&conn, table)? {
                return Err(format!("没有表 {table}"));
            }
            rebuild_table(&conn, project, table, column, new)?;
        }

        SchemaAction::DropColumn { table, column } => {
            if !table_exists(&conn, table)? {
                return Err(format!("没有表 {table}"));
            }
            let sql = format!(
                "ALTER TABLE {} DROP COLUMN {};",
                quote_ident(table)?,
                quote_ident(column)?
            );
            conn.execute_batch(&sql)
                .map_err(|e| format!("删列失败（主键/索引列不能删）：{e}"))?;
            if let Some(note) = project.tables.iter_mut().find(|t| t.name == *table) {
                note.columns.retain(|c| c.name != *column);
            }
        }

        SchemaAction::DropTable { table } => {
            if !table_exists(&conn, table)? {
                return Err(format!("没有表 {table}"));
            }
            conn.execute_batch(&format!("DROP TABLE {};", quote_ident(table)?))
                .map_err(|e| format!("删表失败：{e}"))?;
            project.tables.retain(|t| t.name != *table);
        }
    }

    project.ddl = canonical_ddl(&conn)?;
    project.updated_at = now_ms();
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::SqlEngine;

    fn setup(tag: &str) -> (SqlEngine, SqlProject) {
        let dir = std::env::temp_dir().join(format!("ma-schema-{}-{tag}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let engine = SqlEngine::new(dir);
        let project = SqlProject {
            id: format!("sp_{tag}"),
            name: "结构测试".into(),
            purpose: String::new(),
            dialect: "sqlite".into(),
            ddl: "CREATE TABLE IF NOT EXISTS t (id INTEGER PRIMARY KEY, name TEXT);".into(),
            notes: String::new(),
            tables: vec![],
            updated_at: 0,
        };
        (engine, project)
    }

    fn col(name: &str, kind: &str, pk: bool, not_null: bool) -> ColumnInput {
        ColumnInput {
            name: name.into(),
            kind: kind.into(),
            not_null,
            pk,
            purpose: String::new(),
        }
    }

    #[test]
    fn add_table_and_column_then_regenerate_ddl() {
        let (e, mut p) = setup("add");
        apply(
            &e,
            &mut p,
            &SchemaAction::AddTable {
                table: "events".into(),
                columns: vec![
                    col("id", "INTEGER", true, true),
                    col("body", "TEXT", false, true),
                ],
                purpose: "事件表".into(),
            },
        )
        .unwrap();
        assert!(p.ddl.contains("events"), "{}", p.ddl);
        assert_eq!(p.tables[0].name, "events");
        assert_eq!(p.tables[0].purpose, "事件表");

        apply(
            &e,
            &mut p,
            &SchemaAction::AddColumn {
                table: "events".into(),
                column: ColumnInput {
                    name: "tag".into(),
                    kind: "TEXT".into(),
                    not_null: false,
                    pk: false,
                    purpose: "标签".into(),
                },
            },
        )
        .unwrap();
        assert!(p.ddl.contains("\"tag\" TEXT"));
        let schema = e.schema(&p).unwrap();
        let events = schema.iter().find(|t| t.name == "events").unwrap();
        assert!(events.columns.iter().any(|c| c.name == "tag"));
    }

    #[test]
    fn alter_column_rebuilds_and_keeps_rows() {
        let (e, mut p) = setup("alter");
        e.execute(&p, "INSERT INTO t (id, name) VALUES (1, 'abc')", "test")
            .unwrap();
        apply(
            &e,
            &mut p,
            &SchemaAction::AlterColumn {
                table: "t".into(),
                column: "name".into(),
                new: ColumnInput {
                    name: "title".into(),
                    kind: "TEXT".into(),
                    not_null: true,
                    pk: false,
                    purpose: "标题".into(),
                },
            },
        )
        .unwrap();
        let r = e.execute(&p, "SELECT id, title FROM t", "test").unwrap();
        assert_eq!(r.rows[0][1], "abc");
        assert!(p.ddl.contains("\"title\" TEXT NOT NULL"));
    }

    #[test]
    fn drop_column_and_table_update_notes_and_ddl() {
        let (e, mut p) = setup("drop");
        apply(
            &e,
            &mut p,
            &SchemaAction::DropColumn {
                table: "t".into(),
                column: "name".into(),
            },
        )
        .unwrap();
        assert!(!p.ddl.contains("name TEXT"));
        apply(&e, &mut p, &SchemaAction::DropTable { table: "t".into() }).unwrap();
        assert!(!p.ddl.contains("CREATE TABLE t"));
        assert!(p.tables.is_empty());
    }

    #[test]
    fn rejects_bad_identifiers_and_unknown_types() {
        let (e, mut p) = setup("bad");
        let err = apply(
            &e,
            &mut p,
            &SchemaAction::AddTable {
                table: "x".into(),
                columns: vec![col("a", "DROP TABLE", false, false)],
                purpose: String::new(),
            },
        )
        .unwrap_err();
        assert!(err.contains("不支持的类型"));
        let err = apply(
            &e,
            &mut p,
            &SchemaAction::AddTable {
                table: "".into(),
                columns: vec![col("a", "TEXT", false, false)],
                purpose: String::new(),
            },
        )
        .unwrap_err();
        assert!(err.contains("名称不能为空"));
    }
}

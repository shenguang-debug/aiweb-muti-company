# ADR-0002 SQLite 驱动

状态：已采用，仅限本机演示。

使用 Node.js 自带的 `node:sqlite`。每个连接执行 `PRAGMA foreign_keys = ON`。不安装第三方数据库驱动。

长 SQL 仍是 PostgreSQL 风格的参考，不在 SQLite 里执行。

# module: studio

AI Agent 工作台的后端：配置文档 + 运行器 + SQL 引擎。

## 文件

- `src/lib.rs` — 类型（`Studio` / `AgentSpec` / `Rule` / `Skill` / `Workflow` / `Step` / `SqlProject` / `RunRecord`）、
  `StudioStore`（读写 `var/studio.json`、CRUD、落盘）、种子数据（5 个部门 + 2 条工作流 + 1 个 SQL 项目）、
  `run_workflow`（顺序执行 / 审批暂停 / SQL 写入 / 运行记录）。
- `src/sql.rs` — `SqlEngine`：每个项目一个 SQLite 文件（`var/sql/<id>.db`）、DDL 应用、单语句执行、
  表结构 introspection、审计表 `sql_audit`、重建、危险语句拦截。
- `src/schema.rs` — 结构编辑：`SchemaAction`（加表/加列/改列/删列/删表）、类型白名单、标识符转义、
  改类型时重建表并保留数据、从 live schema 反推 DDL。

## 保存位置

```
kernel/var/studio.json        工作台文档（Agent / 规则 / 技能 / 工作流 / SQL 项目 / 运行记录）
kernel/var/sql/<项目 id>.db   每个 SQL 项目一个库（含 sql_audit）
```

## 运行语义

- 步骤按顺序执行；`enabled=false` 的步骤跳过。
- `approval`（或 `kind=approval`）→ 记录 `waiting`，整次运行 `paused`，**不执行后续步骤**。
- `kind=sql` → 用该步骤的 `agentId` 作为 actor 执行 SQL；`{{run_id}} {{at}} {{order_id}} {{customer}} {{amount}} {{workflow_name}}` 会被替换；
  失败则整次运行 `failed`，错误写进运行记录与 `sql_audit`。
- 运行结束若用过某个项目，会往 `agent_runs` 写一行（`INSERT OR REPLACE`，失败不影响主流程）。
- 运行记录最多保留 100 条。

## SQL 安全

单条语句；ASCII 大小写无关地拒绝 `ATTACH / DETACH / PRAGMA / VACUUM INTO / LOAD_EXTENSION / WRITABLE_SCHEMA / SQLITE_MASTER`；
项目 id 只保留 `[A-Za-z0-9_-]`，库文件固定落在 `var/sql/`，不跟随用户路径。

## 验证

`cargo test -p ma-studio`（13 个测试）：种子结构、Agent CRUD、自检工作流写入并审计、
审批工作流暂停且已写入快照、SQL 项目 CRUD + DDL 应用、危险语句拦截、失败审计、重建清空；
结构编辑：加表/加列、改列并保留数据、删列删表、非法类型与空标识符被拒。

# kernel · 多智能体内核（Rust + C11）

原网页里的规则引擎（`brain.ts`、`store.ts`、`flow.ts`、`rules.ts`、`types.ts`）在这里重写为 Rust，
最热的文本处理下沉到 C11。目标不是「能跑个 demo」，而是**同一套判定、可测、可基准、可托管网页**。

## 目录

```
kernel/
├─ Cargo.toml                 workspace（7 个模块 crate）
├─ rust-toolchain.toml        stable + rustfmt + clippy
├─ modules/
│  ├─ model/                  类型口径、真实参数、花名册、格式化
│  ├─ accel/                  C11 加速层 + FFI + 参考实现
│  │  ├─ csrc/accel.c
│  │  ├─ include/accel.h
│  │  ├─ build.rs             cc 编译；没有 C 编译器就构建失败（不静默降级）
│  │  └─ src/{lib,fallback}.rs
│  ├─ flow/                   六环节状态机
│  ├─ brain/                  五部门规则（100 个关键词 / 22 组）
│  ├─ state/                  订单·审批·消息·门户；seed.json
│  ├─ studio/                 工作台：Agent/规则/技能/工作流 + SQLite 运行器 + 结构编辑
│  ├─ api/                    /api/v1 信封
│  └─ server/                 HTTP + 静态托管 + /studio/ + CLI
└─ bin/multi-agents-kernel.exe  预编译 Windows 可执行（release）
```

## 构建与测试

```bash
cargo test                 # 76 tests
cargo build --release
cargo run --release --bin ma-server -- selftest
```

要求：Rust ≥ 1.75；C 编译器（MSVC 2019/2022 或 gcc/clang）。
Windows 上 `cc` 会通过 vswhere 找到 VS 的 `cl.exe`；找不到就会报错并指明编译器名字。

> **Windows 桌面目录的坑**：Defender 可能拦住 `target\release` 下新生成的构建脚本，
> 报 `拒绝访问 (os error 5)`。此时加 `--target-dir D:\build\multi-agents`。
> debug 构建（`cargo test`）不受影响。`bin/` 里的 exe 即用这种方式编出来的。

依赖只有 `serde`、`serde_json`、`cc`——没有 Web 框架、没有异步运行时。

## 命令

```bash
ma-server serve [--port 4316] [--bind 127.0.0.1:4316] [--web ../apps/web/dist] [--studio ../studio]
                [--var var] [--state var/state.json]
ma-server chat --agent cs "矿卡 10L，40 套怎么选？"
ma-server bench [--iters 2000]
ma-server selftest
```

- `serve` 默认只监听本机；不带 `--state` 时状态只在内存里，重启回到种子。
- 工作台文档与 SQL 库固定落盘在 `--var`（默认 `var/`）：`studio.json` + `sql/<id>.db`。
- `chat` 不启服务，直接走 `ma-api`，打印回复、交接、标注与耗时。
- `bench` 用同一份 100 个关键词、11 条真实语料，对拍 C 与朴素 Rust。
- `selftest` 覆盖：种子规模、选型、价格转财务、推进挂审批、审批放行、C 对拍、网页目录。

## 测试矩阵

| crate | 数量 | 覆盖 |
|---|---|---|
| `ma-model` | 6 | 花名册导出、金额格式、重试退避、ID 形状、ISO 时间、状态表 |
| `ma-accel` | 7 | C 与参考实现全语料对拍、大小写折叠、>64 位掩码、订单号、UTF-8 计数 |
| `ma-flow` | 5 | 六环节、越界、审批类型（id/名称）、进度取整、标签 |
| `ma-brain` | 8 | 选型四档、客服转交、财务核价卡、采购/制造/交付、门户售前售后、token、位图容量 |
| `ma-state` | 12 | 种子、登录、落盘回读、推进（有/无审批）、never 拦截、通过/驳回、建单、完单、统计 |
| `ma-studio` | 13 | 工作台种子、Agent CRUD、自检工作流写库、审批暂停、SQL 项目 CRUD/DDL、危险语句、失败审计、重建；结构编辑（加表/加列/改类型保留数据/删列删表/类型白名单） |
| `ma-api` | 7 | 404/401/422/200/202、信封字段、按负责人过滤、交接落事件、机制表 |
| `ma-server` | 18 | 静态 index、健康检查、Bearer chat、路径穿越、路由级推进/审批/建单/门户、工作台文档/改名/SQL 执行/运行/结构编辑、Socket 级 3 例 |

## 数据再生成

`modules/state/data/seed.json` 与 `modules/model/data/agents.json` 是网页工程的导出快照。
重生成步骤见 `../docs/ARCHITECTURE.md` 的「数据同源」。不要在 Rust 里手抄业务数据。

## 设计约束

- **C 只有一个实现**：`csrc/accel.c` 是生产路径；`src/fallback.rs` 只用于对拍与基准。
- **位图容量 128**：关键词去重后 100 个，超过会在构建 Rulebook 时 panic（宁可炸也不要静默漏判）。
- **不伪造**：延迟真测；`usage` 用 C 计码点；没有随机数，`uid` 可复现。
- **只读网页**：内核不写 `web/` 任何文件。

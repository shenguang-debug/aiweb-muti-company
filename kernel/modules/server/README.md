# module: server

可执行程序：把网页原样托管出去，同时挂上内核接口。

- `http.rs` — 请求解析（64 KiB 头上限、4 MiB 体上限）、响应写出、百分号解码。
- `web.rs` — 静态托管：MIME 表、目录补 `index.html`、拒绝 `..`、命中后 `canonicalize()` 再确认；无扩展名未知路径回首页兜底。
- `routes.rs` — `/api/v1/*` 路由：health、agents、mechanisms、flow、stats、state、orders（含 advance）、approvals（含 decide）、portal、agent 三接口。
- `lib.rs` — `Config`、`Ctx`（`Mutex<Store>`）、`serve` / `serve_listener` / `handle_stream`。
- `bench.rs` — C 与朴素 Rust 的实测基准。
- `main.rs` — CLI：`serve` / `chat` / `bench` / `selftest`。

安全：默认只绑 `127.0.0.1`；静态只允许 GET/HEAD；每个连接一个线程、读完即关。

验证：`cargo test -p ma-server`（13 个测试，含真实 Socket 上的静态页、健康检查、Bearer chat、路径穿越）。

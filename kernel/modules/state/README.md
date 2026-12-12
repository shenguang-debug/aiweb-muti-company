# module: state

状态内核：一份 `AppState` 的读写与业务动作，对应网页 `src/lib/store.ts`。

- `seed::fresh()` — 深拷贝演示种子（从 `data/seed.json` 反序列化，8 单 / 5 审批 / 10 条 A2A / 5 个会话 / 1 个门户线程）。
- `Store` — 内存容器 + 可选 JSON 落盘（`Store::open(path)`、`save`、`persist`、`reset`）。
- `login(role, id, password)` — 演示账号校验（emp01… / cust01…，口令 123456）。
- `ops::advance(order_id, by)` — 推进；下一环要审批则生成 `AP-xxxx`；有待审批 / `never` 档位时拒绝。
- `ops::decide(id, approved|rejected, by, note)` — 审批；通过后按 `stageId` 推进。
- `ops::advance_to`、`ops::set_status`、`ops::create` — 直接落环、改状态、建单（建单会生成 A2A `order.draft`）。
- `ops::portal_thread` / `ensure_greeting` — 门户会话。
- `stats::{counts, pending, open_orders, month_delivered}` — 与网页统计同口径。

验证：`cargo test -p ma-state`（12 个测试，含落盘回读、审批阻断、驳回不动单、完单收尾）。

# module: model

领域模型与口径，**没有业务判断，也没有副作用**。

- `src/lib.rs`：`Order` / `Approval` / `FlowStage` / `Message` / `PortalMessage` / `AppState` 等类型（serde camelCase，与网页 JSON 完全兼容）；
  状态表 `STATUSES`、`status_meta`；权限档位 `PermissionMode`、`Policy`；`LIMITS` / `RETRY` / `ALLOW_SCOPE_NOTE` / `retry_delay_ms` / `should_retry_status`；
  `money` / `number` / `id_now` / `uid` / `iso8601` / `civil_from_days`；花名册 `agents()` / `agent_by_id()` / `person()` / `products()`。
- `data/agents.json`：从网页 `src/data/{agents,flow,catalog,rules}.ts` 导出的花名册、流程、产品、模块与参数文案。

对外 API 例子：

```rust
use ma_model::{agents, money, id_now, status_meta, OrderStatus};
assert_eq!(agents().len(), 5);
assert_eq!(money(1_284_000), "¥1,284,000");
assert_eq!(status_meta(OrderStatus::Making).name, "制造中");
assert_eq!(id_now("P").len(), 15); // P + YYYYMMDDhhmmss（UTC+8）
```

验证：`cargo test -p ma-model`（6 个测试）。

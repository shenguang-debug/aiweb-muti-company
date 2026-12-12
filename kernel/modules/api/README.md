# module: api

接口口径，与网页 `apiResponse()` 一致：

```
POST /api/v1/agents/{id}/chat      {"message": "..."}
GET  /api/v1/agents/{id}/orders
POST /api/v1/agents/{id}/handoff   {"to","topic","order_id","summary"}
Authorization: Bearer <部门 token>
```

- 未知部门 → 404 `agent_not_found`；token 不符 → 401（带 `expect`）；空消息 → 422（带 `field`）。
- chat 信封：`object / agent / model / request_id / at / latency_ms / reply{text,chips,handoff,order_id,card} / usage{input_tokens,output_tokens}`。
- orders：只返回 `owner == agent` 的单，带 stage 名与 ISO 到期时间。
- handoff：写一条 A2A 事件（`202 accepted`，`next` 指向目标部门订单接口）。
- `agents_index()` / `agent_detail(id)` / `mechanisms()` 供文档页与健康检查使用。

延迟是 `Instant` 真测（网页版为了演示网络加了固定 18 ms，这里不伪造）。
`usage` 用 C 计码点，不是 UTF-16 长度。

验证：`cargo test -p ma-api`（7 个测试，覆盖 401/404/422/200/202 与信封字段）。

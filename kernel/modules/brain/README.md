# module: brain

部门应答内核：把网页 `src/lib/brain.ts` 的规则按部门逐条移植，关键词扫描改用 C 加速层。

- 22 个关键词组、去重后 **100 个模式**，一条消息只扫一遍 → 128 位掩码，之后 `has(group)` 是位运算。
- `selection(text)` — 选型四档顺序与网页一致：非道路/农机/高粉尘 → 箱式；轻卡/城市 → 直筒；10L/重卡/矿运 → U 型；8L/空间紧 → U 型。
- `agent_reply(state, agent_id, text)` — cs / finance / procurement / manufacturing / delivery 五套规则，
  返回 `text + chips + card + handoff + order_id`；价格转财务（`quote.request`）、故障转交付（`service.request`）。
- `portal_reply(state, session, channel, text)` — 门户售前/售后两套口径；订单号必须属于当前客户。
- `api_token(id)` — 内置五部门用原 token，自定义部门用 `qp_{id}_{hash6}`。
- `find_order` 用 C 的订单号扫描；`text_metrics` 用 C 数 UTF-8 码点。

验证：`cargo test -p ma-brain`（8 个测试：选型四档、客服转交、财务核价卡、BOM/台架/发运、门户售前售后、token、位图容量）。

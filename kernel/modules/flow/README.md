# module: flow

六环节流程状态机，纯函数，不碰状态。

环节：接单与选型（cs）→ 核价与信用（finance）→ 采购与齐套（procurement）→
实验批与台架（manufacturing）→ 量产与质检（manufacturing）→ 发运与签收（delivery）。

对外：

- `flow()` — 默认流程（来自 `model/data/agents.json`，与网页 `DEFAULT_FLOW` 同源）
- `index / stage / next_stage`
- `approval_type(&FlowStage)` — 先看 id（finance/procurement/ship），再看名称关键词（信用|核价、采购|齐套、发运|发货|签收），其余 `release`
- `progress(flow, stage_id)` — `round((i+1)/n*100)`，与网页一致（intake=17、finance=33、ship=100）

验证：`cargo test -p ma-flow`（5 个测试，含改名后仍按关键词识别审批类型）。

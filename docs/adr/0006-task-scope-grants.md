# ADR-0006 任务范围授权

状态：已采用。

人直接操作时，使用自己的显式授权，不额外领取任务授权。业务 Agent 代人起草时，服务在调用期间写入 `subject_type = task` 的 read、create、update 授权，原因是 `workflow:current-step-scope`，调用结束即撤销。

Agent 还要同时具备用户授权和 Agent 授权。用户不允许而 Agent 允许时，结果是 `agent_exceeds_user_ceiling`。这些任务授权由服务使用种子中的最高管理员身份写入，员工不能自行发放。

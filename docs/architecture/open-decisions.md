# 未决事项

以下事项保持未实现，不在代码里替项目做选择。

1. 自动部门记忆与公司 RAG 合并。总设和执行说明对它们的阶段不一致，`agent_memory_entries` 为 OPTIONAL，`knowledge_merge_proposals` 为 FUTURE。
2. 系统日志与缺陷反馈。产品说明有页面，执行说明放在 P3，SQL 把 `system_logs` 和 `feedback_reports` 标为 OPTIONAL。
3. 产品说明里残留的 ChangeSet / Writeback 示例。MVP 文件模型只用 `file_assets`、`file_versions`、`handoff_deliverables` 和 `audit_events`。
4. 口令哈希已定为 argon2id，见 ADR-0003。

第四阶段一致性验收报告不在交付 ZIP 中，本次没有把它当作已读依据。表数量以 SQL 草案头部和 MVP 表清单为准。

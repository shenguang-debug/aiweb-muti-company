# ADR-0004 主体类别

状态：已采用。

`internal_users.principal_class` 和 `agents.agent_class`、`agents.bound_user_id` 用来表达最高管理员、员工、只读子管理员、管理 Agent 和业务 Agent。

职务字段不能推导出这些类别。只读类别在评估授权之前就被挡住，因此种子里故意留下的写授权也不会生效。

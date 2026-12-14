export const MVP_TABLES = [
  "departments",
  "internal_users",
  "user_identities",
  "user_credentials",
  "department_memberships",
  "project_groups",
  "project_group_memberships",
  "permission_grants",
  "business_accounts",
  "business_account_roles",
  "customer_requirement_intakes",
  "sales_opportunities",
  "sales_orders",
  "workflow_templates",
  "workflow_steps",
  "workflow_runs",
  "workflow_tasks",
  "handoff_deliverables",
  "agents",
  "agent_ai_profiles",
  "tools",
  "department_tool_bindings",
  "conversations",
  "messages",
  "tool_invocations",
  "file_assets",
  "file_versions",
  "knowledge_documents",
  "knowledge_chunks",
  "project_context_versions",
  "customer_acceptance_records",
  "audit_events",
] as const;

export const FORBIDDEN_TABLES = [
  "sales_order_lines",
  "purchase_orders",
  "purchase_order_lines",
  "work_orders",
  "file_spaces",
  "file_space_entries",
  "file_change_sets",
  "file_change_entries",
  "file_review_events",
  "file_writeback_operations",
  "department_skill_bindings",
  "user_skill_bindings",
  "user_private_skills",
  "fixed_plugin_invocations",
  "agent_command_executions",
  "repair_summaries",
  "repair_summary_parts",
  "system_logs",
  "feedback_reports",
  "knowledge_merge_proposals",
  "knowledge_merge_sources",
] as const;

export const OPTIONAL_TABLES = [
  "fixed_plugin_settings",
  "skills",
  "mcp_connectors",
  "system_rule_configs",
  "agent_memory_entries",
  "retrieval_vectors",
  "approval_requests",
  "tool_gateway_replays",
  "sandbox_boxes",
  "file_change_approvals",
] as const;

export const DEMO_PASSWORD = "synthetic-demo-only";
export const GRANT_FROM = "2026-01-01T00:00:00Z";

export const DEPT = {
  customer_service: "10000000-0000-4000-8000-000000000001",
  sales: "10000000-0000-4000-8000-000000000002",
  technology: "10000000-0000-4000-8000-000000000006",
  finance: "10000000-0000-4000-8000-000000000003",
  it_support: "10000000-0000-4000-8000-000000000004",
  hr_support: "10000000-0000-4000-8000-000000000005",
} as const;

export const USER = {
  super: "20000000-0000-4000-8000-000000000001",
  cs: "20000000-0000-4000-8000-000000000002",
  sales: "20000000-0000-4000-8000-000000000003",
  tech: "20000000-0000-4000-8000-000000000004",
  finance: "20000000-0000-4000-8000-000000000005",
  it: "20000000-0000-4000-8000-000000000006",
  hr: "20000000-0000-4000-8000-000000000007",
  management: "20000000-0000-4000-8000-000000000008",
  techMember: "20000000-0000-4000-8000-000000000009",
} as const;

export const AGENT = {
  cs: "30000000-0000-4000-8000-000000000001",
  sales: "30000000-0000-4000-8000-000000000002",
  tech: "30000000-0000-4000-8000-000000000003",
  finance: "30000000-0000-4000-8000-000000000004",
  management: "30000000-0000-4000-8000-000000000005",
} as const;

export const PROJECT = "40000000-0000-4000-8000-000000000001";
export const FILE_SHARED = "60000000-0000-4000-8000-000000000001";
export const VERSION_SHARED = "61000000-0000-4000-8000-000000000001";
export const DOC_SHARED = "62000000-0000-4000-8000-000000000001";
export const CHUNK_SHARED = "63000000-0000-4000-8000-000000000001";
export const FILE_PRIVATE = "60000000-0000-4000-8000-000000000002";
export const VERSION_PRIVATE = "61000000-0000-4000-8000-000000000002";
export const DOC_PRIVATE = "62000000-0000-4000-8000-000000000002";
export const CHUNK_PRIVATE = "63000000-0000-4000-8000-000000000002";
export const DOC_EXPIRED = "62000000-0000-4000-8000-000000000099";
export const TEMPLATE = "70000000-0000-4000-8000-000000000001";
export const TOOL_COST = "80000000-0000-4000-8000-000000000001";
export const TOOL_EXCEL = "80000000-0000-4000-8000-000000000002";

export const USERS = [
  { id: USER.super, username: "demo-super-admin", displayName: "合成最高管理员", principalClass: "super_admin", email: "demo-super-admin@example.invalid" },
  { id: USER.cs, username: "demo-cs", displayName: "合成客服员工", principalClass: "employee", email: "demo-cs@example.invalid" },
  { id: USER.sales, username: "demo-sales", displayName: "合成销售员工", principalClass: "employee", email: "demo-sales@example.invalid" },
  { id: USER.tech, username: "demo-tech", displayName: "合成技术授权员工", principalClass: "employee", email: "demo-tech@example.invalid" },
  { id: USER.techMember, username: "demo-tech-member", displayName: "合成技术部门负责人", principalClass: "employee", email: "demo-tech-member@example.invalid" },
  { id: USER.finance, username: "demo-finance", displayName: "合成财务员工", principalClass: "employee", email: "demo-finance@example.invalid" },
  { id: USER.it, username: "demo-it-readonly", displayName: "合成 IT 只读子管理员", principalClass: "sub_admin", email: "demo-it-readonly@example.invalid" },
  { id: USER.hr, username: "demo-hr-readonly", displayName: "合成人事只读子管理员", principalClass: "sub_admin", email: "demo-hr-readonly@example.invalid" },
  { id: USER.management, username: "demo-management-agent", displayName: "合成管理 Agent", principalClass: "management_agent", email: "demo-management-agent@example.invalid" },
] as const;

export type StepSeed = {
  order: number;
  code: string;
  name: string;
  departmentId: string;
  role: string;
};

export const STEPS: StepSeed[] = [
  { order: 1, code: "intake", name: "内部代录需求", departmentId: DEPT.customer_service, role: "demo_operator" },
  { order: 2, code: "cs_structure", name: "客服整理需求", departmentId: DEPT.customer_service, role: "cs" },
  { order: 3, code: "sales_opportunity", name: "建立客户档案与商机", departmentId: DEPT.sales, role: "sales" },
  { order: 4, code: "tech_proposal", name: "技术方案草稿与人工确认", departmentId: DEPT.technology, role: "tech" },
  { order: 5, code: "sales_quote", name: "销售报价版本", departmentId: DEPT.sales, role: "sales" },
  { order: 6, code: "finance_cost", name: "固定模板成本辅助", departmentId: DEPT.finance, role: "finance" },
  { order: 7, code: "quote_approval", name: "人工报价审批", departmentId: DEPT.sales, role: "sales" },
  { order: 8, code: "order_record", name: "报价确认与订单", departmentId: DEPT.sales, role: "sales" },
  { order: 9, code: "tech_project", name: "技术项目任务", departmentId: DEPT.technology, role: "tech" },
  { order: 10, code: "tech_documents", name: "BOM 与技术文件草稿", departmentId: DEPT.technology, role: "tech" },
  { order: 11, code: "tech_review", name: "人工审查技术成果", departmentId: DEPT.technology, role: "tech" },
  { order: 12, code: "delivery_pack", name: "整理交付包", departmentId: DEPT.technology, role: "tech" },
  { order: 13, code: "acceptance", name: "内部人员记录客户验收", departmentId: DEPT.customer_service, role: "demo_operator" },
];

export function stepId(order: number): string {
  return `71000000-0000-4000-8000-${order.toString(16).padStart(12, "0")}`;
}

export function grantId(index: number): string {
  return `a1000000-0000-4000-8000-${index.toString(16).padStart(12, "0")}`;
}

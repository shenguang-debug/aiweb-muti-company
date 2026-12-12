-- 竞赛 SQLite MVP 迁移。不是 PostgreSQL 草案，不得由长期 SQL 自动转换得到。
-- 只建已确认的 32 张表。OPTIONAL / FUTURE 表不在本文件中。
-- 相对长期草案的精简（不新增表）：
--   * 标识与时间用 TEXT；金额用十进制文本，避免二进制浮点。
--   * JSON 用 TEXT，并要求 json_valid。
--   * 去掉指向未纳入 MVP 的表的外键：work_orders、mcp_connectors、agent_memory_entries。
--   * knowledge_chunks 只挂知识文档，不挂记忆条目。
--   * workflow_runs 不接受采购单/内部工作单主体；需求来源不包含外部集成。
--   * knowledge_documents.source_kind 仅 uploaded_file。
--   * internal_users.principal_class 与 agents.agent_class 用来执行只读身份硬边界，见 ADR-0004。
-- 本文件仍是原来的 32 张表。后续 0002 按明确要求增加记忆、Skill、MCP、固定插件和规则配置。

PRAGMA foreign_keys = ON;

CREATE TABLE departments (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  department_type TEXT NOT NULL DEFAULT 'business'
    CHECK (department_type IN ('business', 'support')),
  is_seeded INTEGER NOT NULL DEFAULT 0 CHECK (is_seeded IN (0, 1)),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE internal_users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  email TEXT,
  principal_class TEXT NOT NULL
    CHECK (principal_class IN ('employee', 'sub_admin', 'super_admin', 'management_agent')),
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('invited', 'active', 'suspended', 'disabled')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE user_identities (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES internal_users(id),
  provider TEXT NOT NULL,
  provider_subject TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  UNIQUE (provider, provider_subject)
);

CREATE TABLE user_credentials (
  user_id TEXT PRIMARY KEY REFERENCES internal_users(id),
  password_hash TEXT NOT NULL,
  hash_algorithm TEXT NOT NULL,
  password_changed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  CHECK (hash_algorithm <> 'plaintext'),
  CHECK (password_hash NOT LIKE 'plaintext:%')
);

CREATE TABLE department_memberships (
  department_id TEXT NOT NULL REFERENCES departments(id),
  user_id TEXT NOT NULL REFERENCES internal_users(id),
  membership_role TEXT NOT NULL,
  valid_from TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  valid_until TEXT,
  PRIMARY KEY (department_id, user_id, membership_role),
  CHECK (valid_until IS NULL OR valid_until > valid_from)
);

CREATE TABLE project_groups (
  id TEXT PRIMARY KEY,
  group_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_by TEXT REFERENCES internal_users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE project_group_memberships (
  project_group_id TEXT NOT NULL REFERENCES project_groups(id),
  user_id TEXT NOT NULL REFERENCES internal_users(id),
  membership_role TEXT NOT NULL,
  valid_from TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  valid_until TEXT,
  PRIMARY KEY (project_group_id, user_id, membership_role),
  CHECK (valid_until IS NULL OR valid_until > valid_from)
);

CREATE TABLE permission_grants (
  id TEXT PRIMARY KEY,
  subject_type TEXT NOT NULL
    CHECK (subject_type IN ('user', 'department', 'project_group', 'agent', 'task')),
  subject_id TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  action TEXT NOT NULL
    CHECK (action IN ('read', 'create', 'update', 'delete', 'export', 'approve', 'decrypt', 'execute', 'publish')),
  effect TEXT NOT NULL CHECK (effect IN ('allow', 'deny')),
  valid_from TEXT NOT NULL,
  valid_until TEXT,
  granted_by TEXT NOT NULL REFERENCES internal_users(id),
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  revoked_at TEXT,
  revoked_by TEXT REFERENCES internal_users(id),
  CHECK (valid_until IS NULL OR valid_until > valid_from),
  CHECK ((revoked_at IS NULL AND revoked_by IS NULL) OR (revoked_at IS NOT NULL AND revoked_by IS NOT NULL)),
  CHECK (length(reason) > 0)
);

CREATE TABLE business_accounts (
  id TEXT PRIMARY KEY,
  account_code TEXT NOT NULL UNIQUE,
  legal_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('prospect', 'active', 'on_hold', 'closed')),
  classification TEXT NOT NULL DEFAULT 'internal'
    CHECK (classification IN ('public', 'internal', 'sensitive', 'secret')),
  encrypted_profile BLOB,
  profile_nonce BLOB,
  encryption_algorithm TEXT CHECK (encryption_algorithm IS NULL OR encryption_algorithm = 'AES-256-GCM'),
  key_version_ref TEXT,
  created_by TEXT REFERENCES internal_users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  CHECK (
    (encrypted_profile IS NULL AND profile_nonce IS NULL AND key_version_ref IS NULL)
    OR (encrypted_profile IS NOT NULL AND profile_nonce IS NOT NULL
        AND encryption_algorithm = 'AES-256-GCM' AND key_version_ref IS NOT NULL)
  )
);

CREATE TABLE business_account_roles (
  account_id TEXT NOT NULL REFERENCES business_accounts(id),
  role_code TEXT NOT NULL CHECK (role_code IN ('customer', 'supplier')),
  valid_from TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  valid_until TEXT,
  PRIMARY KEY (account_id, role_code),
  CHECK (valid_until IS NULL OR valid_until > valid_from)
);

CREATE TABLE customer_requirement_intakes (
  id TEXT PRIMARY KEY,
  intake_number TEXT NOT NULL UNIQUE,
  customer_label TEXT NOT NULL,
  requirement_text TEXT NOT NULL,
  source_type TEXT NOT NULL DEFAULT 'demo_form'
    CHECK (source_type IN ('demo_form', 'internal_entry')),
  status TEXT NOT NULL DEFAULT 'submitted'
    CHECK (status IN ('submitted', 'triaged', 'ready_for_sales', 'linked', 'closed')),
  submitted_by_user_id TEXT REFERENCES internal_users(id),
  customer_account_id TEXT REFERENCES business_accounts(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE sales_opportunities (
  id TEXT PRIMARY KEY,
  opportunity_number TEXT NOT NULL UNIQUE,
  source_intake_id TEXT NOT NULL REFERENCES customer_requirement_intakes(id),
  customer_account_id TEXT NOT NULL REFERENCES business_accounts(id),
  title TEXT NOT NULL,
  requirement_summary TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'technical_assessment', 'proposal_draft', 'pending_review', 'won', 'lost', 'closed')),
  owner_department_id TEXT REFERENCES departments(id),
  owner_user_id TEXT REFERENCES internal_users(id),
  created_by TEXT REFERENCES internal_users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE agents (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  owner_department_id TEXT REFERENCES departments(id),
  agent_class TEXT NOT NULL CHECK (agent_class IN ('business', 'management')),
  bound_user_id TEXT REFERENCES internal_users(id),
  identity_prompt TEXT NOT NULL DEFAULT '',
  identity_prompt_version INTEGER NOT NULL DEFAULT 1 CHECK (identity_prompt_version > 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled', 'retired')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  CHECK (
    (agent_class = 'management' AND bound_user_id IS NOT NULL AND owner_department_id IS NULL)
    OR (agent_class = 'business' AND bound_user_id IS NULL AND owner_department_id IS NOT NULL)
  )
);

CREATE TABLE agent_ai_profiles (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL REFERENCES agents(id),
  profile_version INTEGER NOT NULL CHECK (profile_version > 0),
  provider_kind TEXT NOT NULL CHECK (provider_kind IN ('cloud', 'ollama')),
  provider_code TEXT NOT NULL,
  model_id TEXT NOT NULL,
  endpoint_ref TEXT NOT NULL,
  credential_ref TEXT,
  profile_ciphertext BLOB,
  profile_nonce BLOB,
  key_version_ref TEXT,
  max_data_classification TEXT NOT NULL DEFAULT 'internal'
    CHECK (max_data_classification IN ('public', 'internal', 'sensitive', 'secret')),
  context_budget_tokens INTEGER
    CHECK (context_budget_tokens IS NULL OR (context_budget_tokens > 0 AND context_budget_tokens <= 262144)),
  status TEXT NOT NULL DEFAULT 'staged'
    CHECK (status IN ('active', 'staged', 'disabled', 'retired')),
  configured_by TEXT REFERENCES internal_users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  UNIQUE (agent_id, profile_version),
  CHECK (
    (profile_ciphertext IS NULL AND profile_nonce IS NULL AND key_version_ref IS NULL)
    OR (profile_ciphertext IS NOT NULL AND profile_nonce IS NOT NULL AND key_version_ref IS NOT NULL)
  )
);

CREATE TABLE tools (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  version TEXT NOT NULL,
  name TEXT NOT NULL,
  risk_level TEXT NOT NULL
    CHECK (risk_level IN ('read_only', 'draft_write', 'controlled_write', 'high_impact')),
  approval_mode TEXT NOT NULL
    CHECK (approval_mode IN ('none', 'user_confirm', 'manager_approval', 'dual_control')),
  input_schema TEXT NOT NULL CHECK (json_valid(input_schema)),
  output_schema TEXT NOT NULL CHECK (json_valid(output_schema)),
  permission_scopes TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(permission_scopes)),
  content_digest TEXT NOT NULL
    CHECK (length(content_digest) = 64 AND content_digest NOT GLOB '*[^0-9a-f]*'),
  status TEXT NOT NULL DEFAULT 'enabled' CHECK (status IN ('enabled', 'disabled', 'retired')),
  UNIQUE (code, version)
);

CREATE TABLE department_tool_bindings (
  department_id TEXT NOT NULL REFERENCES departments(id),
  tool_id TEXT NOT NULL REFERENCES tools(id),
  visible INTEGER NOT NULL DEFAULT 1 CHECK (visible IN (0, 1)),
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1)),
  configured_by TEXT REFERENCES internal_users(id),
  configured_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (department_id, tool_id)
);

CREATE TABLE workflow_templates (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  version INTEGER NOT NULL CHECK (version > 0),
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'retired')),
  created_by TEXT REFERENCES internal_users(id),
  published_by TEXT REFERENCES internal_users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  published_at TEXT,
  UNIQUE (code, version)
);

CREATE TABLE workflow_steps (
  id TEXT PRIMARY KEY,
  template_id TEXT NOT NULL REFERENCES workflow_templates(id),
  step_order INTEGER NOT NULL CHECK (step_order > 0),
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  owner_department_id TEXT NOT NULL REFERENCES departments(id),
  responsible_role_code TEXT,
  required_inputs TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(required_inputs)),
  required_outputs TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(required_outputs)),
  delivery_standard_prompt TEXT NOT NULL DEFAULT '',
  acceptance_standard_prompt TEXT NOT NULL DEFAULT '',
  reviewer_policy TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(reviewer_policy)),
  target_duration_minutes INTEGER CHECK (target_duration_minutes IS NULL OR target_duration_minutes > 0),
  UNIQUE (template_id, step_order),
  UNIQUE (template_id, code)
);

CREATE TABLE workflow_runs (
  id TEXT PRIMARY KEY,
  template_id TEXT NOT NULL REFERENCES workflow_templates(id),
  subject_type TEXT NOT NULL
    CHECK (subject_type IN ('customer_requirement_intake', 'sales_opportunity', 'sales_order', 'other')),
  subject_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'paused', 'completed', 'cancelled', 'failed')),
  started_by TEXT REFERENCES internal_users(id),
  started_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  completed_at TEXT,
  CHECK (completed_at IS NULL OR completed_at >= started_at)
);

CREATE TABLE workflow_tasks (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES workflow_runs(id),
  step_id TEXT NOT NULL REFERENCES workflow_steps(id),
  owner_department_id TEXT NOT NULL REFERENCES departments(id),
  project_group_id TEXT REFERENCES project_groups(id),
  assigned_to TEXT REFERENCES internal_users(id),
  assigned_agent_id TEXT REFERENCES agents(id),
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'ready', 'in_progress', 'submitted', 'review', 'accepted', 'rejected', 'paused', 'cancelled')),
  due_at TEXT,
  submitted_at TEXT,
  accepted_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  UNIQUE (run_id, step_id)
);

CREATE TABLE file_assets (
  id TEXT PRIMARY KEY,
  storage_ref TEXT NOT NULL UNIQUE,
  original_name TEXT NOT NULL,
  media_type TEXT,
  byte_size INTEGER NOT NULL CHECK (byte_size >= 0),
  checksum_sha256 TEXT NOT NULL
    CHECK (length(checksum_sha256) = 64 AND checksum_sha256 NOT GLOB '*[^0-9a-f]*'),
  classification TEXT NOT NULL
    CHECK (classification IN ('public', 'internal', 'sensitive', 'secret')),
  encryption_key_version_ref TEXT,
  current_source_version_id TEXT,
  created_by TEXT REFERENCES internal_users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  FOREIGN KEY (id, current_source_version_id) REFERENCES file_versions(file_asset_id, id)
);

CREATE TABLE file_versions (
  id TEXT PRIMARY KEY,
  file_asset_id TEXT NOT NULL REFERENCES file_assets(id),
  version_number INTEGER NOT NULL CHECK (version_number > 0),
  content_role TEXT NOT NULL
    CHECK (content_role IN ('source', 'task_mirror', 'proposal', 'pre_writeback_backup', 'writeback', 'restore')),
  task_id TEXT REFERENCES workflow_tasks(id),
  parent_version_id TEXT,
  storage_ref TEXT NOT NULL UNIQUE,
  byte_size INTEGER NOT NULL CHECK (byte_size >= 0),
  checksum_sha256 TEXT NOT NULL
    CHECK (length(checksum_sha256) = 64 AND checksum_sha256 NOT GLOB '*[^0-9a-f]*'),
  actor_type TEXT NOT NULL CHECK (actor_type IN ('user', 'agent', 'system')),
  created_by TEXT REFERENCES internal_users(id),
  created_by_agent_id TEXT REFERENCES agents(id),
  source_event_type TEXT NOT NULL
    CHECK (source_event_type IN ('initial_mirror', 'source_change', 'user_edit', 'agent_edit', 'review_submission', 'pre_writeback_backup', 'writeback', 'restore')),
  change_summary_redacted TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  UNIQUE (file_asset_id, id),
  UNIQUE (file_asset_id, version_number, content_role, task_id),
  FOREIGN KEY (file_asset_id, parent_version_id) REFERENCES file_versions(file_asset_id, id),
  CHECK (
    (actor_type = 'user' AND created_by IS NOT NULL)
    OR (actor_type = 'agent' AND created_by_agent_id IS NOT NULL)
    OR actor_type = 'system'
  )
);

CREATE TABLE knowledge_documents (
  id TEXT PRIMARY KEY,
  file_asset_id TEXT NOT NULL REFERENCES file_assets(id),
  file_version_id TEXT NOT NULL,
  owner_department_id TEXT REFERENCES departments(id),
  project_group_id TEXT REFERENCES project_groups(id),
  knowledge_scope TEXT NOT NULL DEFAULT 'department'
    CHECK (knowledge_scope IN ('company', 'department', 'project', 'personal', 'task')),
  source_kind TEXT NOT NULL DEFAULT 'uploaded_file' CHECK (source_kind = 'uploaded_file'),
  publication_status TEXT NOT NULL DEFAULT 'active'
    CHECK (publication_status IN ('draft', 'pending_review', 'active', 'withdrawn')),
  classification TEXT NOT NULL
    CHECK (classification IN ('public', 'internal', 'sensitive', 'secret')),
  index_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (index_status IN ('pending', 'indexed', 'failed', 'withdrawn')),
  title_ciphertext BLOB,
  title_nonce BLOB,
  key_version_ref TEXT,
  created_by TEXT REFERENCES internal_users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  UNIQUE (file_version_id),
  FOREIGN KEY (file_asset_id, file_version_id) REFERENCES file_versions(file_asset_id, id),
  CHECK (
    (title_ciphertext IS NULL AND title_nonce IS NULL AND key_version_ref IS NULL)
    OR (title_ciphertext IS NOT NULL AND title_nonce IS NOT NULL AND key_version_ref IS NOT NULL)
  )
);

CREATE TABLE knowledge_chunks (
  id TEXT PRIMARY KEY,
  knowledge_document_id TEXT NOT NULL REFERENCES knowledge_documents(id),
  chunk_number INTEGER NOT NULL CHECK (chunk_number >= 0),
  content_storage_ref TEXT NOT NULL,
  content_hash TEXT NOT NULL
    CHECK (length(content_hash) = 64 AND content_hash NOT GLOB '*[^0-9a-f]*'),
  vector_index_ref TEXT,
  embedding_model_id TEXT,
  embedding_dimension INTEGER CHECK (embedding_dimension IS NULL OR embedding_dimension > 0),
  scope_type TEXT NOT NULL CHECK (scope_type IN ('company', 'department', 'project', 'personal', 'task')),
  owner_user_id TEXT REFERENCES internal_users(id),
  owner_department_id TEXT REFERENCES departments(id),
  project_group_id TEXT REFERENCES project_groups(id),
  task_id TEXT REFERENCES workflow_tasks(id),
  classification TEXT NOT NULL CHECK (classification IN ('public', 'internal', 'sensitive', 'secret')),
  index_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (index_status IN ('pending', 'indexed', 'failed', 'withdrawn')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  indexed_at TEXT,
  UNIQUE (knowledge_document_id, chunk_number)
);

CREATE TABLE conversations (
  id TEXT PRIMARY KEY,
  title_ciphertext BLOB,
  title_nonce BLOB,
  key_version_ref TEXT,
  created_by TEXT REFERENCES internal_users(id),
  owner_department_id TEXT REFERENCES departments(id),
  related_account_id TEXT REFERENCES business_accounts(id),
  classification TEXT NOT NULL DEFAULT 'internal'
    CHECK (classification IN ('public', 'internal', 'sensitive', 'secret')),
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'archived', 'restricted', 'deleted_pending')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  CHECK (
    (title_ciphertext IS NULL AND title_nonce IS NULL AND key_version_ref IS NULL)
    OR (title_ciphertext IS NOT NULL AND title_nonce IS NOT NULL AND key_version_ref IS NOT NULL)
  )
);

CREATE TABLE messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversations(id),
  sequence_number INTEGER NOT NULL CHECK (sequence_number > 0),
  actor_type TEXT NOT NULL CHECK (actor_type IN ('user', 'agent', 'system', 'tool')),
  actor_user_id TEXT REFERENCES internal_users(id),
  actor_agent_id TEXT REFERENCES agents(id),
  message_type TEXT NOT NULL DEFAULT 'text',
  content_classification TEXT NOT NULL DEFAULT 'internal'
    CHECK (content_classification IN ('public', 'internal', 'sensitive', 'secret')),
  content_text TEXT,
  content_ciphertext BLOB,
  nonce BLOB,
  encryption_algorithm TEXT,
  key_version_ref TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  redacted_at TEXT,
  UNIQUE (conversation_id, sequence_number),
  CHECK (
    (content_text IS NOT NULL AND content_ciphertext IS NULL AND nonce IS NULL AND encryption_algorithm IS NULL AND key_version_ref IS NULL)
    OR (content_text IS NULL AND content_ciphertext IS NOT NULL AND length(nonce) = 12
        AND encryption_algorithm = 'AES-256-GCM' AND key_version_ref IS NOT NULL)
  ),
  CHECK (
    (actor_type = 'user' AND actor_user_id IS NOT NULL AND actor_agent_id IS NULL)
    OR (actor_type = 'agent' AND actor_agent_id IS NOT NULL AND actor_user_id IS NULL)
    OR (actor_type IN ('system', 'tool') AND actor_user_id IS NULL AND actor_agent_id IS NULL)
  )
);

CREATE TABLE tool_invocations (
  id TEXT PRIMARY KEY,
  tool_id TEXT NOT NULL REFERENCES tools(id),
  agent_id TEXT REFERENCES agents(id),
  user_id TEXT REFERENCES internal_users(id),
  task_id TEXT REFERENCES workflow_tasks(id),
  permission_decision TEXT NOT NULL
    CHECK (permission_decision IN ('allowed', 'denied', 'approval_required')),
  approval_ref TEXT,
  tool_purpose_snapshot TEXT NOT NULL,
  request_summary_redacted TEXT,
  request_digest TEXT NOT NULL
    CHECK (length(request_digest) = 64 AND request_digest NOT GLOB '*[^0-9a-f]*'),
  result_summary_redacted TEXT,
  result_digest TEXT
    CHECK (result_digest IS NULL OR (length(result_digest) = 64 AND result_digest NOT GLOB '*[^0-9a-f]*')),
  status TEXT NOT NULL CHECK (status IN ('started', 'succeeded', 'failed', 'denied', 'cancelled')),
  started_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  completed_at TEXT
);

CREATE TABLE handoff_deliverables (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES workflow_tasks(id),
  delivery_version INTEGER NOT NULL CHECK (delivery_version > 0),
  deliverable_type TEXT NOT NULL,
  file_asset_id TEXT REFERENCES file_assets(id),
  file_version_id TEXT,
  submitted_by_type TEXT NOT NULL DEFAULT 'user' CHECK (submitted_by_type IN ('user', 'agent')),
  submitted_by TEXT REFERENCES internal_users(id),
  submitted_by_agent_id TEXT REFERENCES agents(id),
  structured_payload_text TEXT,
  structured_payload_ciphertext BLOB,
  payload_nonce BLOB,
  key_version_ref TEXT,
  submitted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  review_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (review_status IN ('pending', 'accepted', 'rejected', 'superseded')),
  review_notes_ciphertext BLOB,
  reviewed_by TEXT REFERENCES internal_users(id),
  reviewed_at TEXT,
  UNIQUE (task_id, delivery_version),
  FOREIGN KEY (file_asset_id, file_version_id) REFERENCES file_versions(file_asset_id, id),
  CHECK ((file_asset_id IS NULL AND file_version_id IS NULL) OR (file_asset_id IS NOT NULL AND file_version_id IS NOT NULL)),
  CHECK (
    (submitted_by_type = 'user' AND submitted_by IS NOT NULL AND submitted_by_agent_id IS NULL)
    OR (submitted_by_type = 'agent' AND submitted_by_agent_id IS NOT NULL AND submitted_by IS NULL)
  ),
  CHECK (
    (structured_payload_text IS NOT NULL AND structured_payload_ciphertext IS NULL AND payload_nonce IS NULL AND key_version_ref IS NULL)
    OR (structured_payload_text IS NULL AND structured_payload_ciphertext IS NOT NULL AND payload_nonce IS NOT NULL AND key_version_ref IS NOT NULL)
    OR (structured_payload_text IS NULL AND structured_payload_ciphertext IS NULL AND payload_nonce IS NULL AND key_version_ref IS NULL)
  )
);

CREATE TABLE sales_orders (
  id TEXT PRIMARY KEY,
  order_number TEXT NOT NULL UNIQUE,
  customer_account_id TEXT NOT NULL REFERENCES business_accounts(id),
  opportunity_id TEXT REFERENCES sales_opportunities(id),
  approved_quote_deliverable_id TEXT NOT NULL REFERENCES handoff_deliverables(id),
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'pending_approval', 'confirmed', 'in_fulfillment', 'completed', 'cancelled', 'on_hold')),
  currency TEXT NOT NULL CHECK (length(currency) = 3),
  total_amount TEXT NOT NULL DEFAULT '0.0000'
    CHECK (total_amount NOT GLOB '*[^0-9.]*' AND total_amount NOT LIKE '%-%'),
  owner_department_id TEXT REFERENCES departments(id),
  created_by TEXT REFERENCES internal_users(id),
  confirmed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE customer_acceptance_records (
  id TEXT PRIMARY KEY,
  sales_order_id TEXT NOT NULL REFERENCES sales_orders(id),
  deliverable_id TEXT NOT NULL REFERENCES handoff_deliverables(id),
  acceptance_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (acceptance_status IN ('pending', 'accepted', 'rejected')),
  recorded_by_user_id TEXT REFERENCES internal_users(id),
  response_summary_redacted TEXT,
  evidence_file_version_id TEXT REFERENCES file_versions(id),
  recorded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  CHECK (acceptance_status = 'pending' OR recorded_by_user_id IS NOT NULL)
);

CREATE TABLE project_context_versions (
  id TEXT PRIMARY KEY,
  project_group_id TEXT NOT NULL REFERENCES project_groups(id),
  context_key TEXT NOT NULL,
  version_number INTEGER NOT NULL CHECK (version_number > 0),
  supersedes_context_version_id TEXT REFERENCES project_context_versions(id),
  context_type TEXT NOT NULL CHECK (context_type IN ('goal', 'decision', 'summary', 'reference')),
  content_text TEXT,
  content_ciphertext BLOB,
  content_nonce BLOB,
  key_version_ref TEXT,
  classification TEXT NOT NULL DEFAULT 'internal'
    CHECK (classification IN ('public', 'internal', 'sensitive', 'secret')),
  source_task_id TEXT REFERENCES workflow_tasks(id),
  source_conversation_id TEXT REFERENCES conversations(id),
  source_message_id TEXT REFERENCES messages(id),
  source_file_version_id TEXT REFERENCES file_versions(id),
  created_by_user_id TEXT REFERENCES internal_users(id),
  created_by_agent_id TEXT REFERENCES agents(id),
  generated_by_model TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'superseded', 'withdrawn')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  UNIQUE (project_group_id, context_key, version_number),
  CHECK (
    (content_text IS NOT NULL AND content_ciphertext IS NULL AND content_nonce IS NULL AND key_version_ref IS NULL)
    OR (content_text IS NULL AND content_ciphertext IS NOT NULL AND content_nonce IS NOT NULL AND key_version_ref IS NOT NULL)
  ),
  CHECK (
    (created_by_user_id IS NOT NULL AND created_by_agent_id IS NULL)
    OR (created_by_user_id IS NULL AND created_by_agent_id IS NOT NULL)
  )
);

CREATE TABLE audit_events (
  id TEXT PRIMARY KEY,
  occurred_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  actor_type TEXT NOT NULL CHECK (actor_type IN ('user', 'agent', 'service', 'system')),
  actor_user_id TEXT REFERENCES internal_users(id),
  actor_agent_id TEXT REFERENCES agents(id),
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  decision TEXT NOT NULL
    CHECK (decision IN ('allowed', 'denied', 'approval_required', 'completed', 'failed')),
  task_id TEXT REFERENCES workflow_tasks(id),
  correlation_id TEXT NOT NULL,
  metadata_redacted TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(metadata_redacted)),
  CHECK (
    (actor_type = 'user' AND actor_user_id IS NOT NULL AND actor_agent_id IS NULL)
    OR (actor_type = 'agent' AND actor_agent_id IS NOT NULL AND actor_user_id IS NULL)
    OR (actor_type IN ('service', 'system') AND actor_user_id IS NULL AND actor_agent_id IS NULL)
  )
);

CREATE INDEX idx_customer_requirement_intakes_status ON customer_requirement_intakes (status, created_at DESC);
CREATE INDEX idx_sales_opportunities_customer_status ON sales_opportunities (customer_account_id, status, created_at DESC);
CREATE INDEX idx_sales_orders_customer_created ON sales_orders (customer_account_id, created_at DESC);
CREATE INDEX idx_workflow_tasks_owner_status ON workflow_tasks (owner_department_id, status, due_at);
CREATE INDEX idx_workflow_tasks_assigned_agent_status ON workflow_tasks (assigned_agent_id, status, due_at);
CREATE INDEX idx_workflow_tasks_project_status ON workflow_tasks (project_group_id, status, created_at DESC);
CREATE INDEX idx_project_group_memberships_user ON project_group_memberships (user_id, project_group_id);
CREATE INDEX idx_knowledge_documents_scope ON knowledge_documents (knowledge_scope, owner_department_id, project_group_id, classification, publication_status, index_status);
CREATE INDEX idx_agent_ai_profiles_agent_status ON agent_ai_profiles (agent_id, status, profile_version DESC);
CREATE INDEX idx_file_versions_asset_time ON file_versions (file_asset_id, created_at DESC);
CREATE INDEX idx_file_versions_task ON file_versions (task_id, created_at DESC);
CREATE UNIQUE INDEX uq_file_versions_asset_number
  ON file_versions (file_asset_id, version_number);
CREATE UNIQUE INDEX uq_file_versions_task_mirror_once
  ON file_versions (file_asset_id, task_id)
  WHERE content_role = 'task_mirror' AND task_id IS NOT NULL;
CREATE INDEX idx_messages_conversation_sequence ON messages (conversation_id, sequence_number);
CREATE INDEX idx_audit_events_resource_time ON audit_events (resource_type, resource_id, occurred_at DESC);
CREATE INDEX idx_audit_events_correlation_time ON audit_events (correlation_id, occurred_at, id);
CREATE INDEX idx_knowledge_chunks_scope_status ON knowledge_chunks (scope_type, owner_user_id, owner_department_id, project_group_id, task_id, classification, index_status);
CREATE INDEX idx_project_context_project_status ON project_context_versions (project_group_id, status, context_key, version_number DESC);
CREATE INDEX idx_permission_grants_lookup ON permission_grants (subject_type, subject_id, resource_type, action, revoked_at);

CREATE TRIGGER trg_file_versions_immutable
BEFORE UPDATE ON file_versions
BEGIN
  SELECT RAISE(ABORT, 'file_versions are immutable');
END;

CREATE TRIGGER trg_file_assets_current_source_update
BEFORE UPDATE OF current_source_version_id, storage_ref, byte_size, checksum_sha256 ON file_assets
FOR EACH ROW
WHEN NEW.current_source_version_id IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'current source version must match this asset and stay in sync')
  WHERE NOT EXISTS (
    SELECT 1 FROM file_versions
    WHERE id = NEW.current_source_version_id
      AND file_asset_id = NEW.id
      AND content_role IN ('source', 'writeback', 'restore')
      AND task_id IS NULL
      AND storage_ref = NEW.storage_ref
      AND byte_size = NEW.byte_size
      AND checksum_sha256 = NEW.checksum_sha256
  );
END;

CREATE TRIGGER trg_handoff_content_immutable
BEFORE UPDATE ON handoff_deliverables
FOR EACH ROW
WHEN NEW.task_id IS NOT OLD.task_id
  OR NEW.delivery_version IS NOT OLD.delivery_version
  OR NEW.deliverable_type IS NOT OLD.deliverable_type
  OR NEW.file_asset_id IS NOT OLD.file_asset_id
  OR NEW.file_version_id IS NOT OLD.file_version_id
  OR NEW.submitted_by IS NOT OLD.submitted_by
  OR NEW.submitted_by_agent_id IS NOT OLD.submitted_by_agent_id
  OR NEW.structured_payload_text IS NOT OLD.structured_payload_text
  OR NEW.structured_payload_ciphertext IS NOT OLD.structured_payload_ciphertext
BEGIN
  SELECT RAISE(ABORT, 'handoff content is immutable');
END;

CREATE TRIGGER trg_permission_grants_no_delete
BEFORE DELETE ON permission_grants
BEGIN
  SELECT RAISE(ABORT, 'permission grants are revoked, not deleted');
END;

CREATE TRIGGER trg_audit_events_no_update
BEFORE UPDATE ON audit_events
BEGIN
  SELECT RAISE(ABORT, 'audit events are append-only');
END;

CREATE TRIGGER trg_audit_events_no_delete
BEFORE DELETE ON audit_events
BEGIN
  SELECT RAISE(ABORT, 'audit events are append-only');
END;

PRAGMA user_version = 1;

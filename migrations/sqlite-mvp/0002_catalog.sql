-- 记忆、Skill、MCP、固定插件和规则的持久配置。
-- 不建插件市场，不存连接器密钥明文以外的配置，记忆版本不可覆盖、不可删除。

ALTER TABLE tools ADD COLUMN timeout_ms INTEGER NOT NULL DEFAULT 3000;
ALTER TABLE tools ADD COLUMN rate_per_minute INTEGER NOT NULL DEFAULT 30;
ALTER TABLE tools ADD COLUMN idempotent INTEGER NOT NULL DEFAULT 1;

CREATE TABLE fixed_plugin_settings (
  plugin_key TEXT PRIMARY KEY,
  approved_version TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1)),
  capability_scope TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(capability_scope)),
  configured_by TEXT REFERENCES internal_users(id),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE skills (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  version TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  trust_level TEXT NOT NULL CHECK (trust_level IN ('core', 'reviewed', 'community')),
  manifest TEXT NOT NULL CHECK (json_valid(manifest)),
  content_digest TEXT NOT NULL CHECK (length(content_digest) = 64 AND content_digest NOT GLOB '*[^0-9a-f]*'),
  marketplace_status TEXT NOT NULL DEFAULT 'draft'
    CHECK (marketplace_status IN ('draft', 'pending_review', 'published', 'rejected', 'withdrawn')),
  reviewed_by TEXT REFERENCES internal_users(id),
  reviewed_at TEXT,
  status TEXT NOT NULL DEFAULT 'enabled' CHECK (status IN ('enabled', 'disabled', 'retired')),
  UNIQUE (code, version)
);

CREATE TABLE mcp_connectors (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  version TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  config_classification TEXT NOT NULL DEFAULT 'internal'
    CHECK (config_classification IN ('public', 'internal', 'sensitive', 'secret')),
  config_text TEXT,
  credential_ref TEXT,
  permission_scopes TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(permission_scopes)),
  content_digest TEXT NOT NULL CHECK (length(content_digest) = 64 AND content_digest NOT GLOB '*[^0-9a-f]*'),
  status TEXT NOT NULL DEFAULT 'disabled' CHECK (status IN ('enabled', 'disabled', 'retired')),
  created_by TEXT REFERENCES internal_users(id),
  updated_by TEXT REFERENCES internal_users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  UNIQUE (code, version)
);

CREATE TABLE system_rule_configs (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  version TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  rule_classification TEXT NOT NULL DEFAULT 'internal'
    CHECK (rule_classification IN ('public', 'internal', 'sensitive', 'secret')),
  rule_definition_text TEXT,
  content_digest TEXT NOT NULL CHECK (length(content_digest) = 64 AND content_digest NOT GLOB '*[^0-9a-f]*'),
  status TEXT NOT NULL DEFAULT 'disabled' CHECK (status IN ('enabled', 'disabled', 'retired')),
  created_by TEXT REFERENCES internal_users(id),
  updated_by TEXT REFERENCES internal_users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  UNIQUE (code, version),
  CHECK (rule_definition_text IS NOT NULL)
);

CREATE TABLE agent_memory_entries (
  id TEXT PRIMARY KEY,
  memory_family_id TEXT NOT NULL,
  version_number INTEGER NOT NULL CHECK (version_number > 0),
  supersedes_entry_id TEXT REFERENCES agent_memory_entries(id),
  scope_type TEXT NOT NULL CHECK (scope_type IN ('personal', 'department', 'project')),
  owner_user_id TEXT REFERENCES internal_users(id),
  owner_department_id TEXT REFERENCES departments(id),
  project_group_id TEXT REFERENCES project_groups(id),
  memory_key TEXT NOT NULL,
  content_text TEXT,
  classification TEXT NOT NULL DEFAULT 'internal'
    CHECK (classification IN ('public', 'internal', 'sensitive', 'secret')),
  origin_label TEXT NOT NULL DEFAULT '',
  created_by_user_id TEXT NOT NULL REFERENCES internal_users(id),
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'superseded', 'withdrawn', 'expired')),
  expires_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  UNIQUE (memory_family_id, version_number),
  CHECK (scope_type = 'department' AND owner_department_id IS NOT NULL),
  CHECK (content_text IS NOT NULL)
);

CREATE INDEX agent_memory_lookup ON agent_memory_entries (owner_department_id, status, memory_key);

CREATE TRIGGER agent_memory_no_delete
BEFORE DELETE ON agent_memory_entries
BEGIN
  SELECT RAISE(ABORT, 'memory versions are append-only');
END;

CREATE TRIGGER agent_memory_no_rewrite
BEFORE UPDATE OF content_text, memory_key, version_number, memory_family_id ON agent_memory_entries
BEGIN
  SELECT RAISE(ABORT, 'memory content is immutable');
END;

PRAGMA user_version = 2;

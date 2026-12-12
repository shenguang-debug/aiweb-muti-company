-- 向量索引、管理员批准队列、工具网关幂等记录。
-- 公司范围索引只在批准后写入；部门记忆不会自动并入。

CREATE TABLE retrieval_vectors (
  id TEXT PRIMARY KEY,
  source_kind TEXT NOT NULL CHECK (source_kind IN ('memory', 'knowledge', 'company')),
  source_id TEXT NOT NULL,
  owner_department_id TEXT,
  scope_type TEXT NOT NULL CHECK (scope_type IN ('department', 'company')),
  classification TEXT NOT NULL DEFAULT 'internal'
    CHECK (classification IN ('public', 'internal', 'sensitive', 'secret')),
  model_id TEXT NOT NULL,
  dimension INTEGER NOT NULL CHECK (dimension > 0),
  vector_json TEXT NOT NULL CHECK (json_valid(vector_json)),
  content_hash TEXT NOT NULL,
  title TEXT NOT NULL,
  excerpt TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'withdrawn', 'pending')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  UNIQUE (source_kind, source_id, model_id)
);

CREATE INDEX retrieval_vectors_lookup ON retrieval_vectors (status, scope_type, owner_department_id);

CREATE TABLE approval_requests (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('permission_grant', 'tool_call', 'company_index')),
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')),
  requester_label TEXT NOT NULL,
  requester_user_id TEXT,
  requester_dept TEXT,
  payload_json TEXT NOT NULL CHECK (json_valid(payload_json)),
  reason TEXT NOT NULL CHECK (length(reason) > 0),
  decision_note TEXT,
  decided_by_label TEXT,
  decided_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX approval_requests_queue ON approval_requests (status, created_at);

CREATE TABLE tool_gateway_replays (
  replay_key TEXT PRIMARY KEY,
  result_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

PRAGMA user_version = 3;

-- Server-owned sandbox identity and immutable employee review records for sensitive file changes.

CREATE TABLE sandbox_boxes (
  box_id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE file_change_approvals (
  id TEXT PRIMARY KEY,
  file_asset_id TEXT NOT NULL REFERENCES file_assets(id),
  proposal_version_id TEXT NOT NULL REFERENCES file_versions(id),
  expected_source_version_id TEXT NOT NULL REFERENCES file_versions(id),
  change_kind TEXT NOT NULL CHECK (change_kind IN ('writeback', 'restore')),
  requested_by TEXT NOT NULL REFERENCES internal_users(id),
  requested_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected', 'consumed')),
  decided_by TEXT REFERENCES internal_users(id),
  decided_at TEXT,
  decision_note TEXT,
  FOREIGN KEY (file_asset_id, proposal_version_id) REFERENCES file_versions(file_asset_id, id),
  FOREIGN KEY (file_asset_id, expected_source_version_id) REFERENCES file_versions(file_asset_id, id),
  CHECK (
    (status = 'pending' AND decided_by IS NULL AND decided_at IS NULL)
    OR (status IN ('approved', 'rejected', 'consumed') AND decided_by IS NOT NULL AND decided_at IS NOT NULL)
  )
);

CREATE INDEX file_change_approval_lookup
  ON file_change_approvals (file_asset_id, proposal_version_id, expected_source_version_id, status);

PRAGMA user_version = 4;

import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { migrate, openDatabase } from "../src/db.ts";
import { assertAuditClean } from "../src/audit.ts";
import { FORBIDDEN_TABLES, MVP_TABLES, OPTIONAL_TABLES } from "../src/fixtures.ts";
import { createApiServer } from "../src/http.ts";
import { findRepoRoot, loadPorts } from "../src/root.ts";
import { rewriteHtml, splitEntry } from "../src/static-site.ts";
import { startHarness } from "./harness.ts";

test("schema keeps the 32 MVP tables plus the persistence tables and rejects writes the triggers forbid", async () => {
  const harness = await startHarness();
  try {
    const names = harness.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all() as Array<{ name: string }>;
    assert.deepEqual(names.map((row) => row.name).sort(), [...MVP_TABLES, ...OPTIONAL_TABLES].sort());
    assert.equal(names.length, MVP_TABLES.length + OPTIONAL_TABLES.length);
    for (const name of FORBIDDEN_TABLES) {
      assert.equal(names.some((row) => row.name === name), false, name);
    }
    const version = harness.db.prepare("PRAGMA user_version").get() as { user_version: number };
    const foreignKeys = harness.db.prepare("PRAGMA foreign_keys").get() as { foreign_keys: number };
    assert.equal(version.user_version, 3);
    assert.equal(foreignKeys.foreign_keys, 1);
    migrate(harness.db, findRepoRoot());
    assert.equal((harness.db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version, 3);

    assert.throws(() => harness.db.exec(`INSERT INTO workflow_tasks (id, run_id, step_id, owner_department_id) VALUES ('${randomUUID()}', '${randomUUID()}', '${randomUUID()}', '${randomUUID()}')`));
    assert.throws(() => harness.db.exec("DELETE FROM permission_grants"), /revoked, not deleted/);
    assert.throws(() => harness.db.exec("DELETE FROM audit_events"), /append-only/);
    assert.throws(() => harness.db.exec("UPDATE audit_events SET action = 'tampered'"), /append-only/);
    assert.throws(() => harness.db.exec("UPDATE file_versions SET change_summary_redacted = 'tampered'"), /immutable/);
    assert.throws(() => harness.db.exec(`INSERT INTO sales_orders (id, order_number, customer_account_id, approved_quote_deliverable_id, currency, total_amount) VALUES ('${randomUUID()}', 'SYN-BAD', '${randomUUID()}', NULL, 'CNY', '1.0000')`));

    const hashes = harness.db.prepare("SELECT password_hash, hash_algorithm FROM user_credentials").all() as Array<{ password_hash: string; hash_algorithm: string }>;
    assert.equal(new Set(hashes.map((row) => row.password_hash)).size, hashes.length);
    assert.ok(hashes.every((row) => row.hash_algorithm === "argon2id" && row.password_hash.startsWith("argon2id$65536$3$4$")));
    const bytes = fs.readFileSync(harness.file);
    assert.equal(bytes.includes(Buffer.from("synthetic-demo-only")), false);
    assertAuditClean(harness.db, "synthetic-demo-only");
    const lead = harness.db.prepare("SELECT membership_role FROM department_memberships WHERE user_id = '20000000-0000-4000-8000-000000000009'").get() as { membership_role: string };
    assert.equal(lead.membership_role, "lead");
  } finally {
    await harness.close();
  }
});

test("the server refuses non-loopback binds and the port file stays on 127.0.0.1", () => {
  const ports = loadPorts();
  assert.equal(ports.host, "127.0.0.1");
  assert.equal(ports.port, 4310);
  assert.deepEqual(ports.entries.map((entry) => entry.path), ["/", "/customer-service", "/sales", "/technology", "/finance"]);
  assert.deepEqual(splitEntry("/sales/app/agent", ports.entries), { prefix: "/sales", rest: "/app/agent" });
  assert.deepEqual(splitEntry("/api/sessions", ports.entries), { prefix: "", rest: "/api/sessions" });
  assert.equal(rewriteHtml('<a href="/app">打开</a>', "/sales", ports.entries), '<a href="/sales/app">打开</a>');
  assert.equal(rewriteHtml('<a href="/customer-service/">客服</a>', "/sales", ports.entries), '<a href="/customer-service/">客服</a>');
  assert.equal(rewriteHtml('<a href="/">门户</a>', "/sales", ports.entries), '<a href="/">门户</a>');
  const db = openDatabase(":memory:");
  assert.throws(() => createApiServer({
    db,
    secret: Buffer.alloc(32, 1),
    host: "0.0.0.0",
    dataRoot: findRepoRoot(),
    corsOrigins: new Set(),
    ttlSeconds: 60,
  }), /127\.0\.0\.1/);
  assert.throws(() => createApiServer({
    db,
    secret: Buffer.alloc(32, 1),
    host: "localhost",
    dataRoot: findRepoRoot(),
    corsOrigins: new Set(),
    ttlSeconds: 60,
  }));
  db.close();
});

import assert from "node:assert/strict";
import test from "node:test";
import { DOC_EXPIRED, FILE_PRIVATE, FILE_SHARED, TOOL_COST } from "../src/fixtures.ts";
import { login, request, startHarness } from "./harness.ts";

test("authorization is default deny, and a title or planted allow does not override it", async () => {
  const harness = await startHarness();
  try {
    const tech = await login(harness.base, "demo-tech");
    const sales = await login(harness.base, "demo-sales");
    const finance = await login(harness.base, "demo-finance");
    const it = await login(harness.base, "demo-it-readonly");
    const management = await login(harness.base, "demo-management-agent");
    const member = await login(harness.base, "demo-tech-member");
    const admin = await login(harness.base, "demo-super-admin");
    const cs = await login(harness.base, "demo-cs");

    const allowed = await request(harness.base, tech, "POST", "/api/authorize", {
      action: "read",
      resourceType: "knowledge_document",
      resourceId: "62000000-0000-4000-8000-000000000001",
    });
    assert.equal(allowed.status, 200);
    assert.equal((allowed.json as { allowed: boolean; reasonCode: string }).allowed, true);
    assert.equal((allowed.json as { reasonCode: string }).reasonCode, "allow");

    const denied = await request(harness.base, sales, "POST", "/api/authorize", {
      action: "read",
      resourceType: "file_asset",
      resourceId: FILE_SHARED,
    });
    assert.equal((denied.json as { allowed: boolean; reasonCode: string }).allowed, false);
    assert.equal((denied.json as { reasonCode: string }).reasonCode, "explicit_deny");

    const cross = await request(harness.base, sales, "POST", "/api/authorize", {
      action: "read",
      resourceType: "department_work",
      resourceId: "10000000-0000-4000-8000-000000000001",
    });
    assert.equal((cross.json as { reasonCode: string }).reasonCode, "no_matching_allow");

    const expired = await request(harness.base, sales, "POST", "/api/authorize", {
      action: "read",
      resourceType: "knowledge_document",
      resourceId: DOC_EXPIRED,
    });
    assert.equal((expired.json as { reasonCode: string }).reasonCode, "grant_inactive");

    const future = await request(harness.base, finance, "POST", "/api/authorize", {
      action: "read",
      resourceType: "file_asset",
      resourceId: FILE_PRIVATE,
    });
    assert.equal((future.json as { reasonCode: string }).reasonCode, "grant_inactive");

    const revoked = await request(harness.base, finance, "POST", "/api/authorize", {
      action: "export",
      resourceType: "tool",
      resourceId: TOOL_COST,
    });
    assert.equal((revoked.json as { reasonCode: string }).reasonCode, "grant_revoked");

    const planted = await request(harness.base, it, "POST", "/api/authorize", {
      action: "update",
      resourceType: "platform_admin",
      resourceId: null,
    });
    assert.equal((planted.json as { reasonCode: string }).reasonCode, "readonly_principal");

    const agentDelete = await request(harness.base, management, "POST", "/api/authorize", {
      action: "delete",
      resourceType: "platform_admin",
      resourceId: null,
    });
    assert.equal((agentDelete.json as { reasonCode: string }).reasonCode, "readonly_principal");

    const agentExport = await request(harness.base, management, "POST", "/api/authorize", {
      action: "export",
      resourceType: "platform_admin",
      resourceId: null,
    });
    assert.equal((agentExport.json as { reasonCode: string }).reasonCode, "readonly_principal");

    const title = await request(harness.base, member, "POST", "/api/authorize", {
      action: "approve",
      resourceType: "tech_review",
      resourceId: "10000000-0000-4000-8000-000000000006",
    });
    assert.equal((title.json as { reasonCode: string }).reasonCode, "no_matching_allow");

    const skip = await request(harness.base, admin, "POST", "/api/authorize", {
      action: "approve",
      resourceType: "quote_review",
      resourceId: "10000000-0000-4000-8000-000000000002",
      operation: "quote.approve",
      workflowPrerequisiteSatisfied: true,
    });
    assert.equal((skip.json as { allowed: boolean }).allowed, false);

    const gate = await request(harness.base, sales, "POST", "/api/authorize", {
      action: "approve",
      resourceType: "quote_review",
      resourceId: "10000000-0000-4000-8000-000000000002",
      operation: "quote.approve",
      workflowPrerequisiteSatisfied: false,
    });
    assert.equal((gate.json as { reasonCode: string }).reasonCode, "business_gate_blocked");

    const grant = await request(harness.base, it, "POST", "/api/admin/grants", {
      subjectUsername: "demo-it-readonly",
      resourceType: "platform_admin",
      action: "update",
      reason: "should fail",
    });
    assert.equal(grant.status, 403);

    const audit = await request(harness.base, it, "GET", "/api/audit");
    assert.equal(audit.status, 403);
    const auditOk = await request(harness.base, management, "GET", "/api/audit");
    assert.equal(auditOk.status, 200);

    const supportDenied = await request(harness.base, cs, "GET", "/api/support");
    assert.equal(supportDenied.status, 403);
    const support = await request(harness.base, it, "GET", "/api/support");
    assert.equal((support.json as { scope: string }).scope, "it_support");

    const unknown = await request(harness.base, null, "POST", "/api/sessions", { username: "missing", password: "nope" });
    const wrong = await request(harness.base, null, "POST", "/api/sessions", { username: "demo-cs", password: "nope" });
    assert.equal(unknown.status, 401);
    assert.equal(wrong.status, 401);
    assert.equal((unknown.json as { message: string }).message, (wrong.json as { message: string }).message);
    assert.equal(unknown.text.includes("nope"), false);
    assert.equal(wrong.text.includes("nope"), false);

    const cors = await request(harness.base, null, "GET", "/health", undefined, "http://evil.example");
    assert.equal(cors.headers.get("access-control-allow-origin"), null);
    const local = await request(harness.base, null, "GET", "/health", undefined, "http://127.0.0.1:4310");
    assert.equal(local.headers.get("access-control-allow-origin"), "http://127.0.0.1:4310");
  } finally {
    await harness.close();
  }
});

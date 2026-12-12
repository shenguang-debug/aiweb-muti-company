import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { sha256 } from "../src/crypto.ts";
import { login, request, startHarness } from "./harness.ts";

const cli = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "cli.ts");

test("cli lists redacted records for the admin and the tool gateway keeps the boundaries", async () => {
  const harness = await startHarness();
  try {
    const admin = await login(harness.base, "demo-super-admin");
    const finance = await login(harness.base, "demo-finance");
    const sales = await login(harness.base, "demo-sales");
    const cs = await login(harness.base, "demo-cs");
    const posted = await request(harness.base, cs, "POST", "/api/agents/30000000-0000-4000-8000-000000000001/messages", {
      text: "只要结构说明，不要批准",
    });
    assert.equal(posted.status, 201);
    const own = await request(harness.base, cs, "GET", "/api/conversations");
    assert.equal(own.status, 200);
    assert.equal((own.json as { conversations: unknown[] }).conversations.length > 0, true);

    const help = runCli(["help"]);
    assert.equal(help.status, 0);
    assert.match(help.stdout, /conversations/);
    assert.equal(help.stdout.includes("synthetic-demo-only"), false);

    const denied = runCli(["conversations", "--user", "demo-sales"], harness.file);
    assert.equal(denied.status, 1);
    assert.match(denied.stdout, /cli_forbidden/);

    const listed = runCli(["conversations", "--user", "demo-super-admin"], harness.file);
    assert.equal(listed.status, 0);
    const conversations = JSON.parse(listed.stdout) as { conversations: Array<{ id: string; messageCount: number }> };
    assert.equal(conversations.conversations.some((row) => row.messageCount >= 2), true);

    const skill = await request(harness.base, sales, "POST", "/api/tools/route", { kind: "skill", name: "选型速查", args: { note: "记住 apiKey sk-secretvalue" } });
    assert.equal(skill.status, 403);
    assert.equal((skill.json as { error: string }).error, "skill_does_not_grant");

    const plugin = await request(harness.base, sales, "POST", "/api/tools/route", { kind: "plugin", name: "未登记插件" });
    assert.equal(plugin.status, 403);
    assert.equal((plugin.json as { error: string }).error, "plugin_list_absent");

    const mcpMissing = await request(harness.base, finance, "POST", "/api/tools/route", { kind: "mcp", name: "not-a-connector" });
    assert.equal(mcpMissing.status, 403);
    assert.equal((mcpMissing.json as { error: string }).error, "mcp_not_registered");

    const salesTool = await request(harness.base, sales, "POST", "/api/tools/route", {
      kind: "tool",
      name: "preset_cost_query",
      args: { intakeId: randomUUID(), apiKey: "sk-secretvalue" },
    });
    assert.equal(salesTool.status, 403);

    const financeTool = await request(harness.base, finance, "POST", "/api/tools/route", {
      kind: "mcp",
      name: "preset_cost_query",
      args: { intakeId: randomUUID(), apiKey: "sk-secretvalue" },
    });
    assert.equal(financeTool.status, 200);
    assert.equal((financeTool.json as { status: string }).status, "succeeded");

    const closed = await request(harness.base, admin, "POST", "/api/tools/route", { kind: "tool", name: "fixed_cost_template", args: {} });
    assert.equal(closed.status, 403);
    assert.equal((closed.json as { error: string }).error, "tool_disabled");

    const toolId = randomUUID();
    const digest = sha256("approval-demo");
    harness.db.prepare(
      `INSERT INTO tools (id, code, version, name, risk_level, approval_mode, input_schema, output_schema, permission_scopes, content_digest)
       VALUES (?, 'needs_person', '1', '需人批准的演示工具', 'draft_write', 'user_confirm', '{}', '{}', '[]', ?)`,
    ).run(toolId, digest);
    harness.db.prepare(
      `INSERT INTO department_tool_bindings (department_id, tool_id, visible, enabled, configured_by)
       VALUES ('10000000-0000-4000-8000-000000000003', ?, 1, 1, '20000000-0000-4000-8000-000000000001')`,
    ).run(toolId);
    const waiting = await request(harness.base, admin, "POST", "/api/tools/route", { kind: "tool", name: "needs_person", args: { note: "草稿" } });
    assert.equal(waiting.status, 200);
    assert.equal((waiting.json as { status: string }).status, "approval_required");

    const records = runCli(["tools", "--user", "demo-super-admin"], harness.file);
    assert.equal(records.status, 0);
    const body = records.stdout;
    assert.match(body, /preset_cost_query/);
    assert.equal(body.includes("sk-secretvalue"), false);
    assert.equal(body.includes("synthetic-demo-only"), false);
    const stored = harness.db.prepare("SELECT request_summary_redacted FROM tool_invocations").all() as Array<{ request_summary_redacted: string | null }>;
    assert.equal(stored.some((row) => (row.request_summary_redacted ?? "").includes("sk-secretvalue")), false);
  } finally {
    await harness.close();
  }
});

function runCli(args: string[], database?: string): { status: number; stdout: string } {
  const result = spawnSync(process.execPath, [cli, ...args], {
    env: {
      ...process.env,
      ...(database ? { DATABASE_PATH: database } : {}),
      PLATFORM_CLI_PASSWORD: "synthetic-demo-only",
    },
    encoding: "utf8",
  });
  return { status: result.status ?? 1, stdout: result.stdout ?? "" };
}

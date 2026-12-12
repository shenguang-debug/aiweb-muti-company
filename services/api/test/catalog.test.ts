import assert from "node:assert/strict";
import test from "node:test";
import { login, request, startHarness } from "./harness.ts";

test("memory stays in the writer's department and plugins cannot be invented", async () => {
  const harness = await startHarness();
  try {
    const cs = await login(harness.base, "demo-cs");
    const sales = await login(harness.base, "demo-sales");
    const admin = await login(harness.base, "demo-super-admin");
    const readonly = await login(harness.base, "demo-it-readonly");

    const catalog = await request(harness.base, cs, "GET", "/api/catalog");
    assert.equal(catalog.status, 200);
    const listed = catalog.json as { plugins: Array<{ key: string; enabled: boolean }>; skills: Array<{ name: string }>; connectors: unknown[] };
    assert.equal(listed.plugins.some((row) => row.key === "text" && row.enabled), true);
    assert.equal(listed.skills.some((row) => row.name === "选型速查"), true);
    assert.deepEqual(listed.connectors, []);

    const baseline = await request(harness.base, cs, "GET", "/api/baseline");
    assert.equal(baseline.status, 200);
    assert.equal((baseline.json as { gateway: { mcpExternalDial: string } }).gateway.mcpExternalDial, "allowlist");

    const created = await request(harness.base, cs, "POST", "/api/memory", { key: "工况", content: "客户提到高粉尘。数值未确认。" });
    assert.equal(created.status, 201);
    const memoryId = (created.json as { id: string; version: number }).id;
    assert.equal((created.json as { version: number }).version, 1);

    const again = await request(harness.base, cs, "POST", "/api/memory", { key: "工况", content: "补充：仍未确认数值。" });
    assert.equal((again.json as { version: number }).version, 2);

    const found = await request(harness.base, cs, "GET", "/api/memory?q=" + encodeURIComponent("未确认"));
    assert.equal(found.status, 200);
    const body = found.json as { banner: string; results: Array<{ content: string; version: number }> };
    assert.match(body.banner, /数值未确认/);
    assert.equal(body.results.length, 1);
    assert.equal(body.results[0]?.version, 2);
    assert.match(body.results[0]?.content ?? "", /未确认数值/);

    const hidden = await request(harness.base, sales, "GET", "/api/memory?q=" + encodeURIComponent("未确认"));
    assert.equal((hidden.json as { results: unknown[] }).results.length, 0);

    const blocked = await request(harness.base, readonly, "POST", "/api/memory", { key: "工况", content: "不该写进来。" });
    assert.equal(blocked.status, 403);

    const withdrawn = await request(harness.base, cs, "POST", `/api/memory/${memoryId}/withdraw`, {});
    assert.equal(withdrawn.status, 404);

    const activeId = (again.json as { id: string }).id;
    const gone = await request(harness.base, cs, "POST", `/api/memory/${activeId}/withdraw`, {});
    assert.equal(gone.status, 200);
    const after = await request(harness.base, cs, "GET", "/api/memory?q=" + encodeURIComponent("未确认"));
    assert.equal((after.json as { results: unknown[] }).results.length, 0);

    const invented = await request(harness.base, admin, "POST", "/api/admin/plugins/not-a-plugin", { enabled: true });
    assert.equal(invented.status, 404);
    const switched = await request(harness.base, admin, "POST", "/api/admin/plugins/text", { enabled: false });
    assert.equal(switched.status, 200);
    const employeeSwitch = await request(harness.base, cs, "POST", "/api/admin/plugins/text", { enabled: true });
    assert.equal(employeeSwitch.status, 403);

    const noted = await request(harness.base, admin, "POST", "/api/admin/plugins/pdf", { enabled: true });
    assert.equal(noted.status, 200);
    const plugin = await request(harness.base, cs, "POST", "/api/tools/route", { kind: "plugin", name: "pdf" });
    assert.equal(plugin.status, 200);
    assert.equal((plugin.json as { ok: boolean }).ok, false);
    assert.match((plugin.json as { message: string }).message, /没有在主机上运行/);
  } finally {
    await harness.close();
  }
});

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { deskDirectory, listDeskMessages, postDeskMessage, type DeskWho } from "../src/desk-mail.ts";

const owner: DeskWho = { role: "owner", name: "管理员", staffId: "owner", deptId: "", deptName: "" };

test("owner can see every department, an employee only sees their own agent", () => {
  const management = deskDirectory(owner);
  const csPerson = management.people.find((person) => person.account === "cs01");
  assert.ok(csPerson);
  const employee = deskDirectory({
    role: "employee",
    name: csPerson.name,
    staffId: csPerson.id,
    deptId: "cs",
    deptName: "客服",
  });
  assert.equal(management.agents.some((agent) => agent.id === "finance"), true);
  assert.equal(management.agents.some((agent) => agent.id === "it"), true);
  assert.deepEqual(employee.agents.map((agent) => agent.id), ["cs"]);
  assert.equal(employee.people.some((person) => person.deptId === "cs"), false);
  assert.equal(employee.people.some((person) => person.account === "fin01"), true);
});

test("a company message stays in the shared room", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "desk-mail-"));
  try {
    await postDeskMessage(root, owner, undefined, "group:company", "管理台看得到");
    const listed = listDeskMessages(root, owner, "group:company");
    assert.equal(listed.messages.some((note) => note.text === "管理台看得到" && note.mine), true);
    const employee = deskDirectory(owner).people.find((person) => person.account === "fin01");
    assert.ok(employee);
    const seen = listDeskMessages(root, {
      role: "employee",
      name: employee.name,
      staffId: employee.id,
      deptId: employee.deptId,
      deptName: employee.deptName,
    }, "group:company");
    assert.equal(seen.messages.some((note) => note.text === "管理台看得到" && note.mine === false), true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("an employee cannot open another department agent room", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "desk-mail-"));
  const cs = deskDirectory(owner).people.find((person) => person.account === "cs01");
  assert.ok(cs);
  await assert.rejects(() => postDeskMessage(root, {
    role: "employee",
    name: cs.name,
    staffId: cs.id,
    deptId: "cs",
    deptName: "客服",
  }, undefined, "agent:finance", "跨部门问财务"));
  fs.rmSync(root, { recursive: true, force: true });
});

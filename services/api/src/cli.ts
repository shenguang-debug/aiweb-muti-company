import fs from "node:fs";
import path from "node:path";
import { recordAudit } from "./audit.ts";
import { loadUserActor } from "./authz.ts";
import { listAdminConversations, readAdminMessages } from "./chat.ts";
import { verifyPassword } from "./crypto.ts";
import { databasePath, get, migrate, openDatabase } from "./db.ts";
import { AppError, isAppError } from "./errors.ts";
import { findRepoRoot } from "./root.ts";
import { seed } from "./seed.ts";
import { listAdminInvocations, routeCall } from "./tool-route.ts";

const command = process.argv[2] ?? "help";
const root = findRepoRoot();

if (process.argv.includes("--password")) {
  console.error("口令不能放在命令参数里。请设置环境变量 PLATFORM_CLI_PASSWORD。");
  process.exit(1);
}

if (command === "help" || command === "--help" || command === "-h") {
  console.log(`用法:
  node src/cli.ts init
  node src/cli.ts reset
  node src/cli.ts conversations --user <用户名>
  node src/cli.ts messages --user <用户名> --id <会话>
  node src/cli.ts tools --user <用户名>
  node src/cli.ts route --user <用户名> --kind tool|mcp|skill|rule|plugin --name <名称> [--args <json>]

init 与 reset 只动本机演示库。其余命令只给授权管理员，口令放在 PLATFORM_CLI_PASSWORD。
Skill 不授权。Rule 不在这里修改。MCP 必须走已登记工具。固定插件没有批准清单时不运行。
详细对话和工具调用会脱敏，不保存口令。`);
  process.exit(0);
}

if (command === "init" || command === "reset") {
  const file = databasePath(root);
  if (command === "reset") {
    for (const suffix of ["", "-journal", "-wal", "-shm"]) {
      const target = `${file}${suffix}`;
      if (fs.existsSync(target)) fs.rmSync(target);
    }
  }
  const db = openDatabase(file);
  migrate(db, root);
  seed(db, { repoRoot: root, dataRoot: path.join(root, "infrastructure", "local") });
  db.close();
  console.log(command === "reset" ? "已清空并重建本地演示库" : "本地演示库已就绪");
  process.exit(0);
}

const db = openDatabase(databasePath(root));
let signedIn: ReturnType<typeof signIn> | null = null;
try {
  signedIn = signIn(db);
  const body = run(db, signedIn, command);
  recordCli(db, signedIn.userId, 0, "已完成");
  console.log(JSON.stringify(body));
} catch (error) {
  if (signedIn) recordCli(db, signedIn.userId, 1, isAppError(error) ? error.message : "cli_failed");
  if (isAppError(error)) {
    console.log(JSON.stringify({ ok: false, error: error.code, message: error.message }));
    process.exitCode = 1;
  } else {
    console.error("cli_failed");
    process.exitCode = 1;
  }
} finally {
  db.close();
}

function recordCli(database: ReturnType<typeof openDatabase>, userId: string, exitCode: number, summary: string): void {
  recordAudit(database, {
    actorType: "user",
    actorUserId: userId,
    action: "cli.command",
    resourceType: "audit_event",
    decision: exitCode === 0 ? "completed" : "failed",
    metadata: { command, exitCode, summary: summary.slice(0, 160) },
  });
}

function signIn(database: ReturnType<typeof openDatabase>) {
  const username = flag("--user");
  const password = process.env.PLATFORM_CLI_PASSWORD ?? "";
  if (!username || !password) throw new AppError(401, "cli_auth_required", "需要 --user 和环境变量 PLATFORM_CLI_PASSWORD。");
  const row = get<{ id: string; password_hash: string; principal_class: string }>(
    database,
    `SELECT u.id, c.password_hash, u.principal_class
     FROM internal_users u
     JOIN user_credentials c ON c.user_id = u.id
     WHERE u.username = ? AND u.status = 'active'`,
    username,
  );
  if (!row || !verifyPassword(password, row.password_hash) || row.principal_class !== "super_admin") {
    throw new AppError(403, "cli_forbidden", "拒绝访问");
  }
  const actor = loadUserActor(database, row.id);
  if (!actor) throw new AppError(403, "cli_forbidden", "拒绝访问");
  return actor;
}

function run(database: ReturnType<typeof openDatabase>, actor: ReturnType<typeof loadUserActor>, name: string) {
  if (!actor) throw new AppError(403, "cli_forbidden", "拒绝访问");
  if (name === "conversations") return listAdminConversations(database, actor);
  if (name === "messages") return readAdminMessages(database, actor, flag("--id") ?? "");
  if (name === "tools") return listAdminInvocations(database, actor);
  if (name === "route") {
    const raw = flag("--args");
    let args: unknown = {};
    if (raw) {
      try {
        args = JSON.parse(raw) as unknown;
      } catch {
        throw new AppError(400, "invalid_field", "参数不是 JSON。");
      }
    }
    return routeCall(database, actor, { kind: flag("--kind") ?? "tool", name: flag("--name") ?? "", args });
  }
  throw new AppError(400, "unknown_command", "没有这个命令。用 help 查看用法。");
}

function flag(name: string): string | null {
  const index = process.argv.indexOf(name);
  const value = index >= 0 ? process.argv[index + 1] : undefined;
  return value && !value.startsWith("--") ? value : null;
}

import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// 当环境启用了 NODE_USE_ENV_PROXY（如代理软件注入）时，Node 会把到内网内核
// ::1:4310 的请求也交给系统代理，导致 /api/v1/* 502。把回环地址排除掉。
const existing = (process.env.NO_PROXY ?? process.env.no_proxy ?? "")
  .split(",")
  .map((item) => item.trim())
  .filter(Boolean);
// Node 的 NO_PROXY 匹配按 URL 主机名，IPv6 回环是带方括号的 [::1]；
// 只写 ::1 仍会被 7890 代理接管，导致 /api/v1/state、/api/desk/* 被误判未登录。
const loopback = ["localhost", "127.0.0.1", "::1", "[::1]"];
const noProxy = [...new Set([...existing, ...loopback])].join(",");

const child = spawn(process.execPath, [path.join(root, "services", "api", "dist", "main.js")], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, NO_PROXY: noProxy, no_proxy: noProxy },
});

function stop() {
  child.kill();
}
process.on("SIGINT", () => { stop(); process.exit(0); });
process.on("SIGTERM", () => { stop(); process.exit(0); });
child.on("exit", (code) => process.exit(code ?? 0));

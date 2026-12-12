import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const child = spawn(process.execPath, ["--watch", "src/main.ts"], {
  cwd: path.join(root, "services", "api"),
  stdio: "inherit",
});

function stop() {
  child.kill();
}
process.on("SIGINT", () => { stop(); process.exit(0); });
process.on("SIGTERM", () => { stop(); process.exit(0); });
child.on("exit", (code) => process.exit(code ?? 0));

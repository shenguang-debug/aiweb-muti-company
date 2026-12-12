import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ports = JSON.parse(fs.readFileSync(path.join(root, "config", "dev-ports.json"), "utf8"));
if (ports.host !== "127.0.0.1") {
  throw new Error("开发主机必须是 127.0.0.1");
}
const origin = `http://${ports.host}:${ports.port}`;
console.log(origin);
for (const entry of ports.entries) {
  const suffix = entry.path === "/" ? "/" : `${entry.path}/`;
  console.log(`${entry.label} ${origin}${suffix}`);
}

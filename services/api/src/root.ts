import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export function findRepoRoot(start = path.dirname(fileURLToPath(import.meta.url))): string {
  let current = start;
  for (;;) {
    if (fs.existsSync(path.join(current, "config", "dev-ports.json"))) return current;
    const parent = path.dirname(current);
    if (parent === current) throw new Error("找不到工程根目录");
    current = parent;
  }
}

export type DevEntry = { id: string; path: string; label: string };

export type PortConfig = {
  host: string;
  port: number;
  entries: DevEntry[];
};

export function loadPorts(root = findRepoRoot()): PortConfig {
  const parsed = JSON.parse(fs.readFileSync(path.join(root, "config", "dev-ports.json"), "utf8")) as PortConfig;
  if (parsed.host !== "127.0.0.1") {
    throw new Error("开发主机必须是 127.0.0.1");
  }
  return parsed;
}

export function corsOrigins(ports: PortConfig): Set<string> {
  return new Set([`http://${ports.host}:${ports.port}`]);
}

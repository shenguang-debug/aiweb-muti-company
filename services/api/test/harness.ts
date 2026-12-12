import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { databasePath, migrate, openDatabase } from "../src/db.ts";
import type { DatabaseSync } from "node:sqlite";
import { createApiServer, listen } from "../src/http.ts";
import { findRepoRoot } from "../src/root.ts";
import { seed } from "../src/seed.ts";

export type Harness = {
  db: DatabaseSync;
  base: string;
  root: string;
  dataRoot: string;
  file: string;
  close: () => Promise<void>;
};

export async function startHarness(): Promise<Harness> {
  const repoRoot = findRepoRoot();
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "agent-platform-"));
  const dataRoot = path.join(root, "data");
  fs.mkdirSync(dataRoot, { recursive: true });
  const previous = process.env.DATABASE_PATH;
  process.env.DATABASE_PATH = path.join(root, "demo.sqlite");
  const file = databasePath(repoRoot);
  process.env.DATABASE_PATH = previous;
  const db = openDatabase(file);
  migrate(db, repoRoot);
  seed(db, { repoRoot, dataRoot });
  const server = createApiServer({
    db,
    secret: Buffer.alloc(32, 7),
    host: "127.0.0.1",
    dataRoot,
    corsOrigins: new Set(["http://127.0.0.1:4310"]),
    ttlSeconds: 3600,
  });
  const port = await listen(server, "127.0.0.1", 0);
  return {
    db,
    base: `http://127.0.0.1:${port}`,
    root,
    dataRoot,
    file,
    close: async () => {
      await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
      db.close();
      fs.rmSync(root, { recursive: true, force: true });
    },
  };
}

export async function request(base: string, token: string | null, method: string, pathname: string, body?: unknown, origin?: string): Promise<{ status: number; json: unknown; text: string; buffer: Buffer; headers: Headers }> {
  const headers = new Headers();
  if (body !== undefined) headers.set("content-type", "application/json");
  if (token) headers.set("authorization", `Bearer ${token}`);
  if (origin) headers.set("origin", origin);
  const response = await fetch(`${base}${pathname}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const buffer = Buffer.from(await response.arrayBuffer());
  const type = response.headers.get("content-type") ?? "";
  const text = buffer.toString("utf8");
  return {
    status: response.status,
    json: type.includes("json") && text ? JSON.parse(text) as unknown : null,
    text,
    buffer,
    headers: response.headers,
  };
}

export async function login(base: string, username: string, password = "synthetic-demo-only"): Promise<string> {
  const result = await request(base, null, "POST", "/api/sessions", { username, password });
  if (result.status !== 200 || !result.json || typeof result.json !== "object" || !("token" in result.json)) {
    throw new Error(`登录失败 ${username} ${result.status} ${result.text}`);
  }
  return String((result.json as { token: string }).token);
}

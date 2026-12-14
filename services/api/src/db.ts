import fs from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { AppError } from "./errors.ts";
import { findRepoRoot } from "./root.ts";

export type SqlRow = Record<string, unknown>;

export function openDatabase(file: string): DatabaseSync {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("PRAGMA foreign_keys = ON");
  db.exec("PRAGMA busy_timeout = 5000");
  const status = db.prepare("PRAGMA foreign_keys").get() as { foreign_keys: number };
  if (status.foreign_keys !== 1) {
    throw new Error("SQLite 外键未开启");
  }
  return db;
}

export function run(db: DatabaseSync, sql: string, ...params: SQLInputValue[]): void {
  db.prepare(sql).run(...params);
}

export function get<T extends SqlRow>(db: DatabaseSync, sql: string, ...params: SQLInputValue[]): T | undefined {
  return db.prepare(sql).get(...params) as T | undefined;
}

export function all<T extends SqlRow>(db: DatabaseSync, sql: string, ...params: SQLInputValue[]): T[] {
  return db.prepare(sql).all(...params) as T[];
}

export function withTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const value = fn();
    db.exec("COMMIT");
    return value;
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // The transaction may already be closed.
    }
    throw error;
  }
}

function userVersion(db: DatabaseSync): number {
  return (db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version;
}

function applySql(db: DatabaseSync, root: string, file: string, expected: number): void {
  db.exec(fs.readFileSync(path.join(root, "migrations", "sqlite-mvp", file), "utf8"));
  if (userVersion(db) !== expected) {
    throw new AppError(500, "schema_version", "迁移未设置 user_version");
  }
}

export function migrate(db: DatabaseSync, root = findRepoRoot()): void {
  const version = userVersion(db);
  if (version === 4) return;
  if (version !== 0 && version !== 1 && version !== 2 && version !== 3) {
    throw new AppError(500, "schema_version", "无法识别的 SQLite user_version");
  }
  if (version === 0) applySql(db, root, "0001_init.sql", 1);
  if (userVersion(db) === 1) applySql(db, root, "0002_catalog.sql", 2);
  if (userVersion(db) === 2) applySql(db, root, "0003_access.sql", 3);
  if (userVersion(db) === 3) applySql(db, root, "0004_sandbox_reviews.sql", 4);
}

export function databasePath(root = findRepoRoot()): string {
  return process.env.DATABASE_PATH
    ? path.resolve(root, process.env.DATABASE_PATH)
    : path.join(root, "infrastructure", "local", "demo.sqlite");
}

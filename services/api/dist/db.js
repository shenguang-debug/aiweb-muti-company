import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { AppError } from "./errors.js";
import { findRepoRoot } from "./root.js";
export function openDatabase(file) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const db = new DatabaseSync(file);
    db.exec("PRAGMA foreign_keys = ON");
    db.exec("PRAGMA busy_timeout = 5000");
    const status = db.prepare("PRAGMA foreign_keys").get();
    if (status.foreign_keys !== 1) {
        throw new Error("SQLite 外键未开启");
    }
    return db;
}
export function run(db, sql, ...params) {
    db.prepare(sql).run(...params);
}
export function get(db, sql, ...params) {
    return db.prepare(sql).get(...params);
}
export function all(db, sql, ...params) {
    return db.prepare(sql).all(...params);
}
export function withTransaction(db, fn) {
    db.exec("BEGIN IMMEDIATE");
    try {
        const value = fn();
        db.exec("COMMIT");
        return value;
    }
    catch (error) {
        try {
            db.exec("ROLLBACK");
        }
        catch {
            // The transaction may already be closed.
        }
        throw error;
    }
}
function userVersion(db) {
    return db.prepare("PRAGMA user_version").get().user_version;
}
function applySql(db, root, file, expected) {
    db.exec(fs.readFileSync(path.join(root, "migrations", "sqlite-mvp", file), "utf8"));
    if (userVersion(db) !== expected) {
        throw new AppError(500, "schema_version", "迁移未设置 user_version");
    }
}
export function migrate(db, root = findRepoRoot()) {
    const version = userVersion(db);
    if (version === 4)
        return;
    if (version !== 0 && version !== 1 && version !== 2 && version !== 3) {
        throw new AppError(500, "schema_version", "无法识别的 SQLite user_version");
    }
    if (version === 0)
        applySql(db, root, "0001_init.sql", 1);
    if (userVersion(db) === 1)
        applySql(db, root, "0002_catalog.sql", 2);
    if (userVersion(db) === 2)
        applySql(db, root, "0003_access.sql", 3);
    if (userVersion(db) === 3)
        applySql(db, root, "0004_sandbox_reviews.sql", 4);
}
export function databasePath(root = findRepoRoot()) {
    return process.env.DATABASE_PATH
        ? path.resolve(root, process.env.DATABASE_PATH)
        : path.join(root, "infrastructure", "local", "demo.sqlite");
}

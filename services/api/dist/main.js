import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { databasePath, migrate, openDatabase } from "./db.js";
import { createApiServer, listen } from "./http.js";
import { corsOrigins, findRepoRoot, loadPorts } from "./root.js";
import { seed } from "./seed.js";
import { assertLoopbackHost } from "./host.js";
const root = findRepoRoot();
const ports = loadPorts(root);
const host = process.env.HOST ?? ports.host;
assertLoopbackHost(host);
const port = Number(process.env.PORT ?? ports.port);
const ttlSeconds = Number(process.env.SESSION_TTL_SECONDS ?? 28800);
const file = databasePath(root);
const dataRoot = path.join(root, "infrastructure", "local");
const db = openDatabase(file);
migrate(db, root);
seed(db, { repoRoot: root, dataRoot });
const staticRoot = path.join(root, "apps", "web", "dist");
const server = createApiServer({
    db,
    secret: sessionSecret(root),
    host,
    dataRoot,
    corsOrigins: corsOrigins(ports),
    ttlSeconds,
    staticRoot: fs.existsSync(staticRoot) ? staticRoot : undefined,
    entries: ports.entries,
});
const bound = await listen(server, host, port);
console.log(`http://${host}:${bound}`);
function sessionSecret(repoRoot) {
    const filePath = path.join(repoRoot, "infrastructure", "local", "session.key");
    if (fs.existsSync(filePath)) {
        const existing = fs.readFileSync(filePath);
        if (existing.length === 32)
            return existing;
    }
    const created = randomBytes(32);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, created);
    return created;
}

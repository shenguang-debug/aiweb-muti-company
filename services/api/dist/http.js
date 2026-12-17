import http from "node:http";
const KERNEL_HOST = "127.0.0.1";
const KERNEL_PORT = 4316;
const KERNEL_AUTHORITY = `${KERNEL_HOST}:${KERNEL_PORT}`;
// 内网回环请求走 http.request，绕开 NODE_USE_ENV_PROXY 注入的系统代理。
// 代理软件常把 [::1] 也交给 7890，导致 /api/v1/state 等内部校验被误判为未登录。
function kernelJson(path, cookie, timeoutMs = 2000) {
    return new Promise((resolve) => {
        const req = http.request({ host: KERNEL_HOST, port: KERNEL_PORT, family: 4, method: "GET", path, headers: cookie ? { cookie } : {} }, (res) => {
            const chunks = [];
            res.on("data", (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
            res.on("end", () => {
                if (!res.statusCode || res.statusCode < 200 || res.statusCode >= 300)
                    return resolve(null);
                try {
                    resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
                }
                catch {
                    resolve(null);
                }
            });
        });
        req.setTimeout(timeoutMs, () => req.destroy(new Error("kernel_timeout")));
        req.on("error", () => resolve(null));
        req.end();
    });
}
// Node 24 requires the forwarded Host header to match the request authority,
// so rewrite Host (and Origin) to the kernel address before proxying.
function kernelForwardHeaders(req) {
    const headers = { ...req.headers };
    delete headers.connection;
    delete headers["transfer-encoding"];
    headers.host = KERNEL_AUTHORITY;
    if (req.socket.remoteAddress)
        headers["x-forwarded-for"] = normalizedRemoteAddress(req.socket.remoteAddress);
    const origin = req.headers.origin;
    if (typeof origin === "string" && origin) {
        try {
            headers.origin = `${new URL(origin).protocol}//${KERNEL_AUTHORITY}`;
        }
        catch {
            delete headers.origin;
        }
    }
    return headers;
}
import path from "node:path";
import { recordAudit } from "./audit.js";
import { authorize, assertCan, loadBusinessAgentActor, loadUserActor, isAction } from "./authz.js";
import { applyCaseAction, canCreateIntake, createIntake, getCase, listCases } from "./cases.js";
import { listMessages, listOwnConversations, listToolRecords, postAgentMessage, publicCustomerReply } from "./chat.js";
import { deskFor } from "./desk.js";
import { deskDirectory, deskWho, listDeskMessages, postDeskMessage, readDeskImage } from "./desk-mail.js";
import { hashPassword, verifyPassword } from "./crypto.js";
import { all, get, run, withTransaction } from "./db.js";
import { AppError, isAppError } from "./errors.js";
import { listSandbox, officeFile, readSourceExample, rollbackSandbox, saveSandbox, setSandboxClassification } from "./file-mirror.js";
import { extractUpload, MAX_UPLOAD_BYTES } from "./upload-extract.js";
import { createMirror, currentPointer, decideFileChangeReview, diffLines, readAuthorizedFile, requestFileChangeReview, restoreVersion, saveProposal, writeback } from "./files.js";
import { assertBindHost, isPrivateIpv4, lanIpv4 } from "./host.js";
import { decideKernelRequest, decideRequest, listGrants, listGrantsForAdmin, listQueue, listQueueForKernel, listSubjects, revokeGrant, revokeGrantForAdmin, submitCompanyIndex, submitGrantRequest, submitKernelCompanyIndex, submitKernelGrantRequest, } from "./access.js";
import { baseline, kernelDepartmentId, listCatalog, setPluginEnabled } from "./catalog.js";
import { USER } from "./fixtures.js";
import { queryForActor, queryForDepartment } from "./retrieval.js";
import { libraryFor } from "./vector-library.js";
import { applyMemoryScreen, dialMcp, judgeFinal, kernelCaller, listOps, listPluginSandbox, listRounds, mergeDepartmentMemory, openFinalRound, publishPlugin, registerMcp, reviewDepartmentMemory, sandboxRoster, submitFeedback, testPluginSandbox } from "./ops.js";
import { listAdminInvocations, listGateway, listGatewayForDepartment, routeCall } from "./tool-route.js";
import { searchKnowledge } from "./knowledge.js";
import { createMemory, createMemoryForKernel, searchMemory, searchMemoryForDepartment, withdrawMemory, withdrawMemoryForKernel } from "./memory.js";
import { runPresetQuery } from "./preset-sql.js";
import { findRepoRoot } from "./root.js";
import { issueSession, readSession } from "./session.js";
import { ownerHome, tryServeStatic } from "./static-site.js";
import { requiredText, requireUuid } from "./validate.js";
import { classifyFile } from "./classification.js";
import { listWorkflow, publishWorkflow, saveWorkflowDraft } from "./workflow.js";
let dummyHash = "";
const LOGIN_WINDOW_MS = 60_000;
const LOGIN_MAX_ATTEMPTS = 12;
function normalizedRemoteAddress(address) {
    return address.startsWith("::ffff:") ? address.slice(7) : address;
}
function createLoginLimiter() {
    const attempts = new Map();
    return {
        check(address) {
            const now = Date.now();
            if (attempts.size > 10_000) {
                for (const [key, item] of attempts) {
                    if (now - item.windowStartedAt >= LOGIN_WINDOW_MS)
                        attempts.delete(key);
                }
            }
            const entry = attempts.get(address);
            if (!entry || now - entry.windowStartedAt >= LOGIN_WINDOW_MS) {
                attempts.set(address, { windowStartedAt: now, attempts: 1 });
                return { allowed: true, retryAfterSeconds: 0 };
            }
            if (entry.attempts >= LOGIN_MAX_ATTEMPTS) {
                return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((LOGIN_WINDOW_MS - (now - entry.windowStartedAt)) / 1000)) };
            }
            entry.attempts += 1;
            return { allowed: true, retryAfterSeconds: 0 };
        },
        clear(address) { attempts.delete(address); },
    };
}
function dummyPasswordHash() {
    if (!dummyHash)
        dummyHash = hashPassword("unused-demo-timing");
    return dummyHash;
}
export function createApiServer(options) {
    assertBindHost(options.host);
    const sessionLoginLimiter = createLoginLimiter();
    return http.createServer((req, res) => {
        void handle(req, res, options, sessionLoginLimiter).catch((error) => {
            if (isAppError(error)) {
                send(res, error.status, { error: error.code, message: error.message }, req, options);
                return;
            }
            console.error("request_failed");
            send(res, 500, { error: "internal_error", message: "内部错误" }, req, options);
        });
    });
}
export async function listen(server, host, port = 0) {
    const bound = await bind(server, host, port);
    const extras = [];
    if (host === "127.0.0.1" || host === "::1") {
        const lan = lanIpv4();
        if (lan) {
            const extra = await bindLan(server, lan, bound);
            if (extra)
                extras.push(extra);
        }
        if (host === "127.0.0.1") {
            const extra = await bindLoopback6(server, bound);
            if (extra)
                extras.push(extra);
        }
    }
    if (extras.length > 0) {
        const originalClose = server.close.bind(server);
        server.close = ((callback) => {
            for (const extra of extras)
                extra.close();
            return originalClose(callback);
        });
    }
    return bound;
}
function bind(server, host, port) {
    assertBindHost(host);
    return new Promise((resolve, reject) => {
        const onError = (error) => {
            server.off("error", onError);
            reject(error);
        };
        server.once("error", onError);
        server.listen(port, host, () => {
            server.off("error", onError);
            const address = server.address();
            if (!address || typeof address === "string") {
                reject(new Error("端口绑定失败"));
                return;
            }
            resolve(address.port);
        });
    });
}
async function bindLan(server, lan, port) {
    const extra = http.createServer();
    for (const listener of server.listeners("request")) {
        extra.on("request", listener);
    }
    try {
        await bind(extra, lan, port);
        console.log(`http://${lan}:${port}`);
        return extra;
    }
    catch (error) {
        const message = error instanceof Error ? error.message : "绑定失败";
        console.error(`局域网 ${lan} 未监听：${message}`);
        return null;
    }
}
// localhost 常解析到 ::1，这个监听让 localhost:4310 与 127.0.0.1:4310 指向同一前端。
async function bindLoopback6(server, port) {
    const extra = http.createServer();
    for (const listener of server.listeners("request")) {
        extra.on("request", listener);
    }
    try {
        await bind(extra, "::1", port);
        console.log(`http://[::1]:${port}`);
        return extra;
    }
    catch (error) {
        const message = error instanceof Error ? error.message : "绑定失败";
        console.error(`IPv6 回环 [::1] 未监听：${message}`);
        return null;
    }
}
async function handle(req, res, options, sessionLoginLimiter) {
    const pathname = new URL(req.url ?? "/", "http://127.0.0.1").pathname;
    if (pathname === "/api/v1" || pathname.startsWith("/api/v1/")) {
        if (req.method === "POST" && pathname === "/api/v1/public/chat") {
            const incoming = await readJson(req);
            if (customerWriteIntent(incoming) || customerWriteIntent({ text: String(incoming.message ?? "") })) {
                send(res, 403, { error: "customer_question_only", message: "客户 Agent 只回答问题，不能执行订单或文件变更。" }, req, options);
                return;
            }
            const raw = Buffer.from(JSON.stringify(incoming));
            const headers = { ...req.headers, host: KERNEL_AUTHORITY, "content-length": String(raw.length) };
            delete headers.connection;
            delete headers["transfer-encoding"];
            if (req.socket.remoteAddress)
                headers["x-forwarded-for"] = normalizedRemoteAddress(req.socket.remoteAddress);
            if (typeof req.headers.origin === "string") {
                try {
                    headers.origin = `${new URL(req.headers.origin).protocol}//${KERNEL_AUTHORITY}`;
                }
                catch {
                    delete headers.origin;
                }
            }
            const proxy = http.request({ host: KERNEL_HOST, port: KERNEL_PORT, family: 4, method: "POST", path: req.url, headers }, (upstream) => {
                res.writeHead(upstream.statusCode ?? 502, upstream.headers);
                upstream.pipe(res);
            });
            proxy.on("error", () => {
                if (!res.headersSent)
                    send(res, 502, { error: "kernel_offline", message: "清排内核没有响应。" }, req, options);
            });
            proxy.end(raw);
            return;
        }
        if (req.method === "GET" && pathname === "/api/v1/state") {
            await proxyScopedState(req, res);
            return;
        }
        if (req.method === "POST" && pathname === "/api/v1/state/reset") {
            await proxyOwnerReset(req, res);
            return;
        }
        const handoff = /^\/api\/v1\/agents\/([^/]+)\/handoff$/.exec(pathname);
        if (req.method === "POST" && handoff) {
            await proxyGuardedHandoff(req, res, decodeURIComponent(handoff[1]));
            return;
        }
        if (req.method === "POST" && pathname === "/api/v1/studio/agents/it/chat") {
            await proxyItChat(req, res, options);
            return;
        }
        await proxyKernel(req, res);
        return;
    }
    if (options.staticRoot) {
        if (!pathname.startsWith("/api") && pathname !== "/health") {
            if (await redirectOwnerHome(req, res, pathname))
                return;
            tryServeStatic(req, res, options.staticRoot, options.entries ?? []);
            return;
        }
    }
    if (req.method === "OPTIONS") {
        send(res, 204, null, req, options);
        return;
    }
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const body = req.method === "GET" || req.method === "HEAD" ? null : await readJson(req);
    if (req.method === "GET" && url.pathname === "/health") {
        send(res, 200, { ok: true, host: options.host }, req, options);
        return;
    }
    if (req.method === "POST" && url.pathname === "/api/sessions") {
        const address = normalizedRemoteAddress(req.socket.remoteAddress ?? "unknown");
        const limited = sessionLoginLimiter.check(address);
        if (!limited.allowed) {
            res.setHeader("retry-after", String(limited.retryAfterSeconds));
            throw new AppError(429, "login_rate_limited", "登录尝试过多，请稍后再试");
        }
        const result = login(options, body ?? {});
        if (result.ok)
            sessionLoginLimiter.clear(address);
        send(res, 200, result, req, options);
        return;
    }
    if (req.method === "POST" && url.pathname === "/api/sessions/logout") {
        const signingOut = actorFrom(req, options);
        if (signingOut) {
            recordAudit(options.db, { actorType: "user", actorUserId: signingOut.userId, action: "session.logout", resourceType: "internal_user", resourceId: signingOut.userId, decision: "completed", metadata: { reasonCode: "logout" } });
        }
        send(res, 200, { ok: true }, req, options);
        return;
    }
    if (req.method === "POST" && url.pathname === "/api/public/customer-service") {
        if (customerWriteIntent(body ?? {})) {
            send(res, 403, { error: "customer_question_only", message: "客户 Agent 只回答问题，不能执行订单或文件变更。" }, req, options);
            return;
        }
        send(res, 200, await publicCustomerReply(options.db, options.dataRoot, body ?? {}), req, options);
        return;
    }
    if (url.pathname === "/api/sandbox/office" && req.method === "GET") {
        if (!localPeer(req))
            throw new AppError(403, "mirror_forbidden", "沙箱只接受本机或同一局域网");
        const actor = requireSandboxStaff(await sandboxActor(req, options));
        assertSandboxBox(options.db, actor, String(url.searchParams.get("box") ?? ""), false);
        const mirrorRoot = path.join(options.dataRoot, "sandbox-mirrors");
        const box = String(url.searchParams.get("box") ?? "");
        const id = String(url.searchParams.get("id") ?? "");
        const stored = listSandbox(mirrorRoot, box).find((item) => item.id === id);
        if (!stored || ["sensitive", "secret"].includes(stored.classification ?? "internal"))
            throw new AppError(403, "sandbox_download_restricted", "敏感级别文件不允许从沙箱导出");
        const packed = officeFile(mirrorRoot, box, id);
        res.writeHead(200, {
            "content-type": packed.type,
            "content-disposition": `attachment; filename="${encodeURIComponent(packed.name)}"`,
            "cache-control": "no-store",
        });
        res.end(packed.bytes);
        return;
    }
    if (url.pathname === "/api/sandbox/nodes" && req.method === "GET") {
        if (!localPeer(req))
            throw new AppError(403, "mirror_forbidden", "沙箱只接受本机或同一局域网");
        const actor = requireSandboxStaff(await sandboxActor(req, options));
        if (actor.principalClass !== "super_admin")
            throw new AppError(403, "admin_required", "只有管理员可以查看全部文件节点");
        const mirrorRoot = path.join(options.dataRoot, "sandbox-mirrors");
        const boxes = all(options.db, "SELECT box_id, owner_user_id FROM sandbox_boxes");
        const files = boxes.flatMap((box) => {
            try {
                return listSandbox(mirrorRoot, box.box_id).map((file) => ({ ...file, box: box.box_id, owner: box.owner_user_id }));
            }
            catch {
                return [];
            }
        });
        files.sort((a, b) => (b.versions[b.head]?.at ?? 0) - (a.versions[a.head]?.at ?? 0));
        send(res, 200, { files }, req, options);
        return;
    }
    if (url.pathname === "/api/sandbox/source" && req.method === "GET") {
        if (!localPeer(req))
            throw new AppError(403, "mirror_forbidden", "沙箱只接受本机或同一局域网");
        requireSandboxStaff(await sandboxActor(req, options));
        const name = String(url.searchParams.get("name") ?? "");
        send(res, 200, readSourceExample(path.join(findRepoRoot(), "examples"), name), req, options);
        return;
    }
    if (url.pathname === "/api/sandbox/mirror") {
        if (!localPeer(req))
            throw new AppError(403, "mirror_forbidden", "沙箱只接受本机或同一局域网");
        const actor = requireSandboxStaff(await sandboxActor(req, options));
        const mirrorRoot = path.join(options.dataRoot, "sandbox-mirrors");
        if (req.method === "GET") {
            const box = String(url.searchParams.get("box") ?? "");
            assertSandboxBox(options.db, actor, box, false);
            send(res, 200, { files: listSandbox(mirrorRoot, box) }, req, options);
            return;
        }
        if (req.method === "POST" && body) {
            const op = String(body.op ?? "");
            if (op === "save") {
                assertSandboxBox(options.db, actor, String(body.box ?? ""), true);
                send(res, 200, await saveSandbox(mirrorRoot, {
                    box: String(body.box ?? ""),
                    id: typeof body.id === "string" ? body.id : undefined,
                    folder: String(body.folder ?? ""),
                    name: String(body.name ?? ""),
                    orderId: typeof body.orderId === "string" ? body.orderId : "",
                    sourceName: typeof body.sourceName === "string" ? body.sourceName : "",
                    text: typeof body.text === "string" ? body.text : "",
                    author: actor.username,
                }), req, options);
                return;
            }
            if (op === "rollback") {
                assertSandboxBox(options.db, actor, String(body.box ?? ""), false);
                send(res, 200, await rollbackSandbox(mirrorRoot, {
                    box: String(body.box ?? ""),
                    id: String(body.id ?? ""),
                    version: Number(body.version),
                }), req, options);
                return;
            }
            if (op === "classify") {
                assertSandboxBox(options.db, actor, String(body.box ?? ""), false);
                const box = String(body.box ?? "");
                const id = String(body.id ?? "");
                const currentFile = listSandbox(mirrorRoot, box).find((item) => item.id === id);
                if (!currentFile)
                    throw new AppError(404, "mirror_missing", "没有这份沙箱副本");
                const text = currentFile.versions[currentFile.head]?.text ?? currentFile.versions.at(-1)?.text ?? "";
                const result = await classifyFile(currentFile.name, "text/plain", Buffer.from(text, "utf8"), currentFile.classification ?? "internal");
                await setSandboxClassification(mirrorRoot, box, id, result);
                send(res, 200, result, req, options);
                return;
            }
            if (op === "upload") {
                const box = String(body.box ?? "");
                assertSandboxBox(options.db, actor, box, true);
                const orderId = typeof body.orderId === "string" ? body.orderId : "";
                const items = Array.isArray(body.files) ? body.files : [];
                if (!items.length)
                    throw new AppError(400, "upload_empty", "先选择要上传的文件");
                if (items.length > 20)
                    throw new AppError(400, "upload_count", "一次最多上传 20 个文件");
                const files = [];
                const failed = [];
                for (const item of items) {
                    const itemName = typeof item?.name === "string" ? item.name : "";
                    try {
                        if (typeof item?.data !== "string" || !item.data)
                            throw new AppError(400, "upload_empty", "文件是空的");
                        const bytes = Buffer.from(item.data, "base64");
                        if (!bytes.length)
                            throw new AppError(400, "upload_empty", "文件是空的");
                        if (bytes.length > MAX_UPLOAD_BYTES)
                            throw new AppError(413, "upload_size", "单个文件不能超过 1 MB");
                        const text = extractUpload(itemName, bytes);
                        const saved = await saveSandbox(mirrorRoot, {
                            box,
                            folder: "user",
                            name: itemName.trim(),
                            orderId,
                            sourceName: "",
                            text,
                            author: actor.username,
                        });
                        try {
                            const classified = await classifyFile(saved.file.name, "text/plain", Buffer.from(text, "utf8"), saved.file.classification ?? "internal");
                            await setSandboxClassification(mirrorRoot, box, saved.file.id, classified);
                            saved.file.classification = classified.classification;
                            saved.file.classificationSuggestion = classified.suggestion;
                        }
                        catch {
                            /* 分类失败不影响文件上传，服务端默认按 internal 保护 */
                        }
                        files.push(saved.file);
                    }
                    catch (error) {
                        failed.push({ name: itemName, message: error instanceof AppError ? error.message : "文件没有上传" });
                    }
                }
                if (!files.length) {
                    const first = failed[0];
                    throw new AppError(400, "upload_failed", first ? `${first.name || "文件"}：${first.message}` : "文件没有上传");
                }
                send(res, 200, { files, failed }, req, options);
                return;
            }
            throw new AppError(400, "unknown_action", "没有这个沙箱动作");
        }
    }
    if (url.pathname === "/api/desk/directory" || url.pathname === "/api/desk/messages" || url.pathname === "/api/desk/image") {
        const who = await deskWho(typeof req.headers.cookie === "string" ? req.headers.cookie : undefined);
        if (!who)
            throw new AppError(401, "unauthenticated", "需要登录");
        if (req.method === "GET" && url.pathname === "/api/desk/directory") {
            send(res, 200, deskDirectory(who), req, options);
            return;
        }
        if (req.method === "GET" && url.pathname === "/api/desk/messages") {
            send(res, 200, listDeskMessages(options.dataRoot, who, String(url.searchParams.get("room") ?? "")), req, options);
            return;
        }
        if (req.method === "GET" && url.pathname === "/api/desk/image") {
            const image = readDeskImage(options.dataRoot, who, String(url.searchParams.get("id") ?? ""));
            res.writeHead(200, {
                "content-type": image.type,
                "cache-control": "private, no-store",
                "x-content-type-options": "nosniff",
            });
            res.end(image.bytes);
            return;
        }
        if (req.method === "POST" && url.pathname === "/api/desk/messages" && body) {
            const image = body.image && typeof body.image === "object" ? body.image : null;
            const posted = await postDeskMessage(options.dataRoot, who, typeof req.headers.cookie === "string" ? req.headers.cookie : undefined, String(body.room ?? ""), String(body.text ?? ""), image);
            send(res, 201, posted, req, options);
            return;
        }
        throw new AppError(405, "method_not_allowed", "这个消息接口不接受这个方法");
    }
    const actor = actorFrom(req, options);
    if (!actor) {
        const kernel = isStaffSurface(req.method ?? "GET", url.pathname) ? await kernelEmployee(req.headers.cookie) : null;
        if (!kernel)
            throw new AppError(401, "unauthenticated", "需要登录");
        const result = await dispatchKernel(options, kernel, req.method ?? "GET", url, body ?? {}, typeof req.headers.cookie === "string" ? req.headers.cookie : "");
        send(res, result.status, result.body, req, options);
        return;
    }
    const result = await dispatch(options, actor, req.method ?? "GET", url, body ?? {}, typeof req.headers.cookie === "string" ? req.headers.cookie : "");
    if (result.raw) {
        applyCors(req, res, options.corsOrigins);
        res.writeHead(result.status, {
            "content-type": result.contentType ?? "application/octet-stream",
            "content-disposition": result.disposition ?? "attachment",
            "cache-control": "no-store",
            "x-content-type-options": "nosniff",
        });
        res.end(result.raw);
        return;
    }
    send(res, result.status, result.body, req, options);
}
async function redirectOwnerHome(req, res, pathname) {
    if ((req.method !== "GET" && req.method !== "HEAD") || !ownerHome(pathname))
        return false;
    const cookie = typeof req.headers.cookie === "string" ? req.headers.cookie : "";
    if (!cookie)
        return false;
    const me = await kernelJson("/api/v1/auth/me", cookie);
    if (me?.user?.role !== "owner")
        return false;
    res.writeHead(302, { location: "/workspace/admin/", "cache-control": "no-store" });
    res.end();
    return true;
}
function login(options, body) {
    const username = typeof body.username === "string" ? body.username : "";
    const password = typeof body.password === "string" ? body.password : "";
    const user = get(options.db, "SELECT id, username, display_name, principal_class, status FROM internal_users WHERE username = ?", username);
    const credential = user
        ? get(options.db, "SELECT password_hash FROM user_credentials WHERE user_id = ?", user.id)
        : undefined;
    const valid = verifyPassword(password, credential?.password_hash ?? dummyPasswordHash());
    if (!user || user.status !== "active" || !credential || !valid) {
        recordAudit(options.db, {
            actorType: user ? "user" : "system",
            actorUserId: user?.id ?? null,
            action: "session.login",
            resourceType: "internal_user",
            resourceId: user?.id ?? null,
            decision: "denied",
            metadata: { reasonCode: "invalid_credentials" },
        });
        throw new AppError(401, "invalid_credentials", "用户名或口令不正确");
    }
    const session = issueSession(options.secret, user.id, options.ttlSeconds);
    recordAudit(options.db, {
        actorType: "user",
        actorUserId: user.id,
        action: "session.login",
        resourceType: "internal_user",
        resourceId: user.id,
        decision: "allowed",
        metadata: { reasonCode: "allow" },
    });
    return { token: session.token, expiresAt: session.expiresAt, username: user.username, displayName: user.display_name, principalClass: user.principal_class };
}
function isStaffSurface(method, pathname) {
    if (method === "GET" && (pathname === "/api/catalog" || pathname === "/api/baseline" || pathname === "/api/memory"))
        return true;
    if (method === "POST" && pathname === "/api/memory")
        return true;
    if (method === "POST" && /^\/api\/memory\/[^/]+\/withdraw$/.test(pathname))
        return true;
    if (pathname === "/api/retrieval/library" && method === "GET")
        return true;
    if (pathname === "/api/retrieval/query" && (method === "GET" || method === "POST"))
        return true;
    if (pathname === "/api/retrieval/promote" && method === "POST")
        return true;
    if (pathname === "/api/access/queue" && method === "GET")
        return true;
    if (pathname === "/api/access/subjects" && method === "GET")
        return true;
    if (pathname === "/api/access/requests" && method === "POST")
        return true;
    if (method === "POST" && /^\/api\/access\/queue\/[0-9a-f-]{36}\/decide$/i.test(pathname))
        return true;
    if (pathname === "/api/admin/grants" && (method === "GET" || method === "POST"))
        return true;
    if (method === "POST" && /^\/api\/admin\/grants\/[0-9a-f-]{36}\/revoke$/i.test(pathname))
        return true;
    if (pathname === "/api/tools/gateway" && method === "GET")
        return true;
    if (pathname === "/api/ops/logs" && method === "GET")
        return true;
    if (pathname === "/api/ops/feedback" && method === "POST")
        return true;
    if (pathname === "/api/workflow/round" && method === "GET")
        return true;
    if (pathname === "/api/workflow/final" && method === "POST")
        return true;
    if (pathname === "/api/workflow/judge" && method === "POST")
        return true;
    if (pathname === "/api/admin/memory/merge" && method === "POST")
        return true;
    if (pathname === "/api/admin/memory/review" && method === "POST")
        return true;
    if (pathname === "/api/admin/memory/apply" && method === "POST")
        return true;
    if (pathname === "/api/it/mcp" && method === "POST")
        return true;
    if (pathname === "/api/it/mcp/dial" && method === "POST")
        return true;
    if (pathname === "/api/it/publish" && method === "POST")
        return true;
    if (pathname === "/api/it/sandbox" && (method === "GET" || method === "POST"))
        return true;
    return false;
}
async function kernelEmployee(cookie) {
    if (!cookie?.includes("ma_sid="))
        return null;
    const body = await kernelJson("/api/v1/auth/me", cookie, 2000);
    const user = body?.user;
    const role = String(user?.role ?? "").toLowerCase();
    if (!user || (role !== "employee" && role !== "owner"))
        return null;
    const origin = `${user.name || "员工"} · ${user.deptName || user.deptId || ""}`.slice(0, 80);
    return { role, deptId: user.deptId || "", origin };
}
async function dispatchKernel(options, staff, method, url, body, cookie = "") {
    const db = options.db;
    if (method === "GET" && url.pathname === "/api/catalog")
        return { status: 200, body: listCatalog(db) };
    if (method === "GET" && url.pathname === "/api/baseline")
        return { status: 200, body: baseline() };
    const governed = await governKernel(options, staff, method, url, body, cookie);
    if (governed)
        return governed;
    const departmentId = kernelDepartmentId(staff.deptId);
    if (staff.role !== "employee" || !departmentId)
        throw new AppError(403, "memory_scope", "记忆只开放给已映射的部门员工。");
    if (method === "GET" && url.pathname === "/api/memory") {
        return { status: 200, body: searchMemoryForDepartment(db, departmentId, url.searchParams.get("q") ?? "", staff.origin) };
    }
    if (method === "POST" && url.pathname === "/api/memory")
        return { status: 201, body: createMemoryForKernel(db, staff.deptId, staff.origin, body) };
    const memoryWithdraw = /^\/api\/memory\/([^/]+)\/withdraw$/.exec(url.pathname);
    if (memoryWithdraw && method === "POST") {
        return { status: 200, body: withdrawMemoryForKernel(db, staff.deptId, requireUuid(memoryWithdraw[1], "记忆"), staff.origin) };
    }
    throw new AppError(404, "not_found", "没有这个接口");
}
function actorFrom(req, options) {
    const header = req.headers.authorization;
    if (!header?.startsWith("Bearer "))
        return null;
    const userId = readSession(options.secret, header.slice(7));
    if (!userId)
        return null;
    return loadUserActor(options.db, userId);
}
function requireSandboxStaff(actor) {
    if (!actor || actor.agentId || !["employee", "super_admin"].includes(actor.principalClass)) {
        throw new AppError(401, "sandbox_auth_required", "沙箱镜像需要员工登录");
    }
    return actor;
}
async function sandboxActor(req, options) {
    const bearer = actorFrom(req, options);
    if (bearer)
        return bearer;
    const staff = await deskWho(typeof req.headers.cookie === "string" ? req.headers.cookie : undefined);
    if (!staff)
        return null;
    return {
        userId: staff.staffId,
        username: staff.name,
        principalClass: staff.role === "owner" ? "super_admin" : "employee",
    };
}
function assertSandboxBox(db, actor, box, create) {
    const id = requireUuid(box, "沙箱");
    const owner = get(db, "SELECT owner_user_id FROM sandbox_boxes WHERE box_id = ?", id);
    if (!owner && create) {
        run(db, "INSERT OR IGNORE INTO sandbox_boxes (box_id, owner_user_id) VALUES (?, ?)", id, actor.userId);
        const inserted = get(db, "SELECT owner_user_id FROM sandbox_boxes WHERE box_id = ?", id);
        if (!inserted)
            throw new AppError(500, "sandbox_owner_missing", "沙箱归属未能保存");
        if (actor.principalClass !== "super_admin" && inserted.owner_user_id !== actor.userId)
            throw new AppError(403, "sandbox_owner_mismatch", "这份沙箱属于其他员工");
        return;
    }
    if (!owner)
        throw new AppError(404, "sandbox_missing", "沙箱不存在");
    if (actor.principalClass !== "super_admin" && owner.owner_user_id !== actor.userId)
        throw new AppError(403, "sandbox_owner_mismatch", "这份沙箱属于其他员工");
}
async function dispatch(options, actor, method, url, body, cookie = "") {
    const db = options.db;
    if (method === "GET" && url.pathname === "/api/catalog")
        return { status: 200, body: listCatalog(db) };
    if (method === "GET" && url.pathname === "/api/baseline")
        return { status: 200, body: baseline() };
    if (method === "GET" && url.pathname === "/api/memory")
        return { status: 200, body: searchMemory(db, actor, url.searchParams.get("q") ?? "") };
    if (method === "POST" && url.pathname === "/api/memory")
        return { status: 201, body: createMemory(db, actor, body) };
    const memoryWithdraw = /^\/api\/memory\/([^/]+)\/withdraw$/.exec(url.pathname);
    if (memoryWithdraw && method === "POST")
        return { status: 200, body: withdrawMemory(db, actor, requireUuid(memoryWithdraw[1], "记忆")) };
    const pluginSwitch = /^\/api\/admin\/plugins\/([a-z0-9-]{1,40})$/.exec(url.pathname);
    if (pluginSwitch && method === "POST") {
        if (typeof body.enabled !== "boolean")
            throw new AppError(400, "invalid_field", "需要 enabled");
        return { status: 200, body: setPluginEnabled(db, actor, pluginSwitch[1], body.enabled) };
    }
    if (method === "GET" && url.pathname === "/api/session") {
        const profile = profileOf(db, actor.userId);
        return { status: 200, body: profile };
    }
    if (method === "POST" && url.pathname === "/api/authorize")
        return { status: 200, body: authorizeRequest(db, actor, body) };
    if (method === "POST" && url.pathname === "/api/files/classify") {
        if (actor.agentId || !["employee", "super_admin"].includes(actor.principalClass))
            throw new AppError(403, "classification_forbidden", "仅员工可以发起文件分类");
        const assetId = requireUuid(body.assetId, "文件");
        const versionId = requireUuid(body.versionId, "版本");
        const file = readAuthorizedFile(db, options.dataRoot, actor, assetId, versionId);
        const current = get(db, "SELECT classification, media_type FROM file_assets WHERE id = ?", assetId);
        if (!current)
            throw new AppError(404, "file_not_found", "文件不存在");
        const result = await classifyFile(file.name, current.media_type, file.bytes, current.classification);
        withTransaction(db, () => {
            run(db, "UPDATE file_assets SET classification = ? WHERE id = ?", result.classification, assetId);
            run(db, "UPDATE knowledge_documents SET classification = ? WHERE file_asset_id = ?", result.classification, assetId);
            run(db, "UPDATE knowledge_chunks SET classification = ? WHERE knowledge_document_id IN (SELECT id FROM knowledge_documents WHERE file_asset_id = ?)", result.classification, assetId);
        });
        return { status: 200, body: result };
    }
    if (method === "GET" && url.pathname === "/api/tasks")
        return { status: 200, body: { canCreateIntake: canCreateIntake(db, actor), cases: listCases(db, actor) } };
    if (method === "POST" && url.pathname === "/api/intakes") {
        return { status: 201, body: createIntake(db, actor, { customerLabel: body.customerLabel, requirementText: body.requirementText }) };
    }
    const caseMatch = /^\/api\/cases\/([^/]+)$/.exec(url.pathname);
    if (caseMatch && method === "GET")
        return { status: 200, body: getCase(db, actor, requireUuid(caseMatch[1], "案例")) };
    const actionMatch = /^\/api\/cases\/([^/]+)\/actions$/.exec(url.pathname);
    if (actionMatch && method === "POST") {
        const acting = body.asAgentId ? loadBusinessAgentActor(db, requireUuid(body.asAgentId, "Agent"), actor.userId) : actor;
        return { status: 200, body: applyCaseAction(db, options.dataRoot, acting, requireUuid(actionMatch[1], "案例"), body) };
    }
    if (method === "GET" && url.pathname === "/api/knowledge/search") {
        const result = searchKnowledge(db, options.dataRoot, actor, url.searchParams.get("q") ?? "");
        recordAudit(db, { actorType: "user", actorUserId: actor.userId, action: "knowledge.search", resourceType: "knowledge_document", decision: "completed", metadata: { count: result.count, ids: result.results.map((item) => item.id) } });
        return { status: 200, body: result };
    }
    if (method === "GET" && url.pathname === "/api/audit") {
        assertCan(db, actor, { action: "read", resourceType: "audit_event", resourceId: null });
        return { status: 200, body: { events: recentAudit(db) } };
    }
    if (method === "GET" && url.pathname === "/api/admin/workflow")
        return { status: 200, body: listWorkflow(db, actor) };
    if (method === "POST" && url.pathname === "/api/admin/workflow/versions")
        return { status: 201, body: saveWorkflowDraft(db, actor, body.prompts) };
    const publishMatch = /^\/api\/admin\/workflow\/versions\/([^/]+)\/publish$/.exec(url.pathname);
    if (publishMatch && method === "POST") {
        publishWorkflow(db, actor, requireUuid(publishMatch[1], "工作流"));
        return { status: 200, body: { ok: true } };
    }
    if (method === "GET" && url.pathname === "/api/retrieval/library") {
        return { status: 200, body: libraryFor(db, actor.username, { deptCode: null, owner: actor.principalClass === "super_admin" && !actor.agentId }) };
    }
    const ops = await handleOps(options, { owner: actor.principalClass === "super_admin" && !actor.agentId, dept: "", label: actor.username, userId: actor.userId }, method, url, body, cookie);
    if (ops)
        return ops;
    if (method === "GET" && url.pathname === "/api/retrieval/query") {
        return { status: 200, body: queryForActor(db, options.dataRoot, actor, url.searchParams.get("q") ?? "") };
    }
    if (method === "POST" && url.pathname === "/api/retrieval/query") {
        return { status: 200, body: queryForActor(db, options.dataRoot, actor, String(body.question ?? "")) };
    }
    if (method === "POST" && url.pathname === "/api/retrieval/promote") {
        return { status: 202, body: submitCompanyIndex(db, actor, requireUuid(body.memoryId, "记忆"), requiredText(body.reason, "原因", 200)) };
    }
    if (method === "GET" && url.pathname === "/api/access/queue")
        return { status: 200, body: listQueue(db, actor) };
    if (method === "GET" && url.pathname === "/api/access/subjects")
        return { status: 200, body: listSubjects(db) };
    if (method === "POST" && url.pathname === "/api/access/requests") {
        const created = submitGrantRequest(db, actor, body);
        return { status: created.status === "pending" ? 202 : 201, body: created };
    }
    const accessDecision = /^\/api\/access\/queue\/([^/]+)\/decide$/.exec(url.pathname);
    if (accessDecision && method === "POST") {
        const decision = body.decision === "approve" ? "approve" : body.decision === "reject" ? "reject" : "";
        if (!decision)
            throw new AppError(400, "invalid_field", "决定只能是批准或拒绝。");
        const outcome = decideRequest(db, actor, requireUuid(accessDecision[1], "申请"), decision, String(body.note ?? ""));
        return { status: 200, body: finishDecision(db, options.dataRoot, outcome) };
    }
    if (method === "GET" && url.pathname === "/api/admin/grants")
        return { status: 200, body: listGrants(db, actor) };
    if (method === "POST" && url.pathname === "/api/admin/grants") {
        if (actor.principalClass !== "super_admin" || actor.agentId) {
            throw new AppError(403, "approval_admin_only", "只有管理员能直接授予权限。员工请走申请队列。");
        }
        const created = submitGrantRequest(db, actor, body);
        return { status: created.status === "pending" ? 202 : 201, body: created };
    }
    const revokeGrantMatch = /^\/api\/admin\/grants\/([^/]+)\/revoke$/.exec(url.pathname);
    if (revokeGrantMatch && method === "POST") {
        return { status: 200, body: revokeGrant(db, actor, requireUuid(revokeGrantMatch[1], "授权"), requiredText(body.reason, "原因", 200)) };
    }
    if (method === "GET" && url.pathname === "/api/tools/gateway")
        return { status: 200, body: listGateway(db, actor) };
    if (method === "GET" && url.pathname === "/api/support")
        return { status: 200, body: supportView(db, actor) };
    if (method === "GET" && url.pathname === "/api/agents")
        return { status: 200, body: { agents: listAgents(db, actor) } };
    if (method === "GET" && url.pathname === "/api/desk")
        return { status: 200, body: deskFor(db, actor) };
    const messageMatch = /^\/api\/agents\/([^/]+)\/messages$/.exec(url.pathname);
    if (messageMatch && method === "POST") {
        return { status: 201, body: await postAgentMessage(db, options.dataRoot, actor, requireUuid(messageMatch[1], "Agent"), body) };
    }
    if (method === "GET" && url.pathname === "/api/conversations")
        return { status: 200, body: listOwnConversations(db, actor) };
    const threadMatch = /^\/api\/conversations\/([^/]+)\/messages$/.exec(url.pathname);
    if (threadMatch && method === "GET")
        return { status: 200, body: listMessages(db, actor, requireUuid(threadMatch[1], "会话")) };
    if (method === "POST" && url.pathname === "/api/tools/route") {
        return {
            status: 200,
            body: routeCall(db, actor, {
                kind: typeof body.kind === "string" ? body.kind : undefined,
                name: typeof body.name === "string" ? body.name : undefined,
                args: body.args,
                taskId: typeof body.taskId === "string" ? body.taskId : null,
            }, options.dataRoot),
        };
    }
    const toolMatch = /^\/api\/cases\/([^/]+)\/tools$/.exec(url.pathname);
    if (toolMatch && method === "GET")
        return { status: 200, body: listToolRecords(db, actor, requireUuid(toolMatch[1], "案例")) };
    if (method === "POST" && url.pathname === "/api/preset-sql") {
        if ("sql" in body || "statement" in body)
            throw new AppError(400, "raw_sql_rejected", "不接受任意 SQL");
        const params = body.params;
        if (!params || typeof params !== "object" || Array.isArray(params))
            throw new AppError(400, "invalid_preset_params", "预置查询参数不匹配");
        const stringParams = {};
        for (const [key, value] of Object.entries(params)) {
            if (typeof value !== "string")
                throw new AppError(400, "invalid_preset_params", "预置查询参数不匹配");
            stringParams[key] = value;
        }
        return { status: 200, body: runPresetQuery(db, actor, String(body.name ?? ""), stringParams) };
    }
    const lifeMatch = /^\/api\/files\/([^/]+)\/lifecycle$/.exec(url.pathname);
    if (lifeMatch && method === "POST")
        return { status: 200, body: fileLifecycle(db, options.dataRoot, actor, requireUuid(lifeMatch[1], "文件"), body) };
    const fileReviewsMatch = /^\/api\/files\/([^/]+)\/reviews$/.exec(url.pathname);
    if (fileReviewsMatch && method === "GET") {
        const assetId = requireUuid(fileReviewsMatch[1], "文件");
        assertCan(db, actor, { action: "read", resourceType: "file_asset", resourceId: assetId });
        return {
            status: 200,
            body: {
                reviews: all(db, `SELECT id, proposal_version_id AS versionId, expected_source_version_id AS expectedSourceVersionId,
                  change_kind AS changeKind, requested_by AS requestedBy, requested_at AS requestedAt,
                  status, decided_by AS decidedBy, decided_at AS decidedAt, decision_note AS decisionNote
           FROM file_change_approvals WHERE file_asset_id = ? ORDER BY requested_at DESC`, assetId),
            },
        };
    }
    if (method === "POST" && url.pathname === "/api/sessions/logout") {
        return { status: 200, body: { ok: true } };
    }
    const downloadMatch = /^\/api\/files\/([^/]+)\/versions\/([^/]+)$/.exec(url.pathname);
    if (downloadMatch && method === "GET") {
        const file = readAuthorizedFile(db, options.dataRoot, actor, requireUuid(downloadMatch[1], "文件"), requireUuid(downloadMatch[2], "版本"));
        return { status: 200, raw: file.bytes, contentType: "application/octet-stream", disposition: `attachment; filename="download"; filename*=UTF-8''${encodeURIComponent(file.name)}` };
    }
    const diffMatch = /^\/api\/files\/([^/]+)\/diff$/.exec(url.pathname);
    if (diffMatch && method === "GET") {
        const assetId = requireUuid(diffMatch[1], "文件");
        const from = readAuthorizedFile(db, options.dataRoot, actor, assetId, requireUuid(url.searchParams.get("from"), "版本"));
        const to = readAuthorizedFile(db, options.dataRoot, actor, assetId, requireUuid(url.searchParams.get("to"), "版本"));
        return { status: 200, body: { diff: diffLines(from.bytes.toString("utf8"), to.bytes.toString("utf8")) } };
    }
    throw new AppError(404, "not_found", "没有这个接口");
}
function authorizeRequest(db, actor, body) {
    const action = String(body.action ?? "");
    if (!isAction(action))
        throw new AppError(400, "invalid_action", "动作无效");
    return authorize(db, actor, {
        action,
        resourceType: String(body.resourceType ?? ""),
        resourceId: typeof body.resourceId === "string" ? body.resourceId : null,
        operation: typeof body.operation === "string" ? body.operation : null,
        workflowPrerequisiteSatisfied: body.workflowPrerequisiteSatisfied === true,
    });
}
function profileOf(db, userId) {
    const user = get(db, "SELECT username, display_name, principal_class FROM internal_users WHERE id = ?", userId);
    const memberships = all(db, `SELECT d.code, m.membership_role FROM department_memberships m JOIN departments d ON d.id = m.department_id WHERE m.user_id = ?`, userId);
    return { username: user?.username, displayName: user?.display_name, principalClass: user?.principal_class, memberships, note: "部门职务不授予权限。" };
}
function recentAudit(db) {
    return all(db, `SELECT occurred_at, actor_type, action, resource_type, decision, metadata_redacted FROM audit_events ORDER BY occurred_at DESC LIMIT 100`);
}
async function governKernel(options, staff, method, url, body, cookie = "") {
    const db = options.db;
    const owner = staff.role === "owner";
    const departmentId = kernelDepartmentId(staff.deptId);
    if (method === "GET" && url.pathname === "/api/retrieval/library") {
        return { status: 200, body: libraryFor(db, staff.origin, { deptCode: owner ? null : staff.deptId, owner }) };
    }
    if (method === "GET" && url.pathname === "/api/retrieval/query") {
        return { status: 200, body: queryForDepartment(db, options.dataRoot, departmentId, url.searchParams.get("q") ?? "", staff.origin, owner ? null : staff.deptId, owner) };
    }
    if (method === "POST" && url.pathname === "/api/retrieval/query") {
        return { status: 200, body: queryForDepartment(db, options.dataRoot, departmentId, String(body.question ?? ""), staff.origin, owner ? null : staff.deptId, owner) };
    }
    const ops = await handleOps(options, kernelCaller(owner, staff.deptId, staff.origin), method, url, body, cookie);
    if (ops)
        return ops;
    if (method === "POST" && url.pathname === "/api/retrieval/promote") {
        if (owner || !departmentId)
            throw new AppError(403, "memory_scope", "公司索引申请由部门员工提交，管理员只负责批准。");
        return {
            status: 202,
            body: submitKernelCompanyIndex(db, staff.origin, staff.deptId, departmentId, requireUuid(body.memoryId, "记忆"), requiredText(body.reason, "原因", 200)),
        };
    }
    if (method === "GET" && url.pathname === "/api/access/queue")
        return { status: 200, body: listQueueForKernel(db, owner, staff.origin, staff.deptId) };
    if (method === "GET" && url.pathname === "/api/access/subjects")
        return { status: 200, body: listSubjects(db) };
    if (method === "POST" && url.pathname === "/api/access/requests") {
        if (owner)
            throw new AppError(403, "approval_admin_only", "管理员直接在队列里批准，不给自己再提交一条申请。");
        return { status: 202, body: submitKernelGrantRequest(db, staff.origin, staff.deptId, body) };
    }
    const accessDecision = /^\/api\/access\/queue\/([^/]+)\/decide$/.exec(url.pathname);
    if (accessDecision && method === "POST") {
        const decision = body.decision === "approve" ? "approve" : body.decision === "reject" ? "reject" : "";
        if (!decision)
            throw new AppError(400, "invalid_field", "决定只能是批准或拒绝。");
        const outcome = decideKernelRequest(db, requireUuid(accessDecision[1], "申请"), decision, String(body.note ?? ""), staff.origin, staff.deptId, owner);
        return { status: 200, body: finishDecision(db, options.dataRoot, outcome) };
    }
    if (method === "GET" && url.pathname === "/api/admin/grants") {
        if (!owner)
            throw new AppError(403, "approval_admin_only", "授权清单只给管理员。");
        return { status: 200, body: listGrantsForAdmin(db) };
    }
    if (method === "POST" && url.pathname === "/api/admin/grants") {
        if (!owner)
            throw new AppError(403, "approval_admin_only", "只有管理员能直接授予低风险权限。");
        const actor = loadUserActor(db, USER.super);
        if (!actor)
            throw new AppError(403, "approval_admin_only", "管理员身份没有就绪。");
        const created = submitGrantRequest(db, actor, body);
        return { status: created.status === "pending" ? 202 : 201, body: created };
    }
    const revokeGrantMatch = /^\/api\/admin\/grants\/([^/]+)\/revoke$/.exec(url.pathname);
    if (revokeGrantMatch && method === "POST") {
        if (!owner)
            throw new AppError(403, "approval_admin_only", "只有管理员能撤销授权。");
        return { status: 200, body: revokeGrantForAdmin(db, requireUuid(revokeGrantMatch[1], "授权"), USER.super, staff.origin, requiredText(body.reason, "原因", 200)) };
    }
    if (method === "GET" && url.pathname === "/api/tools/gateway") {
        if (!owner)
            return { status: 200, body: listGatewayForDepartment(db, departmentId) };
        const actor = loadUserActor(db, USER.super);
        if (!actor)
            throw new AppError(403, "approval_admin_only", "工具清单还不能读取。");
        return { status: 200, body: { ...listGateway(db, actor), invocations: listAdminInvocations(db, actor).invocations } };
    }
    return null;
}
function finishDecision(db, dataRoot, outcome) {
    if (!outcome.tool || outcome.status !== "approved")
        return { id: outcome.id, status: outcome.status, tool: null };
    const actor = loadUserActor(db, outcome.tool.userId);
    if (!actor)
        return { id: outcome.id, status: outcome.status, tool: null };
    const tool = routeCall(db, actor, { kind: "tool", name: outcome.tool.code, args: outcome.tool.args, approvalToken: outcome.id }, dataRoot);
    return { id: outcome.id, status: outcome.status, tool };
}
function supportView(db, actor) {
    const row = get(db, `SELECT d.code, d.id FROM permission_grants g
     JOIN departments d ON d.id = g.resource_id
     WHERE g.subject_type = 'user' AND g.subject_id = ? AND g.resource_type = 'support_scope'
       AND g.action = 'read' AND g.effect = 'allow' AND g.revoked_at IS NULL LIMIT 1`, actor.userId);
    if (!row)
        throw new AppError(403, "no_matching_allow", "拒绝访问");
    assertCan(db, actor, { action: "read", resourceType: "support_scope", resourceId: row.id });
    return { scope: row.code };
}
function listAgents(db, actor) {
    return all(db, `SELECT a.id, a.code, a.name, a.agent_class, a.owner_department_id, d.code AS department_code
    FROM agents a LEFT JOIN departments d ON d.id = a.owner_department_id
    WHERE a.agent_class = 'business' ORDER BY a.code`).filter((row) => actor.principalClass === "super_admin" || authorize(db, actor, { action: "read", resourceType: "department_work", resourceId: row.owner_department_id }, { audit: false }).allowed);
}
function fileLifecycle(db, dataRoot, actor, assetId, body) {
    const op = String(body.op ?? "");
    if (op === "mirror")
        return { versionId: createMirror(db, dataRoot, actor, assetId, requireUuid(body.taskId, "任务")) };
    if (op === "proposal")
        return { versionId: saveProposal(db, dataRoot, actor, assetId, requireUuid(body.taskId, "任务"), requiredText(body.text, "提案正文", 20000)) };
    if (op === "writeback")
        return { versionId: writeback(db, dataRoot, actor, assetId, requireUuid(body.proposalVersionId, "提案"), requireUuid(body.expectedSourceVersionId, "源版本")) };
    if (op === "restore")
        return { versionId: restoreVersion(db, dataRoot, actor, assetId, requireUuid(body.versionId, "版本"), requireUuid(body.expectedSourceVersionId, "源版本")) };
    if (op === "request-review") {
        const changeKind = body.changeKind === "writeback" || body.changeKind === "restore" ? body.changeKind : "";
        if (!changeKind)
            throw new AppError(400, "invalid_review_kind", "审核类型无效");
        const approvalId = requestFileChangeReview(db, actor, assetId, requireUuid(body.versionId, "版本"), requireUuid(body.expectedSourceVersionId, "源版本"), changeKind);
        return { approvalId };
    }
    if (op === "decide-review") {
        const decision = body.decision === "approve" || body.decision === "reject" ? body.decision : "";
        if (!decision)
            throw new AppError(400, "invalid_review_decision", "审核决定无效");
        const approvalId = requireUuid(body.approvalId, "审核");
        const review = get(db, "SELECT file_asset_id FROM file_change_approvals WHERE id = ?", approvalId);
        if (!review || review.file_asset_id !== assetId)
            throw new AppError(404, "file_review_missing", "审核申请不存在");
        decideFileChangeReview(db, actor, approvalId, decision, String(body.note ?? ""));
        return { ok: true };
    }
    if (op === "pointer") {
        assertCan(db, actor, { action: "read", resourceType: "file_asset", resourceId: assetId });
        return { versionId: currentPointer(db, assetId) };
    }
    throw new AppError(400, "unknown_action", "没有这个文件动作");
}
async function handleOps(options, caller, method, url, body, cookie = "") {
    const db = options.db;
    if (method === "GET" && url.pathname === "/api/ops/logs")
        return { status: 200, body: listOps(db, caller) };
    if (method === "POST" && url.pathname === "/api/ops/feedback") {
        return { status: 201, body: submitFeedback(db, caller, requiredText(body.title, "标题", 80), requiredText(body.detail, "说明", 400)) };
    }
    if (method === "GET" && url.pathname === "/api/workflow/round")
        return { status: 200, body: listRounds(db) };
    if (method === "POST" && url.pathname === "/api/workflow/final") {
        return { status: 201, body: openFinalRound(db, caller, requiredText(body.batch, "批次", 40), String(body.orderId ?? ""), requiredText(body.summary, "说明", 500)) };
    }
    if (method === "POST" && url.pathname === "/api/workflow/judge") {
        return { status: 200, body: judgeFinal(db, caller, requiredText(body.batch, "批次", 40), String(body.decision ?? ""), String(body.reason ?? "")) };
    }
    if (method === "POST" && url.pathname === "/api/admin/memory/merge") {
        return { status: 200, body: mergeDepartmentMemory(db, caller, requiredText(body.dept, "部门", 40)) };
    }
    if (method === "POST" && url.pathname === "/api/admin/memory/review") {
        return { status: 200, body: await reviewDepartmentMemory(db, caller, requiredText(body.dept, "部门", 40), body.libraries, cookie) };
    }
    if (method === "POST" && url.pathname === "/api/admin/memory/apply") {
        return {
            status: 200,
            body: await applyMemoryScreen(db, caller, requiredText(body.dept, "部门", 40), body.groups, cookie, body.maxChars, body.overlap),
        };
    }
    if (method === "POST" && url.pathname === "/api/it/mcp") {
        return { status: 200, body: registerMcp(db, caller, requiredText(body.code, "代号", 40), requiredText(body.name, "名称", 40), requiredText(body.url, "地址", 200)) };
    }
    if (method === "POST" && url.pathname === "/api/it/mcp/dial") {
        return { status: 200, body: await dialMcp(db, caller, requiredText(body.code, "代号", 40)) };
    }
    if (method === "POST" && url.pathname === "/api/it/publish") {
        return { status: 200, body: publishPlugin(db, caller, requiredText(body.key, "插件", 40)) };
    }
    if (method === "GET" && url.pathname === "/api/it/sandbox") {
        return { status: 200, body: listPluginSandbox(db, caller, options.dataRoot) };
    }
    if (method === "POST" && url.pathname === "/api/it/sandbox") {
        return { status: 200, body: await testPluginSandbox(db, caller, options.dataRoot, requiredText(body.dept, "部门", 40), requiredText(body.plugin, "插件", 40)) };
    }
    return null;
}
function deliverySatisfied(agentId, summary) {
    const custom = summary.split("自定义提交：")[1]?.trim() ?? "";
    if ([...custom].length >= 4)
        return true;
    const keys = {
        cs: ["客户", "机型", "数量", "工况"],
        finance: ["金额", "信用"],
        procurement: ["缺料", "到货"],
        manufacturing: ["开工", "完工", "风险"],
        delivery: ["承运", "到达"],
        quality: ["对象", "意见"],
        warehouse: ["物料", "去向"],
        rd: ["订单", "说明"],
        hr: ["事项", "说明"],
    };
    const required = keys[agentId] ?? [];
    return required.length > 0 && required.every((key) => summary.includes(key));
}
async function readRaw(req) {
    const chunks = [];
    for await (const chunk of req)
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    return Buffer.concat(chunks);
}
async function kernelRole(cookie) {
    if (!cookie)
        return null;
    const body = await kernelJson("/api/v1/auth/me", cookie, 2000);
    if (!body)
        return null;
    return { role: String(body.user?.role ?? "").toLowerCase(), deptId: String(body.user?.deptId ?? "") };
}
async function proxyScopedState(req, res) {
    const cookie = typeof req.headers.cookie === "string" ? req.headers.cookie : "";
    const who = await kernelRole(cookie);
    if (!who) {
        res.writeHead(401, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
        res.end(JSON.stringify({ error: "unauthorized", message: "请先登录" }));
        return;
    }
    if (who.role === "customer") {
        res.writeHead(403, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
        res.end(JSON.stringify({ error: "forbidden", message: "客户不能读取内部交接" }));
        return;
    }
    const state = await kernelJson("/api/v1/state", cookie, 3000);
    if (!state) {
        res.writeHead(502, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
        res.end(JSON.stringify({ error: "kernel_offline", message: "清排内核没有在端口 4316 响应。" }));
        return;
    }
    const events = (state.events ?? []).filter((event) => who.role === "owner" || event.from === who.deptId || event.to === who.deptId);
    res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
    res.end(JSON.stringify({ events }));
}
async function proxyOwnerReset(req, res) {
    const cookie = typeof req.headers.cookie === "string" ? req.headers.cookie : "";
    const who = await kernelRole(cookie);
    if (!who || who.role !== "owner") {
        res.writeHead(403, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
        res.end(JSON.stringify({ error: "forbidden", message: "只有管理员能重置演示数据" }));
        return;
    }
    await proxyKernel(req, res);
}
async function proxyGuardedHandoff(req, res, agentId) {
    const raw = await readRaw(req);
    let body = {};
    try {
        body = JSON.parse(raw.toString("utf8"));
    }
    catch {
        res.writeHead(400, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
        res.end(JSON.stringify({ error: "invalid_json", message: "请求体必须是 JSON" }));
        return;
    }
    if (body.topic === "task.handoff" && !deliverySatisfied(agentId, String(body.summary ?? ""))) {
        res.writeHead(422, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
        res.end(JSON.stringify({ error: "delivery_incomplete", message: "按工作流交接要写齐本部门交付项。自定义提交要写明原因。" }));
        return;
    }
    if (body.topic === "task.accept") {
        const target = String(body.summary ?? "").match(/^\[accept:([^\]]+)\]/)?.[1] ?? "";
        const cookie = typeof req.headers.cookie === "string" ? req.headers.cookie : "";
        const state = await kernelJson("/api/v1/state", cookie, 3000);
        const event = (state?.events ?? []).find((item) => item.id === target && item.topic === "task.handoff");
        if (!event || event.to !== agentId) {
            res.writeHead(403, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
            res.end(JSON.stringify({ error: "accept_department", message: "这一步只能由接收它的下一部门验收。" }));
            return;
        }
    }
    await new Promise((resolve) => {
        const headers = kernelForwardHeaders(req);
        headers["content-length"] = String(raw.length);
        const proxy = http.request({ host: KERNEL_HOST, port: KERNEL_PORT, family: 4, method: "POST", path: req.url, headers }, (upstream) => {
            res.writeHead(upstream.statusCode ?? 502, upstream.headers);
            upstream.pipe(res);
            upstream.on("end", () => resolve());
        });
        proxy.on("error", () => {
            if (!res.headersSent) {
                res.writeHead(502, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
                res.end(JSON.stringify({ ok: false, error: "kernel_offline", message: "清排内核没有在端口 4316 响应。" }));
            }
            resolve();
        });
        proxy.end(raw);
    });
}
async function proxyItChat(req, res, options) {
    const raw = await readRaw(req);
    const cookie = typeof req.headers.cookie === "string" ? req.headers.cookie : undefined;
    const who = await kernelRole(cookie);
    let body = raw;
    let copies = [];
    if (who?.role === "owner") {
        let parsed = null;
        try {
            const value = JSON.parse(raw.toString("utf8"));
            if (value && typeof value === "object" && !Array.isArray(value))
                parsed = value;
        }
        catch {
            parsed = null;
        }
        if (parsed) {
            try {
                const text = typeof parsed.message === "string" ? parsed.message : "";
                const stripped = text.replace(/^IT 沙盒里的副本：[^\n]*\n?/, "");
                const listed = listPluginSandbox(options.db, kernelCaller(true, "", "管理员"), options.dataRoot);
                copies = listed.copies.map((copy) => ({
                    copy: copy.copy,
                    dept: copy.dept,
                    plugin: copy.plugin,
                    executed: false,
                    published: false,
                }));
                parsed.message = `${sandboxRoster(listed.copies)}\n${stripped}`;
                body = Buffer.from(JSON.stringify(parsed));
            }
            catch {
                if (!res.headersSent) {
                    res.writeHead(503, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
                    res.end(JSON.stringify({ error: "sandbox_roster", message: "沙盒名单没有读出来。这次没有调用 IT。" }));
                }
                return;
            }
        }
    }
    const upstream = await forwardKernel(req, body);
    if (!upstream) {
        if (!res.headersSent) {
            res.writeHead(502, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
            res.end(JSON.stringify({ ok: false, error: "kernel_offline", message: "清排内核没有在端口 4316 响应。" }));
        }
        return;
    }
    const type = String(upstream.headers["content-type"] ?? "");
    if (type.includes("json")) {
        try {
            const payload = JSON.parse(upstream.body.toString("utf8"));
            payload.sandbox = { injected: who?.role === "owner", copies };
            const out = Buffer.from(JSON.stringify(payload));
            const headers = { ...upstream.headers, "content-length": String(out.length) };
            delete headers["transfer-encoding"];
            res.writeHead(upstream.status, headers);
            res.end(out);
            return;
        }
        catch {
            /* 内核没有返回 JSON 时原样送回。 */
        }
    }
    res.writeHead(upstream.status, upstream.headers);
    res.end(upstream.body);
}
function forwardKernel(req, body) {
    return new Promise((resolve) => {
        const headers = { ...req.headers, "content-length": String(body.length) };
        delete headers.connection;
        delete headers["transfer-encoding"];
        const proxy = http.request({ host: KERNEL_HOST, port: KERNEL_PORT, family: 4, method: "POST", path: req.url, headers }, (upstream) => {
            const chunks = [];
            upstream.on("data", (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
            upstream.on("end", () => {
                resolve({
                    status: upstream.statusCode ?? 502,
                    headers: upstream.headers,
                    body: Buffer.concat(chunks),
                });
            });
        });
        proxy.on("error", () => resolve(null));
        proxy.end(body);
    });
}
function proxyKernel(req, res) {
    return new Promise((resolve) => {
        const headers = kernelForwardHeaders(req);
        const proxy = http.request({ host: KERNEL_HOST, port: KERNEL_PORT, family: 4, method: req.method, path: req.url, headers }, (upstream) => {
            res.writeHead(upstream.statusCode ?? 502, upstream.headers);
            upstream.pipe(res);
            upstream.on("end", () => resolve());
        });
        proxy.on("error", () => {
            if (!res.headersSent) {
                res.writeHead(502, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
                res.end(JSON.stringify({ ok: false, error: "kernel_offline", message: "清排内核没有在端口 4316 响应。" }));
            }
            resolve();
        });
        req.pipe(proxy);
    });
}
function localPeer(req) {
    const address = req.socket.remoteAddress ?? "";
    if (address === "::1" || address === "127.0.0.1")
        return true;
    const v4 = address.startsWith("::ffff:") ? address.slice("::ffff:".length) : address;
    return v4 === "127.0.0.1" || isPrivateIpv4(v4);
}
function customerWriteIntent(body) {
    const text = String(body.message ?? body.text ?? "");
    if (text.trimStart().startsWith("{"))
        return true;
    if (/\b(bills\.write|orders\.(create|update|write)|file\.(write|save|delete)|writeback|execute|run\s+code)\b/i.test(text))
        return true;
    return /(改文件|修改文件|写入文件|删除文件|执行代码|运行代码|创建订单|修改订单|下单|批准|审批|写回)/i.test(text);
}
function send(res, status, body, req, options) {
    applyCors(req, res, options.corsOrigins);
    const payload = body === null ? "" : JSON.stringify(body);
    res.writeHead(status, {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
        "referrer-policy": "no-referrer",
    });
    res.end(payload);
}
function applyCors(req, res, origins) {
    const origin = req.headers.origin;
    if (typeof origin === "string" && origins.has(origin)) {
        res.setHeader("access-control-allow-origin", origin);
        res.setHeader("vary", "origin");
        res.setHeader("access-control-allow-headers", "authorization, content-type");
        res.setHeader("access-control-allow-methods", "GET, POST, OPTIONS");
    }
}
function readJson(req) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let size = 0;
        let tooLarge = false;
        req.on("data", (chunk) => {
            if (tooLarge)
                return;
            size += chunk.length;
            if (size > 8_000_000) {
                tooLarge = true;
                chunks.length = 0;
                return;
            }
            chunks.push(chunk);
        });
        req.on("end", () => {
            if (tooLarge) {
                reject(new AppError(413, "payload_too_large", "请求体过大"));
                return;
            }
            const text = Buffer.concat(chunks).toString("utf8");
            if (!text) {
                resolve({});
                return;
            }
            try {
                const parsed = JSON.parse(text);
                if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
                    reject(new AppError(400, "invalid_json", "请求体必须是 JSON 对象"));
                    return;
                }
                resolve(parsed);
            }
            catch {
                reject(new AppError(400, "invalid_json", "JSON 无法解析"));
            }
        });
        req.on("error", reject);
    });
}

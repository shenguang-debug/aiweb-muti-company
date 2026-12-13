import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { findRepoRoot } from "./root.js";
import { AppError } from "./errors.js";
const DEPT_LABEL = {
    cs: "客服",
    finance: "财务",
    procurement: "采购",
    manufacturing: "制造",
    delivery: "交付",
};
let queue = Promise.resolve();
function agentLabel(id, name) {
    const dept = DEPT_LABEL[id] || name.replace(/agent$/i, "").trim() || "部门";
    return dept.endsWith("Agent") ? dept : `${dept}Agent`;
}
function studioFile() {
    return path.join(findRepoRoot(), "kernel", "var", "studio.json");
}
function bookFile(dataRoot) {
    return path.join(dataRoot, "runtime", "desk-messages.json");
}
function readStudio() {
    const raw = JSON.parse(fs.readFileSync(studioFile(), "utf8"));
    const people = [];
    const agents = [];
    for (const agent of raw.agents ?? []) {
        const id = String(agent.id ?? "");
        if (!id || id === "admin")
            continue;
        const deptName = DEPT_LABEL[id] || String(agent.name ?? id);
        if (agent.enabled !== false)
            agents.push({ id, name: agentLabel(id, deptName), role: String(agent.role ?? "") });
        for (const staff of agent.staff ?? []) {
            const staffId = String(staff.id ?? "");
            if (!staffId)
                continue;
            people.push({
                id: staffId,
                name: String(staff.name ?? ""),
                account: String(staff.account ?? ""),
                title: String(staff.title ?? ""),
                deptId: id,
                deptName,
                enabled: staff.enabled !== false,
            });
        }
    }
    return { people, agents };
}
export async function deskWho(cookie) {
    if (!cookie?.includes("ma_sid="))
        return null;
    try {
        const response = await fetch("http://[::1]:4310/api/v1/auth/me", {
            headers: { cookie },
            signal: AbortSignal.timeout(2000),
        });
        if (!response.ok)
            return null;
        const body = (await response.json());
        const user = body.user;
        const role = String(user?.role ?? "").toLowerCase();
        if (!user || (role !== "employee" && role !== "owner"))
            return null;
        return {
            role,
            name: String(user.name || "员工"),
            staffId: String(user.staffId || (role === "owner" ? "owner" : "")),
            deptId: String(user.deptId || ""),
            deptName: String(user.deptName || ""),
        };
    }
    catch {
        return null;
    }
}
export function deskDirectory(who) {
    const studio = readStudio();
    return {
        people: studio.people.filter((person) => person.enabled && person.deptId !== who.deptId && person.id !== who.staffId),
        agents: studio.agents.filter((agent) => agent.id === who.deptId),
        group: { id: "company", name: "公司总群" },
    };
}
function readBook(dataRoot) {
    const file = bookFile(dataRoot);
    if (!fs.existsSync(file))
        return { rooms: {} };
    const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
    return parsed.rooms ? parsed : { rooms: {} };
}
function writeBook(dataRoot, book) {
    const file = bookFile(dataRoot);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(book));
}
function roomKey(who, room, studio) {
    if (room === "group:company")
        return "group:company";
    if (room.startsWith("staff:")) {
        const other = room.slice(6);
        const person = studio.people.find((item) => item.id === other && item.enabled && item.deptId !== who.deptId);
        if (!person || !who.staffId)
            throw new AppError(404, "room_missing", "没有这个同事");
        const pair = [who.staffId, other].sort().join(":");
        return `pair:${pair}`;
    }
    if (room.startsWith("agent:")) {
        const agentId = room.slice(6);
        if (agentId !== who.deptId || !studio.agents.some((agent) => agent.id === agentId) || !who.staffId)
            throw new AppError(404, "room_missing", "没有这个 Agent");
        return `agent:${agentId}:staff:${who.staffId}`;
    }
    throw new AppError(400, "room_invalid", "会话不对");
}
function locked(fn) {
    const run = queue.then(fn, fn);
    queue = run.then(() => undefined, () => undefined);
    return run;
}
export function listDeskMessages(dataRoot, who, room) {
    const studio = readStudio();
    const key = roomKey(who, room, studio);
    const directory = deskDirectory(who);
    const title = room === "group:company"
        ? "公司总群"
        : room.startsWith("agent:")
            ? directory.agents.find((agent) => agent.id === room.slice(6))?.name || "Agent"
            : directory.people.find((person) => person.id === room.slice(6))?.name || "同事";
    const notes = readBook(dataRoot).rooms[key] ?? [];
    return {
        title,
        messages: notes.map((note) => ({ ...note, mine: note.fromId === who.staffId })),
    };
}
export async function postDeskMessage(dataRoot, who, cookie, room, text) {
    const clean = text.trim();
    if (!clean || clean.length > 500)
        throw new AppError(400, "message_invalid", "消息要在 1 到 500 字之间");
    const studio = readStudio();
    const key = roomKey(who, room, studio);
    await locked(async () => {
        const book = readBook(dataRoot);
        const notes = book.rooms[key] ?? [];
        notes.push({ id: randomUUID(), at: Date.now(), fromId: who.staffId, fromName: who.name, text: clean });
        if (room.startsWith("agent:") && room.slice(6) === who.deptId && cookie) {
            try {
                const response = await fetch(`http://[::1]:4310/api/v1/agents/${encodeURIComponent(who.deptId)}/chat`, {
                    method: "POST",
                    headers: { cookie, "content-type": "application/json" },
                    body: JSON.stringify({ message: clean }),
                    signal: AbortSignal.timeout(20000),
                });
                if (response.ok) {
                    const body = (await response.json());
                    const answer = String(body.answer ?? "").trim();
                    if (answer) {
                        const agent = studio.agents.find((item) => item.id === who.deptId);
                        notes.push({ id: randomUUID(), at: Date.now(), fromId: `agent:${who.deptId}`, fromName: agent?.name || "Agent", text: answer.slice(0, 2000) });
                    }
                }
            }
            catch {
                notes.push({ id: randomUUID(), at: Date.now(), fromId: "system", fromName: "系统", text: "Agent 这次没有接上。可以到本部门工作台再问一次。" });
            }
        }
        book.rooms[key] = notes.slice(-200);
        writeBook(dataRoot, book);
    });
    return { ok: true };
}

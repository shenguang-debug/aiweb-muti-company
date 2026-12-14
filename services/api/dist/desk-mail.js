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
const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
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
        if (!id)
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
        const response = await fetch("http://127.0.0.1:4316/api/v1/auth/me", {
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
    const group = { id: "company", name: "公司总群" };
    if (who.role === "owner") {
        return {
            people: studio.people.filter((person) => person.enabled && person.id !== who.staffId),
            agents: studio.agents,
            group,
        };
    }
    return {
        people: studio.people.filter((person) => person.enabled && person.deptId !== who.deptId && person.id !== who.staffId),
        agents: studio.agents.filter((agent) => agent.id === who.deptId),
        group,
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
        const person = studio.people.find((item) => item.id === other && item.enabled && (who.role === "owner" || item.deptId !== who.deptId));
        if (!person || !who.staffId)
            throw new AppError(404, "room_missing", "没有这个同事");
        const pair = [who.staffId, other].sort().join(":");
        return `pair:${pair}`;
    }
    if (room.startsWith("agent:")) {
        const agentId = room.slice(6);
        const allowed = who.role === "owner" || agentId === who.deptId;
        if (!allowed || !studio.agents.some((agent) => agent.id === agentId) || !who.staffId)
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
export function readDeskImage(dataRoot, who, id) {
    if (!/^[0-9a-f-]{36}$/i.test(id))
        throw new AppError(404, "image_missing", "没有这张图片");
    const book = readBook(dataRoot);
    let found;
    for (const [key, notes] of Object.entries(book.rooms)) {
        if (!canReadRoom(who, key))
            continue;
        const note = notes.find((item) => item.image?.id === id);
        if (note?.image) {
            found = note.image;
            break;
        }
    }
    if (!found)
        throw new AppError(404, "image_missing", "没有这张图片");
    const file = path.join(imageDir(dataRoot), id);
    if (!fs.existsSync(file))
        throw new AppError(404, "image_missing", "没有这张图片");
    return { type: found.type, bytes: fs.readFileSync(file) };
}
function imageDir(dataRoot) {
    return path.join(dataRoot, "runtime", "desk-images");
}
function canReadRoom(who, key) {
    if (key === "group:company")
        return true;
    if (key.startsWith("pair:"))
        return key.split(":").includes(who.staffId);
    if (key.startsWith("agent:"))
        return key.endsWith(`:staff:${who.staffId}`);
    return false;
}
function saveDeskImage(dataRoot, input) {
    const type = String(input.type ?? "").toLowerCase();
    if (!IMAGE_TYPES.has(type))
        throw new AppError(400, "image_type", "只接收 png、jpg、webp、gif。");
    const raw = String(input.data ?? "").replace(/^data:[^,]+,/, "");
    const bytes = Buffer.from(raw, "base64");
    if (!bytes.length || bytes.length > 512_000 || !imageMagic(type, bytes)) {
        throw new AppError(400, "image_type", "图片要在 512KB 以内，并且内容和格式一致。");
    }
    const id = randomUUID();
    const dir = imageDir(dataRoot);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, id), bytes);
    const name = path.basename(String(input.name ?? "图片")).replace(/[^\w.\-\u4e00-\u9fff]+/g, "").slice(0, 80) || "图片";
    return { id, name, type };
}
function imageMagic(type, bytes) {
    if (bytes.length < 12)
        return false;
    if (type === "image/png")
        return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
    if (type === "image/jpeg")
        return bytes[0] === 0xff && bytes[1] === 0xd8;
    if (type === "image/gif")
        return bytes.subarray(0, 3).toString("ascii") === "GIF";
    return bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP";
}
export async function postDeskMessage(dataRoot, who, cookie, room, text, imageInput) {
    const clean = text.trim();
    if (clean.length > 500)
        throw new AppError(400, "message_invalid", "文字不超过 500 字。");
    if (!clean && !(imageInput && imageInput.data))
        throw new AppError(400, "message_invalid", "写一句，或加一张图片。");
    const studio = readStudio();
    const key = roomKey(who, room, studio);
    const image = imageInput && imageInput.data ? saveDeskImage(dataRoot, imageInput) : undefined;
    await locked(async () => {
        const book = readBook(dataRoot);
        const notes = book.rooms[key] ?? [];
        notes.push({ id: randomUUID(), at: Date.now(), fromId: who.staffId, fromName: who.name, text: clean, image });
        const agentId = room.startsWith("agent:") ? room.slice(6) : "";
        const agentText = [clean, image ? `附了一张图片：${image.name}` : ""].filter(Boolean).join("\n");
        if (agentId && agentText && (who.role === "owner" || agentId === who.deptId) && cookie) {
            try {
                const response = await fetch(`http://127.0.0.1:4316/api/v1/agents/${encodeURIComponent(agentId)}/chat`, {
                    method: "POST",
                    headers: { cookie, "content-type": "application/json" },
                    body: JSON.stringify({ message: agentText }),
                    signal: AbortSignal.timeout(20000),
                });
                if (response.ok) {
                    const body = (await response.json());
                    const answer = String(body.answer ?? "").trim();
                    if (answer) {
                        const agent = studio.agents.find((item) => item.id === agentId);
                        notes.push({ id: randomUUID(), at: Date.now(), fromId: `agent:${agentId}`, fromName: agent?.name || "Agent", text: answer.slice(0, 2000) });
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

import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { findRepoRoot } from "./root.ts";
import { AppError } from "./errors.ts";

const DEPT_LABEL: Record<string, string> = {
  cs: "客服",
  finance: "财务",
  procurement: "采购",
  manufacturing: "制造",
  delivery: "交付",
};

export type DeskWho = {
  role: "employee" | "owner";
  name: string;
  staffId: string;
  deptId: string;
  deptName: string;
};

type Person = { id: string; name: string; account: string; title: string; deptId: string; deptName: string; enabled: boolean };
type AgentCard = { id: string; name: string; role: string };
type ImageRef = { id: string; name: string; type: string };
type Note = { id: string; at: number; fromId: string; fromName: string; text: string; image?: ImageRef };

const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
type Book = { rooms: Record<string, Note[]> };

let queue: Promise<unknown> = Promise.resolve();

function agentLabel(id: string, name: string): string {
  const dept = DEPT_LABEL[id] || name.replace(/agent$/i, "").trim() || "部门";
  return dept.endsWith("Agent") ? dept : `${dept}Agent`;
}

function studioFile(): string {
  return path.join(findRepoRoot(), "kernel", "var", "studio.json");
}

function bookFile(dataRoot: string): string {
  return path.join(dataRoot, "runtime", "desk-messages.json");
}

function readStudio(): { people: Person[]; agents: AgentCard[] } {
  const raw = JSON.parse(fs.readFileSync(studioFile(), "utf8")) as {
    agents?: Array<{
      id?: string;
      name?: string;
      role?: string;
      enabled?: boolean;
      staff?: Array<{ id?: string; name?: string; account?: string; title?: string; enabled?: boolean }>;
    }>;
  };
  const people: Person[] = [];
  const agents: AgentCard[] = [];
  for (const agent of raw.agents ?? []) {
    const id = String(agent.id ?? "");
    if (!id) continue;
    const deptName = DEPT_LABEL[id] || String(agent.name ?? id);
    if (agent.enabled !== false) agents.push({ id, name: agentLabel(id, deptName), role: String(agent.role ?? "") });
    for (const staff of agent.staff ?? []) {
      const staffId = String(staff.id ?? "");
      if (!staffId) continue;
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

export async function deskWho(cookie: string | undefined): Promise<DeskWho | null> {
  if (!cookie?.includes("ma_sid=")) return null;
  try {
    const response = await fetch("http://127.0.0.1:4316/api/v1/auth/me", {
      headers: { cookie },
      signal: AbortSignal.timeout(2000),
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { user?: { role?: string; name?: string; staffId?: string; deptId?: string; deptName?: string } };
    const user = body.user;
    const role = String(user?.role ?? "").toLowerCase();
    if (!user || (role !== "employee" && role !== "owner")) return null;
    return {
      role,
      name: String(user.name || "员工"),
      staffId: String(user.staffId || (role === "owner" ? "owner" : "")),
      deptId: String(user.deptId || ""),
      deptName: String(user.deptName || ""),
    };
  } catch {
    return null;
  }
}

export function deskDirectory(who: DeskWho): { people: Person[]; agents: AgentCard[]; group: { id: string; name: string } } {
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

function readBook(dataRoot: string): Book {
  const file = bookFile(dataRoot);
  if (!fs.existsSync(file)) return { rooms: {} };
  const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as Book;
  return parsed.rooms ? parsed : { rooms: {} };
}

function writeBook(dataRoot: string, book: Book): void {
  const file = bookFile(dataRoot);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(book));
}

function roomKey(who: DeskWho, room: string, studio: { people: Person[]; agents: AgentCard[] }): string {
  if (room === "group:company") return "group:company";
  if (room.startsWith("staff:")) {
    const other = room.slice(6);
    const person = studio.people.find((item) => item.id === other && item.enabled && (who.role === "owner" || item.deptId !== who.deptId));
    if (!person || !who.staffId) throw new AppError(404, "room_missing", "没有这个同事");
    const pair = [who.staffId, other].sort().join(":");
    return `pair:${pair}`;
  }
  if (room.startsWith("agent:")) {
    const agentId = room.slice(6);
    const allowed = who.role === "owner" || agentId === who.deptId;
    if (!allowed || !studio.agents.some((agent) => agent.id === agentId) || !who.staffId) throw new AppError(404, "room_missing", "没有这个 Agent");
    return `agent:${agentId}:staff:${who.staffId}`;
  }
  throw new AppError(400, "room_invalid", "会话不对");
}

function locked<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.then(() => undefined, () => undefined);
  return run;
}

export function listDeskMessages(dataRoot: string, who: DeskWho, room: string): { title: string; messages: Array<Note & { mine: boolean }> } {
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

export function readDeskImage(dataRoot: string, who: DeskWho, id: string): { type: string; bytes: Buffer } {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new AppError(404, "image_missing", "没有这张图片");
  const book = readBook(dataRoot);
  let found: ImageRef | undefined;
  for (const [key, notes] of Object.entries(book.rooms)) {
    if (!canReadRoom(who, key)) continue;
    const note = notes.find((item) => item.image?.id === id);
    if (note?.image) {
      found = note.image;
      break;
    }
  }
  if (!found) throw new AppError(404, "image_missing", "没有这张图片");
  const file = path.join(imageDir(dataRoot), id);
  if (!fs.existsSync(file)) throw new AppError(404, "image_missing", "没有这张图片");
  return { type: found.type, bytes: fs.readFileSync(file) };
}

function imageDir(dataRoot: string): string {
  return path.join(dataRoot, "runtime", "desk-images");
}

function canReadRoom(who: DeskWho, key: string): boolean {
  if (key === "group:company") return true;
  if (key.startsWith("pair:")) return key.split(":").includes(who.staffId);
  if (key.startsWith("agent:")) return key.endsWith(`:staff:${who.staffId}`);
  return false;
}

function saveDeskImage(dataRoot: string, input: { name?: unknown; type?: unknown; data?: unknown }): ImageRef {
  const type = String(input.type ?? "").toLowerCase();
  if (!IMAGE_TYPES.has(type)) throw new AppError(400, "image_type", "只接收 png、jpg、webp、gif。");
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

function imageMagic(type: string, bytes: Buffer): boolean {
  if (bytes.length < 12) return false;
  if (type === "image/png") return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  if (type === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8;
  if (type === "image/gif") return bytes.subarray(0, 3).toString("ascii") === "GIF";
  return bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP";
}

export async function postDeskMessage(
  dataRoot: string,
  who: DeskWho,
  cookie: string | undefined,
  room: string,
  text: string,
  imageInput?: { name?: unknown; type?: unknown; data?: unknown } | null,
): Promise<{ ok: true }> {
  const clean = text.trim();
  if (clean.length > 500) throw new AppError(400, "message_invalid", "文字不超过 500 字。");
  if (!clean && !(imageInput && imageInput.data)) throw new AppError(400, "message_invalid", "写一句，或加一张图片。");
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
          const body = (await response.json()) as { answer?: string };
          const answer = String(body.answer ?? "").trim();
          if (answer) {
            const agent = studio.agents.find((item) => item.id === agentId);
            notes.push({ id: randomUUID(), at: Date.now(), fromId: `agent:${agentId}`, fromName: agent?.name || "Agent", text: answer.slice(0, 2000) });
          }
        }
      } catch {
        notes.push({ id: randomUUID(), at: Date.now(), fromId: "system", fromName: "系统", text: "Agent 这次没有接上。可以到本部门工作台再问一次。" });
      }
    }
    book.rooms[key] = notes.slice(-200);
    writeBook(dataRoot, book);
  });
  return { ok: true };
}

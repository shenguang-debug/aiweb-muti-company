import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { AppError } from "./errors.ts";
import { packOffice } from "./office-pack.ts";
import { findRepoRoot } from "./root.ts";
import { extractUpload } from "./upload-extract.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TEXT = new Set(["md", "txt", "json", "csv", "svg", "dxf", "step", "stp", "docx", "xlsx", "pptx", "pdf"]);
const OFFICE = new Set(["docx", "xlsx", "pptx"]);
const MAX_VERSIONS = 100;
const MAX_VERSION_BYTES = 1_000_000;
const MAX_INDEX_BYTES = 10_000_000;

export type MirrorEngine = "docker" | "node";

export type MirrorVersion = { at: number; engine: MirrorEngine; text: string; label: string; parent: number | null; author: string; branch: string };

export type MirrorFile = {
  id: string;
  folder: "user" | "project";
  name: string;
  orderId: string;
  sourceName: string;
  classification?: "public" | "internal" | "sensitive" | "secret";
  classificationSuggestion?: "public" | "internal" | "sensitive" | "secret";
  classificationEngine?: string;
  head: number;
  versions: MirrorVersion[];
};

type StoredVersion = { at: number; engine: MirrorEngine; file: string; parent?: number | null; author?: string; branch?: string };
type StoredFile = { id: string; folder: "user" | "project"; name: string; orderId: string; sourceName: string; head?: number; classification?: MirrorFile["classification"]; classificationSuggestion?: MirrorFile["classificationSuggestion"]; classificationEngine?: string; versions: StoredVersion[] };

let dockerProbe: { at: number; ok: boolean } | null = null;
const boxLocks = new Map<string, Promise<void>>();

function withBoxLock<T>(root: string, box: string, task: () => Promise<T>): Promise<T> {
  const key = `${path.resolve(root)}\u0000${box}`;
  const previous = boxLocks.get(key) ?? Promise.resolve();
  const result = previous.then(task, task);
  const settled = result.then(() => undefined, () => undefined);
  boxLocks.set(key, settled);
  void settled.then(() => {
    if (boxLocks.get(key) === settled) boxLocks.delete(key);
  });
  return result;
}

export function officeFile(root: string, box: string, id: string): { name: string; type: string; bytes: Buffer } {
  const row = readIndex(root, box).find((item) => item.id === id);
  if (!row) throw new AppError(404, "mirror_missing", "没有这份沙箱副本");
  const ext = path.extname(row.name).slice(1).toLowerCase();
  if (!OFFICE.has(ext)) throw new AppError(409, "office_only", "只有沙箱里的 Word、Excel、PowerPoint 副本可以下载");
  const file = withTextRetry(root, box, id);
  const text = file.versions[file.head]?.text ?? file.versions.at(-1)?.text ?? "";
  return { name: row.name, type: officeType(ext), bytes: packOffice(ext, text) };
}

export function readSourceExample(dir: string, nameValue: string): { name: string; text: string } {
  const name = requireName(nameValue);
  const ext = path.extname(name);
  const stem = name.slice(0, -ext.length);
  const candidates = stem.includes("_示例") ? [name] : [name, `${stem}_示例${ext}`];
  const base = path.resolve(dir);
  for (const candidate of candidates) {
    const file = path.resolve(base, candidate);
    if (file !== path.join(base, candidate)) continue;
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) continue;
    return { name: candidate, text: extractUpload(candidate, fs.readFileSync(file)) };
  }
  throw new AppError(404, "source_missing", "这份源文件没有可镜像的示例正文");
}

function officeType(ext: string): string {
  if (ext === "xlsx") return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  if (ext === "pptx") return "application/vnd.openxmlformats-officedocument.presentationml.presentation";
  return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
}

export function listSandbox(root: string, box: string): MirrorFile[] {
  try {
    return readIndex(root, box).map((row) => withText(treeOf(root, box), row));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return readIndex(root, box).map((row) => withText(treeOf(root, box), row));
  }
}

export async function setSandboxClassification(root: string, box: string, id: string, result: { classification: NonNullable<MirrorFile["classification"]>; suggestion: NonNullable<MirrorFile["classificationSuggestion"]>; engine: string }): Promise<void> {
  const targetBox = requireBox(box);
  const targetId = requireBox(id);
  await withBoxLock(root, targetBox, async () => {
    const index = readIndex(root, targetBox);
    const row = index.find((item) => item.id === targetId);
    if (!row) throw new AppError(404, "mirror_missing", "没有这份沙箱副本");
    row.classification = result.classification;
    row.classificationSuggestion = result.suggestion;
    row.classificationEngine = result.engine;
    writeIndex(root, targetBox, index);
  });
}

export async function saveSandbox(root: string, input: { box: string; id?: string; folder: string; name: string; orderId?: string; sourceName?: string; text: string; author?: string }): Promise<{ engine: MirrorEngine; file: MirrorFile }> {
  if (Buffer.byteLength(input.text, "utf8") > MAX_VERSION_BYTES) throw new AppError(413, "mirror_text_too_large", "单个镜像版本不能超过 1 MB");
  const box = requireBox(input.box);
  return withBoxLock(root, box, async () => {
    const folder = requireFolder(input.folder);
    const name = requireName(input.name);
    const text = requireText(input.text);
    const id = input.id ? requireBox(input.id) : randomUUID();
    const orderId = requireOrder(input.orderId ?? "");
    const sourceName = input.sourceName ? requireName(input.sourceName) : "";
    const tree = treeOf(root, box);
    const index = readIndex(root, box);
    const existing = index.find((row) => row.id === id);
    if (existing && (existing.folder !== folder || existing.name !== name)) throw new AppError(409, "mirror_conflict", "这份副本的文件夹或文件名对不上");
    if (path.extname(name).slice(1).toLowerCase() === "pdf" && existing) {
      throw new AppError(409, "pdf_read_only", "PDF 只提供阅读和复制");
    }
    const row: StoredFile = existing ?? { id, folder, name, orderId, sourceName, versions: [] };
    if (!existing) index.push(row);
    const engine = await appendVersion(tree, row, text, input.author);
    writeIndex(root, box, index);
    return { engine, file: withText(tree, row) };
  });
}

export async function rollbackSandbox(root: string, input: { box: string; id: string; version: number }): Promise<{ engine: MirrorEngine; file: MirrorFile }> {
  const box = requireBox(input.box);
  const id = requireBox(input.id);
  return withBoxLock(root, box, async () => {
    const index = readIndex(root, box);
    const row = index.find((item) => item.id === id);
    if (!row) throw new AppError(404, "mirror_missing", "没有这份沙箱副本");
    if (path.extname(row.name).slice(1).toLowerCase() === "pdf") throw new AppError(409, "pdf_read_only", "PDF 只提供阅读和复制");
    const picked = Number.isInteger(input.version) ? row.versions[input.version] : undefined;
    if (!picked) throw new AppError(400, "mirror_version", "没有这一版");
    if (headOf(row) !== input.version) {
      row.head = input.version;
      writeIndex(root, box, index);
    }
    return { engine: picked.engine, file: withText(treeOf(root, box), row) };
  });
}

async function appendVersion(tree: string, row: StoredFile, text: string, author?: string): Promise<MirrorEngine> {
  if (row.versions.length >= MAX_VERSIONS) throw new AppError(409, "mirror_full", "修改记录已经有 100 版");
  const index = row.versions.length;
  const parent = index === 0 ? null : headOf(row);
  let branch = "主线";
  if (parent !== null) {
    if (parent === index - 1) {
      branch = row.versions[parent]?.branch || "主线";
    } else {
      const used = new Set(row.versions.map((version) => version.branch).filter(Boolean));
      let n = 1;
      while (used.has(`分支${n}`)) n += 1;
      branch = `分支${n}`;
    }
  }
  const file = `${row.name}.${String(index + 1).padStart(3, "0")}`;
  const rel = `${row.folder}/${row.id}/${file}`;
  const engine = await writeInSandbox(tree, rel, text);
  row.versions.push({ at: Date.now(), engine, file, parent, author: author?.trim().slice(0, 40) || "系统", branch });
  row.head = index;
  return engine;
}

async function writeInSandbox(tree: string, rel: string, text: string): Promise<MirrorEngine> {
  const script = path.join(findRepoRoot(), "infrastructure", "sandbox", "mirror-file.mjs");
  const payload = JSON.stringify({ rel, text });
  fs.mkdirSync(tree, { recursive: true });
  if (await dockerAnswers()) {
    const mounted = `${tree.replaceAll("\\", "/")}:/work`;
    const output = await run(dockerBin(), [
      "run", "--rm", "-i",
      "--network", "none",
      "--read-only",
      "--cap-drop", "ALL",
      "--security-opt", "no-new-privileges",
      "--pids-limit", "64",
      "--memory", "128m",
      "--cpus", "0.5",
      "-v", mounted,
      "-v", `${script.replaceAll("\\", "/")}:/opt/mirror-file.mjs:ro`,
      "node:24-alpine",
      "node", "/opt/mirror-file.mjs", "/work",
    ], payload, 20_000, false);
    const parsed = output ? parseResult(output.stdout) : null;
    if (parsed?.ok) return "docker";
    if (parsed && parsed.ok === false) throw new AppError(400, "mirror_rejected", parsed.error || "沙箱拒绝写入");
  }
  const local = await run(process.execPath, [script, tree], payload, 10_000, true);
  const parsed = local ? parseResult(local.stdout) : null;
  if (!parsed?.ok) throw new AppError(503, "mirror_unavailable", parsed?.error || "沙箱没有写入这份副本");
  return "node";
}

function dockerBin(): string {
  if (process.platform === "win32") {
    const root = process.env.ProgramFiles || "C:\\Program Files";
    const candidate = path.join(root, "Docker", "Docker", "resources", "bin", "docker.exe");
    if (fs.existsSync(candidate)) return candidate;
  }
  return "docker";
}

async function dockerAnswers(): Promise<boolean> {
  if (process.env.SANDBOX_MIRROR_ENGINE === "node") return false;
  if (dockerProbe && Date.now() - dockerProbe.at < 20_000) return dockerProbe.ok;
  const output = await run(dockerBin(), ["info"], "", 3_000, false);
  const ok = Boolean(output && output.code === 0);
  dockerProbe = { at: Date.now(), ok };
  return ok;
}

function parseResult(stdout: string): { ok: boolean; error?: string } | null {
  try {
    const parsed = JSON.parse(stdout) as { ok?: boolean; error?: string };
    if (typeof parsed.ok !== "boolean") return null;
    return { ok: parsed.ok, error: parsed.error };
  } catch {
    return null;
  }
}

function run(program: string, args: string[], stdin: string, timeoutMs: number, stripEnv: boolean): Promise<{ code: number; stdout: string } | null> {
  return new Promise((resolve) => {
    const child = spawn(program, args, {
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
      env: stripEnv ? nodeEnv() : process.env,
    });
    const stdout: Buffer[] = [];
    let settled = false;
    const finish = (value: { code: number; stdout: string } | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => {
      child.kill();
      finish(null);
    }, timeoutMs);
    child.on("error", () => finish(null));
    child.stdout.on("data", (chunk: Buffer) => stdout.push(chunk));
    child.on("close", (code) => finish({ code: code ?? 1, stdout: Buffer.concat(stdout).toString("utf8") }));
    child.stdin.end(stdin);
  });
}

function nodeEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const key of ["PATH", "SYSTEMROOT", "WINDIR", "PATHEXT", "COMSPEC"]) {
    if (process.env[key]) env[key] = process.env[key];
  }
  return env;
}

function readIndex(root: string, box: string): StoredFile[] {
  const file = indexPath(root, requireBox(box));
  if (!fs.existsSync(file)) return [];
  try {
    if (fs.statSync(file).size > MAX_INDEX_BYTES) throw new AppError(413, "mirror_index_too_large", "沙箱索引过大");
    const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as { files?: StoredFile[] };
    return Array.isArray(parsed.files) ? parsed.files : [];
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(500, "mirror_index", "沙箱记录读不出来");
  }
}

function writeIndex(root: string, box: string, files: StoredFile[]): void {
  const file = indexPath(root, box);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ files }), "utf8");
  fs.renameSync(tmp, file);
}

function withTextRetry(root: string, box: string, id: string): MirrorFile {
  try {
    const row = readIndex(root, box).find((item) => item.id === id);
    if (!row) throw new AppError(404, "mirror_missing", "没有这份沙箱副本");
    return withText(treeOf(root, box), row);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    const row = readIndex(root, box).find((item) => item.id === id);
    if (!row) throw new AppError(404, "mirror_missing", "没有这份沙箱副本");
    return withText(treeOf(root, box), row);
  }
}

function withText(tree: string, row: StoredFile): MirrorFile {
  return {
    id: row.id,
    folder: row.folder,
    name: row.name,
    orderId: row.orderId,
    sourceName: row.sourceName,
    classification: row.classification ?? "internal",
    classificationSuggestion: row.classificationSuggestion,
    classificationEngine: row.classificationEngine,
    head: headOf(row),
    versions: row.versions.map((version, index) => ({
      at: version.at,
      engine: version.engine,
      label: versionLabel(row.name, version.file, index),
      text: fs.readFileSync(versionPath(tree, row, version.file), "utf8"),
      parent: parentAt(row, index),
      author: version.author || "未记录",
      branch: version.branch || "主线",
    })),
  };
}

function headOf(row: StoredFile): number {
  const count = row.versions.length;
  if (!count) return -1;
  const raw = typeof row.head === "number" && Number.isInteger(row.head) ? row.head : count - 1;
  return Math.min(Math.max(raw, 0), count - 1);
}

function parentAt(row: StoredFile, index: number): number | null {
  const version = row.versions[index];
  if (!version) return null;
  if (version.parent === null) return null;
  if (typeof version.parent === "number" && Number.isInteger(version.parent)) return version.parent;
  return index > 0 ? index - 1 : null;
}

function treeOf(root: string, box: string): string {
  return path.join(boxDir(root, box), "tree");
}

function indexPath(root: string, box: string): string {
  return path.join(boxDir(root, box), "index.json");
}

function boxDir(root: string, box: string): string {
  const dir = path.resolve(root, box);
  const base = path.resolve(root);
  if (dir !== path.join(base, box)) throw new AppError(400, "mirror_box", "沙箱编号无效");
  return dir;
}

function versionLabel(name: string, file: string, index: number): string {
  if (file === `${name}.${String(index + 1).padStart(3, "0")}`) return file;
  return `${name}.${String(index + 1).padStart(3, "0")}`;
}

function versionPath(tree: string, row: StoredFile, file: string): string {
  const suffix = file.startsWith(`${row.name}.`) ? file.slice(row.name.length + 1) : "";
  const named = /^[0-9]{3}$/.test(suffix);
  const legacy = /^v[0-9]{3}\.txt$/.test(file);
  if ((!named && !legacy) || file.includes("..") || file.includes("/") || file.includes("\\")) throw new AppError(400, "mirror_rejected", "沙箱拒绝写入");
  const dest = path.resolve(tree, row.folder, row.id, file);
  const base = path.resolve(tree);
  if (!dest.startsWith(base + path.sep)) throw new AppError(400, "mirror_rejected", "沙箱拒绝写入");
  return dest;
}

function requireBox(value: string): string {
  if (!UUID.test(value)) throw new AppError(400, "mirror_box", "沙箱编号无效");
  return value;
}

function requireFolder(value: string): "user" | "project" {
  if (value !== "user" && value !== "project") throw new AppError(400, "mirror_folder", "只能放进用户文件夹或项目文件夹");
  return value;
}

function requireName(value: string): string {
  const name = value.trim();
  const ext = path.extname(name).slice(1).toLowerCase();
  if (!name || name.length > 80 || name !== path.basename(name) || name.includes("..") || !TEXT.has(ext)) {
    throw new AppError(400, "mirror_name", "只接受不带路径的 md、txt、json、csv、svg、dxf、step、docx、xlsx、pptx、pdf 文件名");
  }
  return name;
}

function requireOrder(value: string): string {
  if (value && !/^[A-Za-z0-9._:-]{1,40}$/.test(value)) throw new AppError(400, "mirror_order", "订单号无效");
  return value;
}

function requireText(value: string): string {
  if (typeof value !== "string" || value.length > MAX_VERSION_BYTES) throw new AppError(400, "mirror_text", "正文不能超过 1 MB");
  return value;
}

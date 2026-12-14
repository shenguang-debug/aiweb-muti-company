/** 用户文件夹里的沙箱副本。源文件不写在这里。保存和回滚都只追加副本版本。 */

export const FOLDERS = [
  { id: "user", name: "用户文件夹" },
  { id: "project", name: "项目文件夹" },
] as const;

export type FolderId = (typeof FOLDERS)[number]["id"];
export type MirrorEngine = "docker" | "node";

const TEXT = new Set(["md", "txt", "json", "csv"]);
const IMAGE = new Set(["png", "jpg", "jpeg", "webp", "gif", "svg"]);
const OFFICE = new Set(["docx", "xlsx", "pptx"]);
const PDF = new Set(["pdf"]);
const SPECIAL = new Set(["step", "dwg", "dxf", "stp"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type Proposal = {
  id: string;
  name: string;
  folder: FolderId;
  orderId: string;
  sourceName: string;
  classification?: "public" | "internal" | "sensitive" | "secret";
  classificationSuggestion?: "public" | "internal" | "sensitive" | "secret";
  versions: { at: number; text: string; engine?: MirrorEngine; label?: string }[];
};

const KEY = "qp.sandbox.v1";
const BOX = "qp.sandbox.box";

export function extOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i >= 0 ? name.slice(i + 1).toLowerCase() : "";
}

export function isTextFile(name: string): boolean {
  return TEXT.has(extOf(name));
}

export function isImageFile(name: string): boolean {
  return IMAGE.has(extOf(name));
}

export function isOfficeFile(name: string): boolean {
  return OFFICE.has(extOf(name));
}

export function isPdfFile(name: string): boolean {
  return PDF.has(extOf(name));
}

export function isSpecialFile(name: string): boolean {
  return SPECIAL.has(extOf(name));
}

export function sandboxBox(): string {
  let id = sessionStorage.getItem(BOX);
  if (!id || !UUID.test(id)) {
    id = crypto.randomUUID();
    sessionStorage.setItem(BOX, id);
  }
  return id;
}

export function loadProposals(): Proposal[] {
  try {
    const raw = sessionStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as Proposal[]) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.map((row) => ({ ...row, folder: row.folder === "project" ? "project" : "user" }));
  } catch {
    return [];
  }
}

export function saveProposals(rows: Proposal[]): void {
  sessionStorage.setItem(KEY, JSON.stringify(rows));
}

export function currentText(row: Proposal): string {
  return row.versions.at(-1)?.text ?? "";
}

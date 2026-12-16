import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = process.argv[2] ? path.resolve(process.argv[2]) : "";
const input = JSON.parse(readFileSync(0, "utf8"));
const rel = typeof input.rel === "string" ? input.rel : "";
const text = input.text;
const version = /^(user|project)\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/[^/\\]+\.(md|txt|json|csv|svg|dxf|step|stp|docx|xlsx|pptx|pdf)\.[0-9]{3}$/i;

function fail(error) {
  process.stdout.write(JSON.stringify({ ok: false, error }));
  process.exit(0);
}

if (!root || !version.test(rel) || rel.includes("..") || typeof text !== "string" || text.length > 1_000_000) fail("沙箱拒绝写入");
const dest = path.resolve(root, ...rel.split("/"));
if (!dest.startsWith(path.resolve(root) + path.sep)) fail("沙箱拒绝写入");
mkdirSync(path.dirname(dest), { recursive: true });
const tmp = `${dest}.tmp`;
writeFileSync(tmp, text, "utf8");
renameSync(tmp, dest);
process.stdout.write(JSON.stringify({ ok: true, bytes: Buffer.byteLength(text) }));

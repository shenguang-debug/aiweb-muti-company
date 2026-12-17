import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import type { DevEntry } from "./root.ts";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
};

export function splitEntry(pathname: string, entries: DevEntry[]): { prefix: string; rest: string } {
  const prefixed = entries
    .filter((entry) => entry.path !== "/")
    .sort((left, right) => right.path.length - left.path.length);
  for (const entry of prefixed) {
    if (pathname === entry.path || pathname.startsWith(`${entry.path}/`)) {
      const rest = pathname.slice(entry.path.length) || "/";
      return { prefix: entry.path, rest: rest.startsWith("/") ? rest : `/${rest}` };
    }
  }
  return { prefix: "", rest: pathname };
}

export function rewriteHtml(html: string, prefix: string, entries: DevEntry[] = []): string {
  if (!prefix) return html;
  return html.replace(/\b(href|src|action)="(\/(?!\/)[^"]*)"/g, (match, attr: string, target: string) => {
    if (isEntryPath(target, entries)) return match;
    return `${attr}="${prefix}${target}"`;
  });
}

function isEntryPath(pathname: string, entries: DevEntry[]): boolean {
  const trimmed = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  return entries.some((entry) => entry.path === pathname || entry.path === trimmed);
}

export function isApiPath(pathname: string): boolean {
  return pathname === "/health" || pathname === "/api" || pathname.startsWith("/api/");
}

/** 旧地址只负责跳走，页面本身已经不在。 */
export function retiredTarget(pathname: string): string | null {
  if (pathname === "/ide" || pathname.startsWith("/ide/")) return "/workspace/agent/?pane=files";
  if (pathname === "/workspace/ide" || pathname.startsWith("/workspace/ide/")) {
    return "/workspace/agent/?pane=files";
  }
  if (pathname === "/workspace/access" || pathname.startsWith("/workspace/access/")) return "/workspace/";
  if (pathname === "/studio" || pathname === "/studio/" || pathname.startsWith("/studio/")) return "/workspace/admin/";
  return null;
}

export function ownerHome(pathname: string): boolean {
  if (pathname === "/workspace") return true;
  if (!pathname.startsWith("/workspace/")) return false;
  const rel = pathname.slice("/workspace/".length);
  return !(rel === "admin" || rel.startsWith("admin/"));
}

export function tryServeStatic(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  staticRoot: string,
  entries: DevEntry[],
): boolean {
  const url = new URL(req.url ?? "/", "http://127.0.0.1");
  if (isApiPath(url.pathname)) return false;
  const retired = retiredTarget(url.pathname);
  if (retired) {
    res.writeHead(302, { location: retired, "cache-control": "no-store" });
    res.end();
    return true;
  }
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
    res.end("方法不被允许");
    return true;
  }
  const { prefix, rest } = splitEntry(url.pathname, entries);
  const file = resolveFile(staticRoot, rest);
  if (!file) {
    const missing = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>找不到页面</title><body><p>找不到页面。</p><p><a href="${prefix || ""}/">回到入口</a></p></body></html>`;
    res.writeHead(404, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" });
    res.end(req.method === "HEAD" ? undefined : missing);
    return true;
  }
  const type = TYPES[path.extname(file).toLowerCase()] ?? "application/octet-stream";
  let body: Buffer = fs.readFileSync(file);
  if (type.startsWith("text/html")) body = Buffer.from(rewriteHtml(body.toString("utf8"), prefix, entries));
  res.writeHead(200, {
    "content-type": type,
    "content-length": body.length,
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  res.end(req.method === "HEAD" ? undefined : body);
  return true;
}

function resolveFile(root: string, pathname: string): string | null {
  const candidates = [pathname];
  if (pathname.endsWith("/")) candidates.push(`${pathname}index.html`);
  else candidates.push(`${pathname}/index.html`, `${pathname}.html`);
  for (const candidate of candidates) {
    const file = safeFile(root, candidate);
    if (file && fs.existsSync(file) && fs.statSync(file).isFile()) return file;
  }
  return null;
}

function safeFile(root: string, pathname: string): string | null {
  let decoded = pathname;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded.includes("\0")) return null;
  const relative = decoded.replace(/^\/+/, "");
  const full = path.resolve(root, relative);
  const fromRoot = path.relative(root, full);
  if (fromRoot.startsWith("..") || path.isAbsolute(fromRoot)) return null;
  return full;
}

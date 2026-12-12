//! 静态网页托管：把 `web/dist` 原样发出去，网页代码一行不改。

use crate::http::Response;
use std::path::{Path, PathBuf};

pub fn content_type(path: &Path) -> &'static str {
    match path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase()
        .as_str()
    {
        "html" | "htm" => "text/html; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "json" => "application/json; charset=utf-8",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "ico" => "image/x-icon",
        "woff2" => "font/woff2",
        "woff" => "font/woff",
        "ttf" => "font/ttf",
        "map" => "application/json; charset=utf-8",
        "txt" | "md" => "text/plain; charset=utf-8",
        _ => "application/octet-stream",
    }
}

/// 把 URL 路径映射到 root 里的文件；目录补 index.html。
pub fn resolve(root: &Path, url_path: &str) -> Option<PathBuf> {
    let decoded = crate::http::percent_decode(url_path);
    let rel = decoded.trim_start_matches('/');
    let mut candidate = root.to_path_buf();
    for seg in rel.split('/') {
        if seg.is_empty() || seg == "." {
            continue;
        }
        if seg == ".." {
            return None; // 不允许跳出根目录
        }
        candidate.push(seg);
    }

    if candidate.is_dir() {
        candidate.push("index.html");
    }
    if candidate.is_file() {
        // 再确认一次（防止符号链接/短路径绕过）
        let canon_root = root.canonicalize().ok()?;
        let canon = candidate.canonicalize().ok()?;
        if canon.starts_with(&canon_root) {
            return Some(canon);
        }
    }
    None
}

pub fn serve(root: &Path, url_path: &str) -> Response {
    match resolve(root, url_path) {
        Some(file) => match std::fs::read(&file) {
            Ok(bytes) => Response::text(200, content_type(&file), bytes),
            Err(e) => Response::text(
                500,
                "text/plain; charset=utf-8",
                format!("读取 {} 失败：{e}", file.display()),
            ),
        },
        None => {
            let index = root.join("index.html");
            let last = url_path.rsplit('/').next().unwrap_or("");
            let looks_like_page = !last.contains('.');
            if index.is_file() && looks_like_page && !url_path.starts_with("/api/") {
                // 前端路由兜底：未知路径交回首页（Astro 是静态站，正常情况用不到）
                if let Ok(bytes) = std::fs::read(&index) {
                    return Response::text(200, "text/html; charset=utf-8", bytes);
                }
            }
            Response::text(
                404,
                "text/plain; charset=utf-8",
                format!(
                    "404 · 没有这个页面：{}\n静态目录：{}",
                    url_path,
                    root.display()
                ),
            )
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn blocks_path_traversal() {
        let root = std::env::temp_dir();
        assert!(resolve(&root, "/../Windows/win.ini").is_none());
        assert!(resolve(&root, "/%2e%2e/%2e%2e/etc/passwd").is_none());
    }

    #[test]
    fn content_types() {
        assert_eq!(
            content_type(Path::new("a.html")),
            "text/html; charset=utf-8"
        );
        assert_eq!(
            content_type(Path::new("a.js")),
            "text/javascript; charset=utf-8"
        );
        assert_eq!(content_type(Path::new("a.svg")), "image/svg+xml");
    }
}

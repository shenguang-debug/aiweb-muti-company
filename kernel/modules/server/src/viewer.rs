//! Viewer/icon registry needed by the department IDE.
//!
//! The glyphs point at the Seti icon font shipped with the VS Code/Cursor
//! theme-seti extension (MIT). We copy only the font and the small mapping we
//! use, not the Cursor application or its proprietary icon font.

use serde::Serialize;
use serde_json::{json, Value};
use std::path::Path;

#[derive(Serialize, Clone, Debug)]
pub struct IconSpec {
    pub id: &'static str,
    pub label: &'static str,
    pub glyph: String,
    pub color: &'static str,
    pub viewer: &'static str,
}

fn spec(id: &'static str, label: &'static str, glyph: u32, color: &'static str, viewer: &'static str) -> IconSpec {
    IconSpec {
        id,
        label,
        glyph: char::from_u32(glyph).map(|c| c.to_string()).unwrap_or_default(),
        color,
        viewer,
    }
}

/// Map a file extension or our internal kind to the needed Seti glyph.
pub fn icon_for(kind: &str) -> IconSpec {
    match kind.to_ascii_lowercase().as_str() {
        "md" | "markdown" => spec("markdown", "Markdown", 0xE060, "#519aba", "markdown"),
        "rs" | "rust" => spec("rust", "Rust", 0xE082, "#6d8086", "code"),
        "py" | "python" => spec("python", "Python", 0xE07B, "#519aba", "code"),
        "sql" | "db" => spec("sql", "SQL", 0xE022, "#f55385", "sql"),
        "json" => spec("json", "JSON", 0xE055, "#cbcb41", "code"),
        "pdf" => spec("pdf", "PDF", 0xE06D, "#cc3e44", "pdf"),
        "doc" | "docx" => spec("word", "Word", 0xE0A3, "#519aba", "office"),
        "xls" | "xlsx" => spec("excel", "Excel", 0xE0A4, "#8dc149", "office"),
        "js" | "jsx" => spec("javascript", "JavaScript", 0xE051, "#cbcb41", "code"),
        "ts" | "tsx" => spec("typescript", "TypeScript", 0xE099, "#519aba", "code"),
        "html" => spec("html", "HTML", 0xE048, "#519aba", "code"),
        "css" | "scss" => spec("css", "CSS", 0xE01D, "#519aba", "code"),
        "yaml" | "yml" | "toml" => spec("config", "Config", 0xE019, "#6d8086", "code"),
        "sh" | "bash" => spec("shell", "Shell", 0xE089, "#8dc149", "code"),
        "xml" => spec("xml", "XML", 0xE0A5, "#e37933", "code"),
        "go" => spec("go", "Go", 0xE039, "#519aba", "code"),
        "c" | "h" => spec("c", "C", 0xE00C, "#519aba", "code"),
        "cpp" | "hpp" => spec("cpp", "C++", 0xE01A, "#519aba", "code"),
        "java" => spec("java", "Java", 0xE050, "#cc3e44", "code"),
        "step" | "stp" => spec("step", "STEP", 0xE023, "#d4d7d6", "3d"),
        _ => spec("file", "File", 0xE023, "#d4d7d6", "code"),
    }
}

pub fn meta_for(path: &str) -> Value {
    let ext = Path::new(path)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    let icon = icon_for(&ext);
    json!({
        "ok": true,
        "path": path,
        "extension": ext,
        "icon": icon,
        "renderer": icon.viewer,
        "editable": icon.viewer == "code" || icon.viewer == "markdown",
        "readonly": matches!(icon.viewer, "pdf" | "office" | "3d" | "sql")
    })
}

pub fn catalog() -> Value {
    let kinds = [
        "md", "rs", "py", "sql", "json", "pdf", "docx", "xlsx", "js", "ts", "html", "css",
        "yaml", "sh", "xml", "go", "c", "cpp", "java", "step",
    ];
    Value::Array(kinds.iter().map(|k| serde_json::to_value(icon_for(k)).unwrap_or(Value::Null)).collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn needed_icons_have_glyphs() {
        for kind in ["md", "rs", "py", "sql", "json", "pdf", "docx", "xlsx", "step"] {
            let icon = icon_for(kind);
            assert!(!icon.glyph.is_empty(), "{kind}");
            assert!(icon.viewer == "markdown" || icon.viewer == "code" || icon.viewer == "office" || icon.viewer == "pdf" || icon.viewer == "3d" || icon.viewer == "sql");
        }
        assert_eq!(icon_for("md").viewer, "markdown");
        assert_eq!(icon_for("pdf").viewer, "pdf");
        assert_eq!(icon_for("docx").viewer, "office");
    }

    #[test]
    fn meta_marks_readonly_viewers() {
        assert_eq!(meta_for("a.pdf")["readonly"], true);
        assert_eq!(meta_for("a.rs")["editable"], true);
    }
}

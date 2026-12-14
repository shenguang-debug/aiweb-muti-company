//! IDE 工作台的文档、审批、Todo 与预览数据接口。
//!
//! 这是工作台从静态原型进入「Rust 内核 + Astro 前端」的第一条垂直切片：
//! 文件内容、版本备份、部门审批和 Todo 都有真实落盘状态；Office/PDF/3D
//! 由前端 viewer 适配器读取同一份 file descriptor，后续可替换为原生渲染。

use crate::http::{Request, Response};
use crate::Ctx;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use std::time::{SystemTime, UNIX_EPOCH};
use rusqlite::{Connection, OpenFlags, types::ValueRef};
#[cfg(feature = "pdfium")]
use pdfium_render::prelude::*;

#[cfg(not(feature = "pdfium"))]
const NO_PDF_ENGINE: &str = "这一构建没有 PDF 引擎";
#[allow(unused_imports)]
use ocrs::{ImageSource, OcrEngine, OcrEngineParams};
#[allow(unused_imports)]
use rten::Model;

const FILE_NAME: &str = "报价单-v3.md";
const DEFAULT_BODY: &str = r#"# 报价单 · 东岭工程机械
> 订单 b20261126102000 · 版本 v3 · 待部门审批

## 交付范围
- 机型：EGP-U · U 型双筒折返
- 排量：10 L · 数量：8 套
- 交期：2026-12-10 · 交付地：河北石家庄

## 报价明细
| 项目 | 金额 |
| --- | ---: |
| 总成 | 179,200 |
| 定金 | 0 |
| 尾款 | 179,200 |

## 接收标准
- [x] 客户、机型、排量、数量齐全
- [x] 财务毛利 ≥ 18%
- [x] 交期与产能匹配
- [ ] 客户确认最终版本
"#;

#[derive(Serialize, Deserialize, Clone)]
pub struct Todo {
    pub text: String,
    pub done: bool,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct Review {
    pub id: String,
    pub file: String,
    pub author: String,
    pub author_id: String,
    pub dept: String,
    pub status: String,
    pub submitted_at: u64,
    pub reviewer: String,
    pub reviewer_id: String,
    pub decided_at: Option<u64>,
    pub note: String,
    pub version: u32,
    pub add: u32,
    pub del: u32,
    pub backup: Option<String>,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(default)]
pub struct IdeState {
    pub approval: String,
    pub version: u32,
    pub todos: Vec<Todo>,
    pub backups: Vec<String>,
    pub saved: String,
    pub last_saved: u64,
    pub draft: Option<String>,
    pub draft_path: Option<String>,
    pub reviews: Vec<Review>,
}

impl Default for IdeState {
    fn default() -> Self {
        Self {
            approval: "待部长审批".into(),
            version: 3,
            todos: vec![
                Todo { text: "核对客户交期".into(), done: true },
                Todo { text: "补充尾款条款".into(), done: false },
                Todo { text: "提交部门经理审批".into(), done: false },
            ],
            backups: vec![
                "报价单-v2.backup".into(),
                "报价单-v1.backup".into(),
                "华北矿运报价-v1.backup".into(),
                "产品方案-v2.backup".into(),
            ],
            saved: DEFAULT_BODY.into(),
            last_saved: 0,
            draft: Some(DEFAULT_BODY.into()),
            draft_path: Some(FILE_NAME.into()),
            reviews: vec![
                Review {
                    id: "RV-20261128-01".into(), file: FILE_NAME.into(),
                    author: "陈默".into(), author_id: "s00002CS".into(), dept: "客服 · 销售".into(),
                    status: "审查中".into(), submitted_at: 0,
                    reviewer: String::new(), reviewer_id: String::new(), decided_at: None,
                    note: "报价单 v3 待部门经理复核".into(), version: 3,
                    add: 12, del: 3, backup: Some("报价单-v3.backup".into()),
                },
                Review {
                    id: "RV-20261127-02".into(), file: "报价单-v2.md".into(),
                    author: "王敏".into(), author_id: "s00003FIN".into(), dept: "财务".into(),
                    status: "已通过".into(), submitted_at: 0,
                    reviewer: "部门经理".into(), reviewer_id: String::new(), decided_at: Some(0),
                    note: "核对毛利与付款条件，通过".into(), version: 2,
                    add: 8, del: 2, backup: Some("报价单-v2.backup".into()),
                },
            ],
        }
    }
}

fn ide_dir(ctx: &Ctx) -> PathBuf {
    ctx.var_dir.join("ide")
}

fn state_path(ctx: &Ctx) -> PathBuf {
    ide_dir(ctx).join("state.json")
}

fn workspace_dir(ctx: &Ctx) -> PathBuf {
    ide_dir(ctx).join("workspace")
}

fn rendered_dir(ctx: &Ctx) -> PathBuf { ide_dir(ctx).join("rendered") }

fn render_path(ctx: &Ctx, raw: &str) -> Option<PathBuf> {
    let raw = raw.trim().trim_start_matches('/');
    if raw.is_empty() || raw.contains("..") { return None; }
    let p = if let Some(rest) = raw.strip_prefix("rendered/") {
        rendered_dir(ctx).join(rest)
    } else {
        safe_path(ctx, raw)?
    };
    p.is_file().then_some(p)
}


#[cfg(feature = "pdfium")]
fn pdfium_dll_path() -> Option<PathBuf> {
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Ok(p) = std::env::var("MA_PDFIUM_PATH") { candidates.push(PathBuf::from(p)); }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            candidates.push(dir.join("pdfium.dll"));
            candidates.push(dir.join("lib").join("pdfium.dll"));
        }
    }
    candidates.push(PathBuf::from("pdfium.dll"));
    candidates.push(PathBuf::from("lib/pdfium.dll"));
    candidates.into_iter().find(|p| p.is_file())
}

#[cfg(feature = "pdfium")]
fn with_pdfium<T>(f: impl FnOnce(&Pdfium) -> Result<T, String>) -> Result<T, String> {
    thread_local! {
        static SLOT: std::cell::RefCell<Option<Result<Pdfium, String>>> = const { std::cell::RefCell::new(None) };
    }
    SLOT.with(|slot| {
        let mut guard = slot.borrow_mut();
        if guard.is_none() {
            let loaded = (|| {
                let path = pdfium_dll_path().ok_or_else(|| "没有找到随产品打包的 pdfium.dll".to_string())?;
                let bindings = Pdfium::bind_to_library(&path)
                    .map_err(|e| format!("加载 pdfium.dll 失败（{}）：{e}", path.display()))?;
                Ok(Pdfium::new(bindings))
            })();
            *guard = Some(loaded);
        }
        match guard.as_ref() {
            Some(Ok(pdfium)) => f(pdfium),
            Some(Err(error)) => Err(error.clone()),
            None => Err("PDF 引擎没有就绪".into()),
        }
    })
}

#[cfg(feature = "pdfium")]
fn pdf_page_count(pdf: &Path) -> Result<usize, String> {
    with_pdfium(|pdfium| {
        let doc = pdfium.load_pdf_from_file(pdf, None).map_err(|e| format!("打开 PDF 失败：{e}"))?;
        Ok(doc.pages().len() as usize)
    })
}

#[cfg(feature = "pdfium")]
fn pdf_meta_value(doc: &PdfDocument<'_>, tag: PdfDocumentMetadataTagType) -> String {
    doc.metadata().get(tag).map(|t| t.value().to_string()).unwrap_or_default()
}

#[cfg(feature = "pdfium")]
fn pdf_text(pdf: &Path) -> Result<String, String> {
    with_pdfium(|pdfium| {
        let doc = pdfium.load_pdf_from_file(pdf, None).map_err(|e| format!("打开 PDF 失败：{e}"))?;
        let mut out = String::new();
        for (i, page) in doc.pages().iter().enumerate() {
            if i > 0 { out.push('\u{c}'); }
            let text = page.text().map_err(|e| format!("读取 PDF 文本失败：{e}"))?;
            out.push_str(&text.all());
        }
        Ok(out)
    })
}

fn pdf_render_png(_pdf: &Path, _page_no: u32, _dpi: u32) -> Result<Vec<u8>, String> {
    Err("这一构建的 PDF 引擎只提供阅读和复制".into())
}

#[cfg(not(feature = "pdfium"))]
fn pdf_page_count(_pdf: &Path) -> Result<usize, String> {
    Err(NO_PDF_ENGINE.into())
}

#[cfg(not(feature = "pdfium"))]
fn pdf_text(_pdf: &Path) -> Result<String, String> {
    Err(NO_PDF_ENGINE.into())
}

fn ensure_pdf(ctx: &Ctx, raw: &str) -> Result<PathBuf, String> {
    let full = render_path(ctx, raw).ok_or_else(|| "文件不存在".to_string())?;
    let is_pdf = full.extension().and_then(|e| e.to_str()).map(|e| e.eq_ignore_ascii_case("pdf")) == Some(true);
    if is_pdf { Ok(full) } else { Err("这个文件不是 PDF；Office 文件请走文档预览接口".into()) }
}

#[cfg(feature = "pdfium")]
fn pdf_info_body(req: &Request, ctx: &Ctx) -> Response {
    let path = req.query_param("path").unwrap_or_default();
    let pdf = match ensure_pdf(ctx, &path) { Ok(p) => p, Err(e) => return bad(404, e) };
    let value = match with_pdfium(|pdfium| {
        let doc = pdfium.load_pdf_from_file(&pdf, None).map_err(|e| format!("打开 PDF 失败：{e}"))?;
        let pages = doc.pages().len();
        let size = fs::metadata(&pdf).map(|m| m.len()).unwrap_or(0);
        let version = format!("{:?}", doc.version()).replace("Pdf", "").replace("_", ".");
        Ok(json!({
            "ok": true,
            "pages": pages,
            "file_size": size,
            "pdf_version": version,
            "title": pdf_meta_value(&doc, PdfDocumentMetadataTagType::Title),
            "creator": pdf_meta_value(&doc, PdfDocumentMetadataTagType::Creator),
            "producer": pdf_meta_value(&doc, PdfDocumentMetadataTagType::Producer),
            "source": pdf.file_name().and_then(|s| s.to_str()).unwrap_or("document.pdf"),
            "engine": "pdfium-read"
        }))
    }) {
        Ok(value) => value,
        Err(error) => return bad(500, error),
    };
    Response::json(200, &value)
}

#[cfg(not(feature = "pdfium"))]
fn pdf_info_body(req: &Request, ctx: &Ctx) -> Response {
    let path = req.query_param("path").unwrap_or_default();
    if let Err(e) = ensure_pdf(ctx, &path) {
        return bad(404, e);
    }
    bad(501, NO_PDF_ENGINE)
}

fn pdf_render_body(req: &Request, ctx: &Ctx) -> Response {
    let path = req.query_param("path").unwrap_or_default();
    let pdf = match ensure_pdf(ctx, &path) { Ok(p) => p, Err(e) => return bad(404, e) };
    let page = req.query_param("page").and_then(|v| v.parse::<u32>().ok()).unwrap_or(1).max(1);
    let dpi = req.query_param("dpi").and_then(|v| v.parse::<u32>().ok()).unwrap_or(110).clamp(48, 220);
    let outdir = rendered_dir(ctx).join("pdf");
    if let Err(e) = fs::create_dir_all(&outdir) { return bad(500, e.to_string()); }
    let stem = pdf.file_stem().and_then(|s| s.to_str()).unwrap_or("document");
    let target = outdir.join(format!("{stem}-p{page}-{dpi}.png"));
    if !target.is_file() {
        match pdf_render_png(&pdf, page, dpi) {
            Ok(bytes) => { if let Err(e) = fs::write(&target, bytes) { return bad(500, e.to_string()); } }
            Err(e) => return bad(500, e),
        }
    }
    match fs::read(&target) {
        Ok(bytes) => {
            let mut res = Response::text(200, "image/png", bytes);
            res.headers.push(("Cache-Control".into(), "no-store".into()));
            res
        }
        Err(e) => bad(500, format!("读取渲染结果失败：{e}")),
    }
}

fn pdf_text_body(req: &Request, ctx: &Ctx) -> Response {
    let path = req.query_param("path").unwrap_or_default();
    let pdf = match ensure_pdf(ctx, &path) { Ok(p) => p, Err(e) => return bad(404, e) };
    match pdf_text(&pdf) {
        Ok(text) => Response::json(200, &json!({"ok":true,"text":text,"engine":"pdfium-embedded"})),
        Err(e) => bad(500, e),
    }
}

fn raw_file(req: &Request, ctx: &Ctx) -> Response {
    let path = req.query_param("path").unwrap_or_else(|| FILE_NAME.into());
    let full = match render_path(ctx, &path) { Some(p) => p, None => return bad(404, "文件不存在") };
    let ext = full.extension().and_then(|e| e.to_str()).unwrap_or("").to_ascii_lowercase();
    if ext != "pdf" { return bad(422, "纯 Rust 模式只直接返回 PDF；Office 文件请走文档预览"); }
    match fs::read(&full) {
        Ok(bytes) => {
            let mut res = Response::text(200, "application/pdf", bytes);
            res.headers.push(("Content-Disposition".into(), "inline".into()));
            res.headers.push(("Cache-Control".into(), "no-store".into()));
            res
        }
        Err(e) => bad(500, format!("读取 PDF 失败：{e}")),
    }
}

fn convert_body(req: &Request, ctx: &Ctx) -> Response {
    let body = match req.json() { Some(v) => v, None => return bad(400, "请求体必须是 JSON") };
    let path = body.get("path").and_then(|v| v.as_str()).unwrap_or("");
    let target = body.get("target").and_then(|v| v.as_str()).unwrap_or("txt").to_ascii_lowercase();
    let full = match safe_path(ctx, path) { Some(p) if p.is_file() => p, _ => return bad(404, "文件不存在") };
    let ext = full.extension().and_then(|e| e.to_str()).unwrap_or("").to_ascii_lowercase();
    if ext != "pdf" {
        return bad(422, "纯 Rust 模式只支持 PDF → 文本 / Markdown / HTML；Office 文件请直接预览");
    }
    if !["txt", "md", "markdown", "html"].contains(&target.as_str()) {
        return bad(422, "纯 Rust 模式不再生成 Office 文件，可选目标是 txt / md / html");
    }
    let text = match pdf_text(&full) { Ok(t) => t, Err(e) => return bad(500, e) };
    let outdir = rendered_dir(ctx).join("converted");
    if let Err(e) = fs::create_dir_all(&outdir) { return bad(500, e.to_string()); }
    let stem = full.file_stem().and_then(|s| s.to_str()).unwrap_or("document");
    let output = outdir.join(format!("{stem}.{target}"));
    let body_text = if target == "html" {
        format!("<!doctype html><meta charset=\"utf-8\"><title>{}</title><pre style=\"white-space:pre-wrap;font-family:system-ui;line-height:1.8\">{}</pre>", crate::office::html_escape(stem), crate::office::html_escape(&text))
    } else {
        text
    };
    if let Err(e) = fs::write(&output, body_text) { return bad(500, e.to_string()); }
    Response::json(200, &json!({
        "ok": true,
        "path": format!("rendered/converted/{}", output.file_name().and_then(|s| s.to_str()).unwrap_or("output")),
        "target": target,
        "engine": "pdfium-read"
    }))
}

fn office_write_body(req: &Request, ctx: &Ctx) -> Response {
    let body = match req.json() { Some(v) => v, None => return bad(400, "请求体必须是 JSON") };
    let path = body.get("path").and_then(|v| v.as_str()).unwrap_or("");
    let text = body.get("text").and_then(|v| v.as_str()).unwrap_or("");
    let name = path.rsplit(['/', '\\']).next().unwrap_or(path);
    if !name.contains(".sandbox.") {
        return bad(409, "Office 只写入带 .sandbox. 的副本，项目源文件保持只读");
    }
    let ext = name.rsplit('.').next().unwrap_or("").to_ascii_lowercase();
    if ext == "pdf" { return bad(409, "PDF 只提供阅读和复制"); }
    let bytes = match crate::office::write_document(&ext, text) { Ok(b) => b, Err(e) => return bad(422, e) };
    let full = match safe_path(ctx, path) { Some(p) => p, None => return bad(400, "路径无效") };
    if let Some(parent) = full.parent() {
        if let Err(e) = fs::create_dir_all(parent) { return bad(500, e.to_string()); }
    }
    let len = bytes.len();
    if let Err(e) = fs::write(&full, bytes) { return bad(500, e.to_string()); }
    Response::json(200, &json!({"ok": true, "path": path, "kind": ext, "bytes": len}))
}

fn document_body(req: &Request, ctx: &Ctx) -> Response {
    let path = req.query_param("path").unwrap_or_default();
    let full = match render_path(ctx, &path) { Some(p) => p, None => return bad(404, "文件不存在") };
    match crate::office::render_document(&full) {
        Ok((kind, html)) => Response::json(200, &json!({
            "ok": true,
            "kind": kind,
            "name": full.file_name().and_then(|s| s.to_str()).unwrap_or("document"),
            "html": html,
            "engine": "rust-ooxml"
        })),
        Err(e) => bad(422, e),
    }
}

#[allow(dead_code)]
fn model_path(name: &str) -> Option<PathBuf> {
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Ok(p) = std::env::var("MA_OCR_MODEL_DIR") { candidates.push(PathBuf::from(p)); }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            candidates.push(dir.join("models").join(name));
            candidates.push(dir.join("lib").join("models").join(name));
        }
    }
    candidates.push(PathBuf::from("models").join(name));
    candidates.push(PathBuf::from("lib/models").join(name));
    candidates.into_iter().find(|p| p.is_file())
}

#[allow(dead_code)]
fn ocr_engine() -> Result<&'static std::sync::Mutex<OcrEngine>, String> {
    static ENGINE: OnceLock<Result<std::sync::Mutex<OcrEngine>, String>> = OnceLock::new();
    let value = ENGINE.get_or_init(|| {
        let det = model_path("text-detection.onnx").ok_or_else(|| "没有找到 text-detection.onnx".to_string())?;
        let rec = model_path("text-recognition.onnx").ok_or_else(|| "没有找到 text-recognition.onnx".to_string())?;
        let detection_model = Model::load_file(det).map_err(|e| format!("加载 text-detection.onnx 失败：{e}"))?;
        let recognition_model = Model::load_file(rec).map_err(|e| format!("加载 text-recognition.onnx 失败：{e}"))?;
        let engine = OcrEngine::new(OcrEngineParams {
            detection_model: Some(detection_model),
            recognition_model: Some(recognition_model),
            ..Default::default()
        }).map_err(|e| format!("初始化 OCR 引擎失败：{e}"))?;
        Ok(std::sync::Mutex::new(engine))
    });
    match value { Ok(e) => Ok(e), Err(e) => Err(e.clone()) }
}

fn ocr_pdf(_ctx: &Ctx, pdf: &Path) -> Result<String, String> {
    let text = pdf_text(pdf)?;
    if text.trim().is_empty() {
        return Err("这一构建的 PDF 引擎只提供阅读和复制，没有扫到可复制的文本层".into());
    }
    Ok(text)
}

fn ocr_body(req: &Request, ctx: &Ctx) -> Response {
    let body = match req.json() { Some(v) => v, None => return bad(400, "请求体必须是 JSON") };
    let path = body.get("path").and_then(|v| v.as_str()).unwrap_or("");
    let full = match ensure_pdf(ctx, path) { Ok(p) => p, Err(e) => return bad(404, e) };
    match ocr_pdf(ctx, &full) {
        Ok(text) => {
            let outdir = rendered_dir(ctx).join("ocr");
            if let Err(e) = fs::create_dir_all(&outdir) { return bad(500, e.to_string()); }
            let stem = full.file_stem().and_then(|s| s.to_str()).unwrap_or("document");
            let output = outdir.join(format!("{stem}.txt"));
            if let Err(e) = fs::write(&output, &text) { return bad(500, e.to_string()); }
            Response::json(200, &json!({
                "ok": true,
                "path": format!("rendered/ocr/{}", output.file_name().and_then(|s| s.to_str()).unwrap_or("ocr.txt")),
                "text": text,
                "engine": "pdfium-read",
                "message": "已复制文本层"
            }))
        }
        Err(e) => bad(422, e),
    }
}

fn letos_body(_req: &Request, _ctx: &Ctx) -> Response {
    Response::json(200, &json!({
        "ok": true,
        "builtin": true,
        "message": "SQL 工作台已内置在 Rust 内核中，不再启动 Letos 外部程序"
    }))
}

fn open_external_body(_req: &Request, _ctx: &Ctx) -> Response {
    bad(410, "纯 Rust 模式不启动外部 Office 程序；请在文档预览器中查看")
}

fn seed_text_files(ctx: &Ctx) {
    let dir = workspace_dir(ctx);
    let _ = fs::create_dir_all(&dir);
    let samples = [
        (FILE_NAME, DEFAULT_BODY),
        ("客户跟进记录.md", "--- 客户跟进记录 ---\n客户：东岭工程机械\n联系人：陈经理\n下一步：确认盖章版报价单。\n"),
        ("选型参数.json", "{\n  \"model\": \"EGP-U\",\n  \"displacement\": 10,\n  \"quantity\": 8\n}\n"),
        ("接口说明.rs", "//! 订单接口示例\n\npub struct Quote {\n    pub bill_id: String,\n    pub amount: i64,\n}\n"),
        ("数据清洗.py", "# 订单数据清洗示例\nimport csv\n\ndef normalize(path: str) -> list[dict]:\n    with open(path, newline='', encoding='utf-8') as f:\n        return list(csv.DictReader(f))\n"),
        ("分析查询.sql", "-- 只读：按状态统计订单\nSELECT status, COUNT(*) AS total\nFROM bill\nGROUP BY status;\n"),
    ];
    for (name, body) in samples {
        let path = dir.join(name);
        if !path.exists() {
            let _ = fs::write(path, body);
        }
    }
}

fn safe_path(ctx: &Ctx, raw: &str) -> Option<PathBuf> {
    let raw = raw.trim();
    if raw.is_empty() || raw.contains("..") || raw.starts_with('/') || raw.starts_with('\\') {
        return None;
    }
    let path = workspace_dir(ctx).join(raw);
    Some(path)
}

fn load(ctx: &Ctx) -> IdeState {
    seed_text_files(ctx);
    let path = state_path(ctx);
    if let Ok(raw) = fs::read_to_string(&path) {
        if let Ok(mut st) = serde_json::from_str::<IdeState>(&raw) {
            if st.draft.is_none() && st.reviews.iter().any(|r| r.status == "审查中") {
                st.draft = Some(st.saved.clone());
                st.draft_path = Some(FILE_NAME.into());
            }
            return st;
        }
    }
    let st = IdeState::default();
    let _ = persist(ctx, &st);
    st
}

fn persist(ctx: &Ctx, st: &IdeState) -> Result<(), String> {
    let dir = ide_dir(ctx);
    fs::create_dir_all(dir.join("backups")).map_err(|e| e.to_string())?;
    let raw = serde_json::to_vec_pretty(st).map_err(|e| e.to_string())?;
    fs::write(state_path(ctx), raw).map_err(|e| e.to_string())
}

fn now_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

#[derive(Clone)]
struct Actor {
    name: String,
    staff_id: String,
    dept: String,
    dept_id: String,
    title: String,
    grade: String,
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Grade { Staff, Manager, Owner }

impl Grade {
    fn as_str(self) -> &'static str { match self { Grade::Staff => "staff", Grade::Manager => "manager", Grade::Owner => "owner" } }
}

fn grade_from_title(title: &str) -> Grade {
    if title.contains("管理员") || title.contains("老板") { Grade::Owner }
    else if title.contains("主管") || title.contains("经理") || title.contains("部长") || title.contains("总监") || title.contains("负责人") { Grade::Manager }
    else { Grade::Staff }
}

fn welcome_marker(ctx: &Ctx, dept_id: &str) -> Option<PathBuf> {
    let safe: String = dept_id.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-').collect();
    if safe.is_empty() { return None; }
    Some(ide_dir(ctx).join("welcome").join(format!("{safe}.json")))
}

pub fn mark_dept_welcome(ctx: &Ctx, dept_id: &str) {
    if let Some(marker) = welcome_marker(ctx, dept_id) {
        if let Some(dir) = marker.parent() { let _ = fs::create_dir_all(dir); }
        let _ = fs::write(marker, br#"{"pending":true}"#);
    }
}

fn welcome_body(req: &Request, ctx: &Ctx) -> Response {
    let Some(a) = actor(req, ctx) else { return Response::json(401, &json!({"ok":false,"error":"请先登录员工账号"})) };
    if a.dept_id.is_empty() { return Response::json(200, &json!({"ok":true,"pending":false})); }
    let marker = welcome_marker(ctx, &a.dept_id);
    let pending = marker.as_ref().map(|p| p.is_file()).unwrap_or(false);
    Response::json(200, &json!({"ok":true,"pending":pending,"dept":a.dept,"name":a.name}))
}

fn welcome_done_body(req: &Request, ctx: &Ctx) -> Response {
    let Some(a) = actor(req, ctx) else { return Response::json(401, &json!({"ok":false,"error":"请先登录员工账号"})) };
    if let Some(marker) = welcome_marker(ctx, &a.dept_id) { let _ = fs::remove_file(marker); }
    Response::json(200, &json!({"ok":true,"pending":false}))
}

fn actor(req: &Request, ctx: &Ctx) -> Option<Actor> {
    let info = crate::routes::current_login(req, ctx)?;
    if info.role == ma_studio::LoginRole::Customer {
        return None;
    }
    let mut title = if info.staff_id.is_empty() { String::new() } else {
        ctx.appdb.staff_title(&info.staff_id).unwrap_or_default()
    };
    if title.is_empty() {
        title = ctx.appdb.staff_title_by_name(&info.name, &info.dept_name).unwrap_or_default();
    }
    let grade = if info.role == ma_studio::LoginRole::Owner { Grade::Owner } else { grade_from_title(&title) };
    Some(Actor {
        name: info.name,
        staff_id: info.staff_id,
        dept: info.dept_name,
        dept_id: info.dept_id,
        title,
        grade: grade.as_str().into(),
    })
}

fn can_review(a: &Actor) -> bool { matches!(a.grade.as_str(), "manager" | "owner") }

fn can_review_submission(a: &Actor, review: &Review) -> bool {
    can_review(a)
        && (a.grade == "owner"
            || (a.dept == review.dept && a.staff_id != review.author_id))
}

fn review_value(r: &Review) -> Value {
    json!({
        "id": r.id, "file": r.file, "author": r.author, "authorId": r.author_id,
        "dept": r.dept, "status": r.status, "submittedAt": r.submitted_at,
        "reviewer": r.reviewer, "reviewerId": r.reviewer_id, "decidedAt": r.decided_at,
        "note": r.note, "version": r.version, "add": r.add, "del": r.del, "backup": r.backup
    })
}

fn changes(st: &IdeState) -> Value {
    Value::Array(st.reviews.iter().map(review_value).collect())
}

fn current_content(ctx: &Ctx, st: &IdeState, path: &str) -> Option<String> {
    if st.draft_path.as_deref() == Some(path) {
        return st.draft.clone();
    }
    if let Some(text) = read_workspace(ctx, path) { return Some(text); }
    // 转换 / 文本提取产物在 var/ide/rendered/ 下，只允许读取文本类文件。
    let full = render_path(ctx, path)?;
    let ext = full.extension().and_then(|e| e.to_str()).unwrap_or("").to_ascii_lowercase();
    if !matches!(ext.as_str(), "txt" | "md" | "markdown" | "html" | "htm" | "json" | "csv") { return None; }
    fs::read_to_string(full).ok()
}

fn kind_for(path: &str) -> String {
    PathBuf::from(path).extension().and_then(|e| e.to_str()).unwrap_or("").to_ascii_lowercase()
}

fn tree(ctx: &Ctx) -> Value {
    let mut items = vec![
        json!({"name":"报价单-v3.md","path":"报价单-v3.md","kind":"md","group":"我的文件","status":"待审批","size":1840}),
        json!({"name":"客户跟进记录.md","path":"客户跟进记录.md","kind":"md","group":"我的文件","status":"","size":960}),
        json!({"name":"选型参数.json","path":"选型参数.json","kind":"json","group":"我的文件","status":"","size":410}),
        json!({"name":"产品方案.docx","path":"产品方案.docx","kind":"docx","group":"我的文件","status":"Office","size":18240}),
        json!({"name":"报价明细.xlsx","path":"报价明细.xlsx","kind":"xlsx","group":"我的文件","status":"Office","size":12400}),
        json!({"name":"产品演示.pptx","path":"产品演示.pptx","kind":"pptx","group":"我的文件","status":"Office","size":30550}),
        json!({"name":"排放公式.docx","path":"排放公式.docx","kind":"docx","group":"我的文件","status":"公式","size":35641}),
        json!({"name":"产品与工况手册.pdf","path":"产品与工况手册.pdf","kind":"pdf","group":"部门共享","status":"PDF","size":248000}),
        json!({"name":"EGP-U.step","path":"EGP-U.step","kind":"step","group":"部门共享","status":"3D","size":980000}),
        json!({"name":"订单账单","path":"orders","kind":"db","group":"SQL 数据","status":"只读","size":0}),
        json!({"name":"零件价格","path":"parts","kind":"db","group":"SQL 数据","status":"只读","size":0})
    ];
    let known: Vec<String> = items.iter().filter_map(|v| v.get("path").and_then(|p| p.as_str()).map(str::to_string)).collect();
    if let Ok(rd) = fs::read_dir(workspace_dir(ctx)) {
        let mut extra = Vec::new();
        for entry in rd.filter_map(Result::ok) {
            let p = entry.path();
            if !p.is_file() { continue; }
            let name = p.file_name().and_then(|s| s.to_str()).unwrap_or("").to_string();
            if name.is_empty() || known.contains(&name) { continue; }
            let kind = kind_for(&name);
            let supported = text_extension(&name);
            if !supported { continue; }
            let size = entry.metadata().map(|m| m.len()).unwrap_or(0);
            extra.push(json!({"name":name,"path":name,"kind":kind,"group":"我的文件","status":"","size":size}));
        }
        extra.sort_by(|a, b| a["path"].as_str().cmp(&b["path"].as_str()));
        items.extend(extra);
    }
    for item in items.iter_mut() {
        let path = item.get("path").and_then(|v| v.as_str()).unwrap_or("");
        let kind = item.get("kind").and_then(|v| v.as_str()).unwrap_or("");
        let icon = crate::viewer::icon_for(if kind.is_empty() { path.rsplit('.').next().unwrap_or("") } else { kind });
        item["icon"] = serde_json::to_value(icon).unwrap_or(Value::Null);
    }
    Value::Array(items)
}

fn supported_languages() -> Value {
    json!([
        {"id":"markdown","label":"Markdown","ext":["md","markdown"]},
        {"id":"json","label":"JSON","ext":["json"]},
        {"id":"rust","label":"Rust","ext":["rs"]},
        {"id":"python","label":"Python","ext":["py"]},
        {"id":"javascript","label":"JavaScript / TypeScript","ext":["js","jsx","ts","tsx"]},
        {"id":"sql","label":"SQL","ext":["sql"]},
        {"id":"web","label":"HTML / CSS / XML","ext":["html","css","scss","xml"]},
        {"id":"config","label":"YAML / TOML / CSV","ext":["yaml","yml","toml","csv"]},
        {"id":"shell","label":"Shell","ext":["sh","bash"]},
        {"id":"systems","label":"C / C++ / Go / Java / C#","ext":["c","h","cpp","hpp","go","java","cs"]}
    ])
}

fn metrics(ctx: &Ctx) -> Value {
    let stats = ctx.cache_stats.lock().unwrap_or_else(|e| e.into_inner());
    let lookups = stats.tool_hits + stats.tool_misses + stats.answer_hits + stats.answer_misses;
    let hits = stats.tool_hits + stats.answer_hits;
    let cache_hit = if lookups == 0 { 0 } else { hits * 100 / lookups };
    let context_pct = if stats.context_limit == 0 {
        0
    } else {
        stats.context_tokens.saturating_mul(100) / stats.context_limit
    };
    json!({
        "context_pct": context_pct,
        "context_tokens": stats.context_tokens,
        "context_limit": stats.context_limit,
        "cache_hit": cache_hit,
        "cache_tokens": hits,
        "cache_total": lookups,
        "gateway": "127.0.0.1:4310",
        "gateway_online": true,
        "latency_ms": stats.latency_ms
    })
}

fn read_workspace(ctx: &Ctx, path: &str) -> Option<String> {
    let full = safe_path(ctx, path)?;
    fs::read_to_string(full).ok()
}

fn envelope(ctx: &Ctx, st: &IdeState, a: &Actor) -> Value {
    json!({
        "ok": true,
        "user": {"name":a.name,"account":a.staff_id,"department":a.dept,"title":a.title,"role":a.grade},
        "can_review": can_review(a),
        "can_save": can_edit(a, FILE_NAME),
        "file": {"name": FILE_NAME, "kind":"md", "path": FILE_NAME, "content": current_content(ctx, st, FILE_NAME).unwrap_or(st.saved.clone())},
        "tree": tree(ctx),
        "languages": supported_languages(),
        "changes": changes(st),
        "reviews": st.reviews.iter().map(review_value).collect::<Vec<_>>(),
        "todos": st.todos,
        "approval": st.approval,
        "version": st.version,
        "backups": st.backups,
        "metrics": metrics(ctx),
        "updated_at": st.last_saved
    })
}

fn bad(status: u16, message: impl Into<String>) -> Response {
    Response::json(status, &json!({"ok":false,"error":message.into()}))
}

fn file_dept(path: &str) -> &'static str {
    match path {
        FILE_NAME | "客户跟进记录.md" | "选型参数.json" | "产品方案.docx" | "报价明细.xlsx" | "产品演示.pptx" | "排放公式.docx"
        | "接口说明.rs" | "数据清洗.py" | "分析查询.sql" => "客服 · 销售",
        _ => "部门共享",
    }
}

fn can_edit(a: &Actor, path: &str) -> bool {
    a.grade == "owner" || a.dept == file_dept(path) || file_dept(path) == "部门共享"
}

fn text_extension(path: &str) -> bool {
    let ext = PathBuf::from(path).extension().and_then(|e| e.to_str()).unwrap_or("").to_ascii_lowercase();
    matches!(ext.as_str(), "md" | "markdown" | "json" | "txt" | "rs" | "py" | "js" | "ts" | "tsx" | "jsx" | "sql" | "yaml" | "yml" | "toml" | "html" | "css" | "scss" | "xml" | "csv" | "log" | "sh" | "go" | "java" | "c" | "h" | "cpp" | "hpp" | "cs" | "rb" | "php")
}

fn save_body(req: &Request, ctx: &Ctx, a: &Actor) -> Response {
    let body = match req.json() {
        Some(v) => v,
        None => return bad(400, "请求体必须是 JSON"),
    };
    let path = body.get("path").and_then(|v| v.as_str()).unwrap_or(FILE_NAME);
    let content = body.get("content").and_then(|v| v.as_str()).unwrap_or("").to_string();
    if content.is_empty() {
        return bad(422, "content 不能为空");
    }
    let Some(full) = safe_path(ctx, path) else {
        return bad(422, "非法文件路径");
    };
    if !text_extension(path) {
        return bad(422, "当前只能写入文本 / 代码文件");
    }
    if !can_edit(a, path) {
        return bad(403, "这个文件属于其他部门，当前岗位只能查看 / 审批，不能修改");
    }
    let mut st = load(ctx);
    let old = fs::read_to_string(&full).unwrap_or_default();
    let mut backup: Option<String> = None;
    if !old.trim().is_empty() && old != content {
        let stem = PathBuf::from(path).file_stem().and_then(|s| s.to_str()).unwrap_or("file").to_string();
        let name = format!("{stem}-v{}.backup", st.version);
        let backup_path = ide_dir(ctx).join("backups").join(&name);
        if let Some(parent) = backup_path.parent() { let _ = fs::create_dir_all(parent); }
        if fs::write(&backup_path, old.as_bytes()).is_ok() {
            st.backups.push(name.clone());
            backup = Some(name);
        }
    }
    let draft_path = ide_dir(ctx).join("drafts").join(Path::new(path).file_name().unwrap_or_default());
    if let Some(parent) = draft_path.parent() { let _ = fs::create_dir_all(parent); }
    if let Err(e) = fs::write(&draft_path, content.as_bytes()) {
        return bad(500, format!("写入草稿失败：{e}"));
    }
    st.version += 1;
    st.saved = content.clone();
    st.draft = Some(content);
    st.draft_path = Some(path.to_string());
    st.last_saved = now_secs();
    // 只保留最近 10 个备份，避免工作区无限膨胀。
    while st.backups.len() > 10 { st.backups.remove(0); }
    if let Err(e) = persist(ctx, &st) {
        return bad(500, format!("保存状态失败：{e}"));
    }
    Response::json(200, &json!({
        "ok":true,"path":path,"version":st.version,"backup":backup,
        "approval":st.approval,"saved_by":a.name,"draft":true
    }))
}

fn approval_body(req: &Request, ctx: &Ctx, a: &Actor) -> Response {
    let body = match req.json() {
        Some(v) => v,
        None => return bad(400, "请求体必须是 JSON"),
    };
    let action = body.get("action").and_then(|v| v.as_str()).unwrap_or("");
    let path = body.get("path").and_then(|v| v.as_str()).unwrap_or(FILE_NAME).to_string();
    if safe_path(ctx, &path).is_none() {
        return bad(422, "非法文件路径");
    }
    let mut st = load(ctx);
    let now = now_secs();
    match action {
        "submit" => {
            if !can_edit(a, &path) {
                return bad(403, "这个文件属于其他部门，当前岗位只能查看 / 审批，不能提交");
            }
            let Some(draft) = st.draft.clone() else {
                return bad(422, "没有待提交的草稿，请先保存");
            };
            if let Some(r) = st.reviews.iter_mut().find(|r| r.file == path && r.status == "审查中") {
                r.submitted_at = now;
                r.author = a.name.clone();
                r.author_id = a.staff_id.clone();
                r.dept = a.dept.clone();
                r.version = st.version;
            } else {
                st.reviews.insert(0, Review {
                    id: format!("RV-{now}-{}", st.reviews.len() + 1),
                    file: path.clone(), author: a.name.clone(), author_id: a.staff_id.clone(),
                    dept: a.dept.clone(), status: "审查中".into(), submitted_at: now,
                    reviewer: String::new(), reviewer_id: String::new(), decided_at: None,
                    note: body.get("note").and_then(|v| v.as_str()).unwrap_or("提交部门审批").to_string(),
                    version: st.version, add: draft.lines().count() as u32, del: 0,
                    backup: st.backups.last().cloned(),
                });
            }
            st.approval = "待部长审批".into();
            st.last_saved = now;
            if let Err(e) = persist(ctx, &st) { return bad(500, format!("保存审批失败：{e}")); }
            Response::json(200, &json!({"ok":true,"status":"pending","approval":st.approval,"reviews":st.reviews.iter().map(review_value).collect::<Vec<_>>()}))
        }
        "approve" | "reject" => {
            if !can_review(a) {
                return bad(403, "当前岗位只能提交和修改，审批需要部门主管 / 经理 / 管理员");
            }
            let Some(idx) = st.reviews.iter().position(|r| r.file == path && r.status == "审查中") else {
                return bad(409, "没有待审批的提交，不能直接通过或退回");
            };
            if !can_review_submission(a, &st.reviews[idx]) {
                if st.reviews[idx].author_id == a.staff_id && a.grade != "owner" {
                    return bad(403, "不能审批自己提交的文件");
                }
                return bad(403, "只能审批本部门提交的文件");
            }
            let Some(draft) = st.draft.clone() else {
                return bad(422, "待审批草稿不存在，请让提交人重新保存");
            };
            if action == "approve" {
                let full = safe_path(ctx, &path).unwrap();
                let old = fs::read_to_string(&full).unwrap_or_default();
                let mut backup = None;
                if !old.trim().is_empty() && old != draft {
                    let stem = PathBuf::from(&path).file_stem().and_then(|s| s.to_str()).unwrap_or("file").to_string();
                    let name = format!("{stem}-approved-v{}.backup", st.version);
                    let bp = ide_dir(ctx).join("backups").join(&name);
                    if let Some(parent) = bp.parent() { let _ = fs::create_dir_all(parent); }
                    if fs::write(&bp, old.as_bytes()).is_ok() {
                        st.backups.push(name.clone());
                        backup = Some(name);
                    }
                }
                if let Some(parent) = full.parent() { let _ = fs::create_dir_all(parent); }
                if let Err(e) = fs::write(&full, draft.as_bytes()) {
                    return bad(500, format!("同步项目文件失败：{e}"));
                }
                st.saved = draft;
                st.draft = None;
                st.draft_path = None;
                st.approval = "已通过 · 已同步到项目文件".into();
                st.reviews[idx].status = "已通过".into();
                st.reviews[idx].reviewer = a.name.clone();
                st.reviews[idx].reviewer_id = a.staff_id.clone();
                st.reviews[idx].decided_at = Some(now);
                st.reviews[idx].backup = backup;
            } else {
                st.approval = "已退回 · 文件保持不变".into();
                st.reviews[idx].status = "已退回".into();
                st.reviews[idx].reviewer = a.name.clone();
                st.reviews[idx].reviewer_id = a.staff_id.clone();
                st.reviews[idx].decided_at = Some(now);
                if let Some(note) = body.get("note").and_then(|v| v.as_str()) {
                    if !note.trim().is_empty() { st.reviews[idx].note = note.to_string(); }
                }
            }
            st.last_saved = now;
            if let Err(e) = persist(ctx, &st) { return bad(500, format!("保存审批失败：{e}")); }
            Response::json(200, &json!({
                "ok":true,"status":st.reviews[idx].status,"approval":st.approval,
                "version":st.version,"reviewer":a.name,
                "reviews":st.reviews.iter().map(review_value).collect::<Vec<_>>()
            }))
        }
        _ => bad(422, "action 必须是 submit / approve / reject"),
    }
}

fn todo_body(req: &Request, ctx: &Ctx) -> Response {
    let body = match req.json() {
        Some(v) => v,
        None => return bad(400, "请求体必须是 JSON"),
    };
    let mut st = load(ctx);
    if let (Some(index), Some(done)) = (
        body.get("index").and_then(|v| v.as_u64()),
        body.get("done").and_then(|v| v.as_bool()),
    ) {
        if let Some(todo) = st.todos.get_mut(index as usize) {
            todo.done = done;
            if let Err(e) = persist(ctx, &st) {
                return bad(500, format!("保存 Todo 失败：{e}"));
            }
            return Response::json(200, &json!({"ok":true,"todos":st.todos}));
        }
        return bad(422, "Todo 不存在");
    }
    let text = body.get("text").and_then(|v| v.as_str()).unwrap_or("").trim().to_string();
    if text.is_empty() {
        return bad(422, "text 不能为空");
    }
    st.todos.push(Todo { text, done: false });
    if let Err(e) = persist(ctx, &st) {
        return bad(500, format!("保存 Todo 失败：{e}"));
    }
    Response::json(200, &json!({"ok":true,"todos":st.todos}))
}

fn sql_allowed(a: &Actor, key: &str) -> bool {
    match key {
        // 账号与聊天索引属于敏感数据，只给管理员。
        "accounts" | "chats" => a.grade == "owner",
        // 订单库是流程数据：非管理员只能读取当前部门阶段的订单。
        "orders" => a.grade == "owner" || !a.dept_id.is_empty(),
        _ => true,
    }
}

fn sql_db(ctx: &Ctx, key: &str) -> Option<PathBuf> {
    let id = match key {
        "orders" => "sp_uisv9h5c",
        "parts" => "sp_fp180ic5",
        "faults" => "sp_zy45ttgh",
        "chats" => "sp_p3njgfw1",
        "accounts" => "sp_n53jry14",
        _ => return None,
    };
    let p = ctx.var_dir.join("sql").join(format!("{id}.db"));
    p.is_file().then_some(p)
}

fn sql_conn(ctx: &Ctx, key: &str) -> Result<Connection, Response> {
    let path = sql_db(ctx, key).ok_or_else(|| bad(404, "没有这个 SQL 数据源"))?;
    Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY).map_err(|e| bad(500, format!("打开 SQL 失败：{e}")))
}

fn sql_conn_scoped(ctx: &Ctx, key: &str, a: &Actor) -> Result<Connection, Response> {
    if a.grade == "owner" || key != "orders" {
        return sql_conn(ctx, key);
    }
    let path = sql_db(ctx, key).ok_or_else(|| bad(404, "没有这个 SQL 数据源"))?;
    let stage_names: Vec<String> = {
        let store = ctx.store.lock().unwrap_or_else(|e| e.into_inner());
        store.state().flow.iter()
            .filter(|s| s.owner == a.dept_id)
            .map(|s| s.name.clone())
            .collect()
    };
    if stage_names.is_empty() {
        return Err(bad(403, "当前部门还没有进入订单流程"));
    }
    let stage_list = stage_names.iter()
        .map(|n| format!("'{}'", n.replace('\'', "''")))
        .collect::<Vec<_>>().join(",");
    let dst = Connection::open_in_memory().map_err(|e| bad(500, format!("创建部门视图失败：{e}")))?;
    dst.execute("ATTACH DATABASE ?1 AS src", rusqlite::params![path.to_string_lossy()]).map_err(|e| bad(500, format!("挂载 SQL 失败：{e}")))?;
    let names: Vec<String> = {
        let mut stmt = dst.prepare("SELECT name FROM src.sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").map_err(|e| bad(500, format!("读取表失败：{e}")))?;
        let rows = stmt.query_map([], |r| r.get::<_, String>(0)).map_err(|e| bad(500, format!("读取表失败：{e}")))?;
        let names: Vec<String> = rows.filter_map(Result::ok).collect();
        names
    };
    for name in names {
        if name == "bill" {
            let sql = format!("CREATE TABLE \"bill\" AS SELECT * FROM src.\"bill\" WHERE stage IN ({stage_list})");
            dst.execute(&sql, []).map_err(|e| bad(500, format!("建立部门账单视图失败：{e}")))?;
        } else if name == "Work_Order" {
            let sql = "CREATE TABLE \"Work_Order\" AS SELECT * FROM src.\"Work_Order\" WHERE bill_id IN (SELECT bill_id FROM bill)";
            dst.execute(sql, []).map_err(|e| bad(500, format!("建立部门工单视图失败：{e}")))?;
        } else if name == "sql_audit" {
            continue;
        } else {
            let sql = format!("CREATE TABLE \"{}\" AS SELECT * FROM src.\"{}\"", name.replace('"', "\"\""), name.replace('"', "\"\""));
            dst.execute(&sql, []).map_err(|e| bad(500, format!("复制表 {name} 失败：{e}")))?;
        }
    }
    let _ = dst.execute("DETACH DATABASE src", []);
    Ok(dst)
}

fn sql_value(v: ValueRef<'_>) -> Value {
    match v {
        ValueRef::Null => Value::Null,
        ValueRef::Integer(n) => json!(n),
        ValueRef::Real(n) => json!(n),
        ValueRef::Text(t) => json!(String::from_utf8_lossy(t)),
        ValueRef::Blob(b) => json!(format!("<{} bytes>", b.len())),
    }
}

fn sql_schema(req: &Request, ctx: &Ctx, a: &Actor) -> Response {
    let key = req.query_param("db").unwrap_or_else(|| "orders".into());
    let conn = match sql_conn_scoped(ctx, &key, a) { Ok(c) => c, Err(r) => return r };
    let mut tables = Vec::new();
    let mut stmt = match conn.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name") {
        Ok(s) => s, Err(e) => return bad(500, format!("读取表失败：{e}"))
    };
    let names = match stmt.query_map([], |r| r.get::<_, String>(0)) {
        Ok(rows) => rows.filter_map(Result::ok).collect::<Vec<_>>(),
        Err(e) => return bad(500, format!("读取表失败：{e}")),
    };
    for name in names {
        let cols = conn.prepare(&format!("PRAGMA table_info(\"{}\")", name.replace('"', "\""))).ok()
            .and_then(|mut st| st.query_map([], |r| Ok((r.get::<_, String>(1)?, r.get::<_, String>(2)?))).ok()
                .map(|rows| rows.filter_map(Result::ok).map(|(n, t)| json!({"name":n,"type":t})).collect::<Vec<_>>()));
        let count: i64 = conn.query_row(&format!("SELECT COUNT(*) FROM \"{}\"", name.replace('"', "\"")), [], |r| r.get(0)).unwrap_or(0);
        tables.push(json!({"name":name,"columns":cols.unwrap_or_default(),"rows":count}));
    }
    Response::json(200, &json!({"ok":true,"db":key,"tables":tables}))
}

fn sql_query(req: &Request, ctx: &Ctx, a: &Actor) -> Response {
    let body = match req.json() { Some(v) => v, None => return bad(400, "请求体必须是 JSON") };
    let key = body.get("db").and_then(|v| v.as_str()).unwrap_or("orders");
    let sql = body.get("sql").and_then(|v| v.as_str()).unwrap_or("").trim().trim_end_matches(';').trim().to_string();
    let lower = sql.to_ascii_lowercase();
    if !(lower.starts_with("select") || lower.starts_with("with")) || sql.contains(';') {
        return bad(422, "只允许执行单条 SELECT / WITH 只读查询");
    }
    let conn = match sql_conn_scoped(ctx, key, a) { Ok(c) => c, Err(r) => return r };
    let mut stmt = match conn.prepare(&sql) { Ok(s) => s, Err(e) => return bad(422, format!("SQL 解析失败：{e}")) };
    let columns: Vec<String> = stmt.column_names().map(|s| s.to_string()).collect();
    let mut rows = Vec::new();
    match stmt.query([]) {
        Ok(mut q) => {
            while let Ok(Some(row)) = q.next() {
                let mut obj = serde_json::Map::new();
                for (i, col) in columns.iter().enumerate() {
                    obj.insert(col.clone(), sql_value(row.get_ref(i).unwrap_or(ValueRef::Null)));
                }
                rows.push(Value::Object(obj));
                if rows.len() >= 200 { break; }
            }
        }
        Err(e) => return bad(422, format!("查询失败：{e}")),
    }
    Response::json(200, &json!({"ok":true,"db":key,"columns":columns,"rows":rows,"truncated":rows.len()>=200}))
}

pub fn handle(req: &Request, ctx: &Ctx, seg: &[&str]) -> Response {
    let action = seg.get(1).copied().unwrap_or("");
    if action == "health" && req.method == "GET" {
        return Response::json(200, &json!({"ok":true,"service":"ide","version":2}));
    }
    let Some(a) = actor(req, ctx) else {
        return Response::json(401, &json!({"ok":false,"error":"请先登录员工账号"}) );
    };
    match (req.method.as_str(), action) {
        ("GET", "bootstrap") => Response::json(200, &envelope(ctx, &load(ctx), &a)),
        ("GET", "file") => {
            let path = req.query_param("path").unwrap_or_else(|| FILE_NAME.into());
            let st = load(ctx);
            let content = current_content(ctx, &st, &path);
            let kind = path.rsplit('.').next().unwrap_or("bin").to_ascii_lowercase();
            Response::json(200, &json!({
                "ok":true,
                "name": path.rsplit('/').next().unwrap_or(&path),
                "path": path,
                "kind": kind,
                "content": content,
                "version": st.version,
                "draft": st.draft_path.as_deref() == Some(path.as_str())
            }))
        }
        ("POST", "save") => save_body(req, ctx, &a),
        ("POST", "approval") => approval_body(req, ctx, &a),
        ("POST", "todo") => todo_body(req, ctx),
        ("GET", "welcome") => welcome_body(req, ctx),
        ("POST", "welcome-done") => welcome_done_body(req, ctx),
        ("GET", "pdfinfo") => pdf_info_body(req, ctx),
        ("GET", "pdfrender") => pdf_render_body(req, ctx),
        ("GET", "pdftext") => pdf_text_body(req, ctx),
        ("GET", "document") => document_body(req, ctx),
        ("POST", "document") => office_write_body(req, ctx),
        ("GET", "raw") => raw_file(req, ctx),
        ("POST", "convert") => convert_body(req, ctx),
        ("POST", "ocr") => ocr_body(req, ctx),
        ("POST", "external") => open_external_body(req, ctx),
        ("POST", "letos") => {
            let key = req.json().and_then(|v| v.get("db").and_then(|d| d.as_str()).map(str::to_string)).unwrap_or_else(|| "orders".into());
            if !sql_allowed(&a, &key) { return bad(403, "当前岗位无权访问这个 SQL 数据源"); }
            letos_body(req, ctx)
        }
        ("GET", "sql") => {
            let key = req.query_param("db").unwrap_or_else(|| "orders".into());
            if !sql_allowed(&a, &key) { return bad(403, "当前岗位无权访问这个 SQL 数据源"); }
            sql_schema(req, ctx, &a)
        }
        ("POST", "sql") => {
            let key = req.json().and_then(|v| v.get("db").and_then(|d| d.as_str()).map(str::to_string)).unwrap_or_else(|| "orders".into());
            if !sql_allowed(&a, &key) { return bad(403, "当前岗位无权访问这个 SQL 数据源"); }
            sql_query(req, ctx, &a)
        }
        ("GET", "icons") => Response::json(200, &json!({"ok":true,"icons":crate::viewer::catalog()})),
        ("GET", "viewer") => {
            let path = req.query_param("path").unwrap_or_else(|| FILE_NAME.into());
            Response::json(200, &crate::viewer::meta_for(&path))
        }
        ("GET", "health") => Response::json(200, &json!({"ok":true,"service":"ide","version":2})),
        _ => Response::json(404, &json!({"ok":false,"error":"ide route not found"})),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn actor(grade: &str, dept: &str) -> Actor {
        Actor {
            name: "测试用户".into(),
            staff_id: "staff_test".into(),
            dept: dept.into(),
            dept_id: dept.into(),
            title: String::new(),
            grade: grade.into(),
        }
    }

    #[test]
    fn default_has_three_todos_and_four_backups() {
        let st = IdeState::default();
        assert_eq!(st.todos.len(), 3);
        assert_eq!(st.backups.len(), 4);
        assert_eq!(st.version, 3);
    }

    #[test]
    fn only_same_department_manager_or_owner_can_review() {
        let review = Review {
            id: "review-1".into(),
            file: "file.md".into(),
            author: "提交人".into(),
            author_id: "staff_author".into(),
            dept: "财务".into(),
            status: "审查中".into(),
            submitted_at: 0,
            reviewer: String::new(),
            reviewer_id: String::new(),
            decided_at: None,
            note: String::new(),
            version: 1,
            add: 1,
            del: 0,
            backup: None,
        };
        let mut manager = actor("manager", "财务");
        manager.staff_id = "staff_reviewer".into();
        let mut other_manager = actor("manager", "采购");
        other_manager.staff_id = "staff_reviewer".into();
        let mut author = actor("manager", "财务");
        author.staff_id = review.author_id.clone();
        let owner = actor("owner", "");
        assert!(can_review_submission(&manager, &review));
        assert!(!can_review_submission(&other_manager, &review));
        assert!(!can_review_submission(&author, &review));
        assert!(can_review_submission(&owner, &review));
    }

    #[test]
    fn customer_session_cannot_open_internal_ide() {
        let root = std::env::temp_dir().join(format!("ma-ide-customer-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        let ctx = Ctx::new(
            ma_state::Store::seeded(),
            root.join("web"),
            &root.join("var"),
        );
        ctx.sessions.lock().unwrap().insert("customer-session".into(), ma_studio::LoginInfo {
            role: ma_studio::LoginRole::Customer,
            name: "演示客户".into(),
            staff_id: String::new(),
            dept_id: String::new(),
            dept_name: String::new(),
            customer_id: "cust01".into(),
            customer_name: "演示客户公司".into(),
            must_change_password: false,
            wizard_done: true,
        });
        let req = Request {
            method: "GET".into(),
            path: "/api/v1/ide/bootstrap".into(),
            query: String::new(),
            headers: [("cookie".into(), "ma_sid=customer-session".into())].into(),
            body: Vec::new(),
        };
        assert_eq!(handle(&req, &ctx, &["ide", "bootstrap"]).status, 401);
        let _ = fs::remove_dir_all(root);
    }
}

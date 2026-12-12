//! 纯 Rust 文档预览：docx / xlsx / pptx。
//!
//! 不启动 LibreOffice，也不调用外部可执行文件。读取 OOXML 的 zip 包，
//! 用 roxmltree 取段落、表格和幻灯片文本；Excel 用 calamine。

use calamine::{open_workbook, Reader, Xlsx};
use roxmltree::{Document, Node};
use std::fs::File;
use std::io::Read;
use std::path::Path;
use zip::ZipArchive;

pub fn html_escape(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

fn read_entry(path: &Path, name: &str) -> Result<Option<String>, String> {
    if std::fs::metadata(path).map(|m| m.len()).unwrap_or(0) > 80 * 1024 * 1024 {
        return Err("Office 文件超过 80 MB，拒绝在预览器中展开".into());
    }
    let file = File::open(path).map_err(|e| format!("打开文件失败：{e}"))?;
    let mut zip = ZipArchive::new(file).map_err(|e| format!("不是有效的 Office 文件：{e}"))?;
    let result = match zip.by_name(name) {
        Ok(mut entry) => {
            if entry.size() > 20 * 1024 * 1024 {
                return Err("Office 内部条目过大，拒绝展开".into());
            }
            let mut text = String::new();
            entry.read_to_string(&mut text).map_err(|e| format!("读取 {name} 失败：{e}"))?;
            Ok(Some(text))
        }
        Err(_) => Ok(None),
    };
    result
}

fn entry_names(path: &Path, prefix: &str) -> Result<Vec<String>, String> {
    let file = File::open(path).map_err(|e| format!("打开文件失败：{e}"))?;
    let mut zip = ZipArchive::new(file).map_err(|e| format!("不是有效的 Office 文件：{e}"))?;
    let mut names = Vec::new();
    for i in 0..zip.len() {
        if let Ok(entry) = zip.by_index(i) {
            let n = entry.name().replace('\\', "/");
            if n.starts_with(prefix) {
                names.push(n);
            }
        }
    }
    names.sort_by(|a, b| natural_cmp(a, b));
    Ok(names)
}

fn natural_cmp(a: &str, b: &str) -> std::cmp::Ordering {
    fn key(s: &str) -> Vec<(u32, String)> {
        let mut out = Vec::new();
        let mut current = String::new();
        for ch in s.chars() {
            if ch.is_ascii_digit() {
                current.push(ch);
            } else {
                if !current.is_empty() {
                    out.push((current.parse().unwrap_or(0), String::new()));
                    current.clear();
                }
                out.push((0, ch.to_string()));
            }
        }
        if !current.is_empty() { out.push((current.parse().unwrap_or(0), String::new())); }
        out
    }
    key(a).cmp(&key(b))
}

fn tag<'a, 'input>(node: Node<'a, 'input>) -> &'a str {
    node.tag_name().name()
}

fn attr(node: Node<'_, '_>, name: &str) -> String {
    node.attributes()
        .find(|a| a.name() == name || a.name().ends_with(&format!(":{name}")))
        .map(|a| a.value().to_string())
        .unwrap_or_default()
}

fn paragraph_text(node: Node<'_, '_>) -> String {
    let mut out = String::new();
    for n in node.descendants() {
        match tag(n) {
            "t" => out.push_str(n.text().unwrap_or("")),
            "tab" => out.push('\t'),
            "br" | "cr" => out.push('\n'),
            _ => {}
        }
    }
    out
}

fn paragraph_html(node: Node<'_, '_>) -> String {
    let style = node
        .descendants()
        .find(|n| tag(*n) == "pStyle")
        .map(|n| attr(n, "val").to_ascii_lowercase())
        .unwrap_or_default();
    let text = paragraph_text(node);
    let has_formula = node.descendants().any(|n| tag(n) == "oMath" || tag(n) == "oMathPara");
    let has_drawing = node.descendants().any(|n| tag(n) == "drawing" || tag(n) == "pict");
    if text.trim().is_empty() {
        if has_formula { return "<p class=\"doc-formula\">[公式]</p>".into(); }
        if has_drawing { return "<div class=\"doc-image\">[图片]</div>".into(); }
        return String::new();
    }
    let safe = html_escape(&text).replace('\n', "<br>");
    if style.starts_with("heading") || style.starts_with("标题") {
        let level = style.chars().filter(|c| c.is_ascii_digit()).collect::<String>();
        let level = level.parse::<u8>().unwrap_or(2).clamp(1, 6);
        format!("<h{level}>{safe}</h{level}>")
    } else if style.contains("title") {
        format!("<h1>{safe}</h1>")
    } else if text.trim_start().starts_with('•') || text.trim_start().starts_with('-') {
        format!("<p class=\"doc-list\">{safe}</p>")
    } else {
        format!("<p>{safe}</p>")
    }
}

fn table_html(node: Node<'_, '_>) -> String {
    let mut out = String::from("<table class=\"doc-table\"><tbody>");
    for row in node.descendants().filter(|n| tag(*n) == "tr") {
        out.push_str("<tr>");
        for cell in row.children().filter(|n| tag(*n) == "tc") {
            let text = cell
                .descendants()
                .filter(|n| tag(*n) == "t")
                .map(|n| n.text().unwrap_or(""))
                .collect::<Vec<_>>()
                .join("");
            let width = cell
                .descendants()
                .find(|n| tag(*n) == "gridSpan")
                .map(|n| attr(n, "val"))
                .unwrap_or_default();
            let span = width.parse::<u32>().ok().filter(|n| *n > 1)
                .map(|n| format!(" colspan=\"{n}\""))
                .unwrap_or_default();
            out.push_str(&format!("<td{span}>{}</td>", html_escape(&text)));
        }
        out.push_str("</tr>");
    }
    out.push_str("</tbody></table>");
    out
}

fn docx_html(path: &Path) -> Result<String, String> {
    let xml = read_entry(path, "word/document.xml")?
        .ok_or_else(|| "docx 缺少 word/document.xml".to_string())?;
    let doc = Document::parse(&xml).map_err(|e| format!("解析 docx 失败：{e}"))?;
    let mut body = String::new();
    // 只取 document/body 的直接内容，避免把属性节点也拼进来。
    let root = doc.root_element();
    let body_node = root.descendants().find(|n| tag(*n) == "body").unwrap_or(root);
    for child in body_node.children().filter(|n| n.is_element()) {
        match tag(child) {
            "p" => body.push_str(&paragraph_html(child)),
            "tbl" => body.push_str(&table_html(child)),
            "sectPr" => {}
            _ => {}
        }
    }
    if body.trim().is_empty() {
        body.push_str("<p class=\"doc-empty\">文档没有可读取的段落。</p>");
    }
    Ok(wrap_doc("Word 文档", &body))
}

fn pptx_html(path: &Path) -> Result<String, String> {
    let names = entry_names(path, "ppt/slides/slide")?;
    if names.is_empty() { return Err("pptx 没有找到幻灯片".into()); }
    let mut body = String::new();
    for (idx, name) in names.iter().enumerate() {
        let xml = read_entry(path, name)?
            .ok_or_else(|| format!("读取幻灯片失败：{name}"))?;
        let doc = Document::parse(&xml).map_err(|e| format!("解析幻灯片失败：{e}"))?;
        let mut paragraphs: Vec<String> = doc
            .descendants()
            .filter(|n| tag(*n) == "p")
            .map(|n| {
                n.descendants()
                    .filter(|x| tag(*x) == "t")
                    .map(|x| x.text().unwrap_or(""))
                    .collect::<String>()
            })
            .filter(|s| !s.trim().is_empty())
            .collect();
        let title = if paragraphs.is_empty() { format!("第 {} 页", idx + 1) } else { paragraphs.remove(0) };
        let rest = paragraphs
            .iter()
            .map(|p| format!("<p>{}</p>", html_escape(p)))
            .collect::<String>();
        body.push_str(&format!(
            "<section class=\"slide\"><div class=\"slide-no\">SLIDE {:02}</div><h2>{}</h2>{}</section>",
            idx + 1,
            html_escape(&title),
            rest
        ));
    }
    Ok(wrap_doc("PowerPoint 演示", &body))
}

fn xlsx_html(path: &Path) -> Result<String, String> {
    let mut workbook: Xlsx<_> = open_workbook(path).map_err(|e| format!("打开 xlsx 失败：{e}"))?;
    let sheets = workbook.sheet_names().to_owned();
    if sheets.is_empty() { return Err("xlsx 没有工作表".into()); }
    let mut body = String::new();
    for sheet in sheets {
        let range = match workbook.worksheet_range(&sheet) {
            Ok(r) => r,
            Err(e) => return Err(format!("读取工作表「{sheet}」失败：{e}")),
        };
        let max_rows = range.height().min(200);
        let max_cols = range.width().min(40);
        body.push_str(&format!("<h2 class=\"sheet-title\">{}</h2><div class=\"sheet-wrap\"><table class=\"doc-table sheet\"><tbody>", html_escape(&sheet)));
        for row in 0..max_rows {
            body.push_str("<tr>");
            for col in 0..max_cols {
                let text = range.get((row, col)).map(|v| v.to_string()).unwrap_or_default();
                if row == 0 {
                    body.push_str(&format!("<th>{}</th>", html_escape(&text)));
                } else {
                    body.push_str(&format!("<td>{}</td>", html_escape(&text)));
                }
            }
            body.push_str("</tr>");
        }
        body.push_str("</tbody></table>");
        if range.height() > max_rows || range.width() > max_cols {
            body.push_str(&format!("<p class=\"doc-note\">仅显示前 {max_rows} 行 × {max_cols} 列。</p>"));
        }
        body.push_str("</div>");
    }
    Ok(wrap_doc("Excel 工作表", &body))
}

fn wrap_doc(kind: &str, body: &str) -> String {
    format!(
        r#"<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
*{{box-sizing:border-box}}body{{margin:0;background:#e9ece8;color:#17211b;font-family:"Microsoft YaHei","Segoe UI",system-ui,sans-serif;font-size:14px;line-height:1.75}}
.paper{{max-width:880px;margin:20px auto;background:#fff;padding:42px 52px;box-shadow:0 8px 28px rgba(20,40,30,.10);border:1px solid #dfe5df;border-radius:4px}}
.doc-kind{{font:600 10px/1.2 ui-monospace,monospace;letter-spacing:.12em;color:#6b7c70;text-transform:uppercase;border-bottom:1px solid #e5eae5;padding-bottom:12px;margin-bottom:24px}}
h1{{font-size:28px;line-height:1.3;color:#173b2a;margin:10px 0 18px}}h2{{font-size:19px;line-height:1.4;color:#1f5d45;margin:24px 0 10px;border-bottom:1px solid #edf0ed;padding-bottom:6px}}h3{{font-size:16px;color:#284b3b}}
p{{margin:8px 0;white-space:pre-wrap}}.doc-list{{padding-left:18px}}.doc-formula{{font:italic 16px/1.8 "Cambria Math",serif;color:#1d4e3c;background:#f5f8f5;padding:12px 16px;border-left:3px solid #5b8f74}}
.doc-image{{color:#788a7e;background:#f6f8f6;border:1px dashed #cbd6ce;padding:14px;text-align:center;margin:10px 0}}
.doc-table{{border-collapse:collapse;width:100%;margin:14px 0;font-size:13px}}.doc-table td,.doc-table th{{border:1px solid #d8e2da;padding:7px 10px;text-align:left;vertical-align:top}}.doc-table th{{background:#f1f5f1;color:#1e4b37;font-weight:600}}
.sheet-wrap{{overflow:auto;border:1px solid #e0e7e1;margin:10px 0 22px}}.doc-table.sheet{{margin:0;min-width:640px}}.doc-table.sheet td{{white-space:nowrap}}
.sheet-title{{margin-top:26px}}.slide{{border:1px solid #dfe8e1;border-radius:8px;padding:24px 28px;margin:16px 0;background:#fbfdfb}}.slide-no{{font:600 9px ui-monospace,monospace;letter-spacing:.12em;color:#7a8d80;margin-bottom:8px}}.slide h2{{margin:0 0 12px;border:0;padding:0;font-size:22px}}.doc-note{{font-size:12px;color:#78897d}}.doc-empty{{color:#78897d;text-align:center;padding:40px}}
</style></head><body><article class="paper"><div class="doc-kind">{} · Rust 内置预览</div>{}</article></body></html>"#,
        html_escape(kind),
        body
    )
}

pub fn render_document(path: &Path) -> Result<(String, String), String> {
    let ext = path.extension().and_then(|e| e.to_str()).unwrap_or("").to_ascii_lowercase();
    match ext.as_str() {
        "docx" => Ok(("docx".into(), docx_html(path)?)),
        "pptx" => Ok(("pptx".into(), pptx_html(path)?)),
        "xlsx" => Ok(("xlsx".into(), xlsx_html(path)?)),
        _ => Err("纯 Rust 文档预览只支持 docx / xlsx / pptx".into()),
    }
}

pub fn write_document(ext: &str, text: &str) -> Result<Vec<u8>, String> {
    match ext {
        "docx" => pack_docx(text),
        "xlsx" => pack_xlsx(text),
        "pptx" => pack_pptx(text),
        "pdf" => Err("PDF 只提供阅读和复制".into()),
        _ => Err("只写 docx、xlsx、pptx".into()),
    }
}

fn pack(files: &[(&str, String)]) -> Result<Vec<u8>, String> {
    use std::io::{Cursor, Write};
    use zip::write::SimpleFileOptions;
    use zip::{CompressionMethod, ZipWriter};
    let mut cursor = Cursor::new(Vec::new());
    {
        let mut zip = ZipWriter::new(&mut cursor);
        let opts = SimpleFileOptions::default().compression_method(CompressionMethod::Stored);
        for (name, data) in files {
            zip.start_file(*name, opts).map_err(|e| format!("写入 {name} 失败：{e}"))?;
            zip.write_all(data.as_bytes()).map_err(|e| format!("写入 {name} 失败：{e}"))?;
        }
        zip.finish().map_err(|e| format!("封装 Office 文件失败：{e}"))?;
    }
    Ok(cursor.into_inner())
}

fn xml_text(value: &str) -> String {
    html_escape(value)
}

fn pack_docx(text: &str) -> Result<Vec<u8>, String> {
    let body = text.replace("\r\n", "\n").split('\n').map(|line| {
        format!("<w:p><w:r><w:t xml:space=\"preserve\">{}</w:t></w:r></w:p>", xml_text(line))
    }).collect::<String>();
    pack(&[
        ("[Content_Types].xml", content_types(
            r#"<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>"#,
        )),
        ("_rels/.rels", rels(&[("rId1", "http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument", "word/document.xml")])),
        ("word/document.xml", format!(r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>{body}<w:sectPr/></w:body></w:document>"#)),
        ("word/_rels/document.xml.rels", rels(&[])),
    ])
}

fn pack_xlsx(text: &str) -> Result<Vec<u8>, String> {
    let rows = text.replace("\r\n", "\n").split('\n').enumerate().map(|(r, line)| {
        let cells = line.split('\t').enumerate().map(|(c, cell)| {
            format!(r#"<c r="{}{}" t="inlineStr"><is><t xml:space="preserve">{}</t></is></c>"#, column_name(c), r + 1, xml_text(cell))
        }).collect::<String>();
        format!(r#"<row r="{}">{cells}</row>"#, r + 1)
    }).collect::<String>();
    pack(&[
        ("[Content_Types].xml", content_types(
            r#"<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>"#,
        )),
        ("_rels/.rels", rels(&[("rId1", "http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument", "xl/workbook.xml")])),
        ("xl/workbook.xml", r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>"#.into()),
        ("xl/_rels/workbook.xml.rels", rels(&[("rId1", "http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet", "worksheets/sheet1.xml")])),
        ("xl/worksheets/sheet1.xml", format!(r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>{rows}</sheetData></worksheet>"#)),
    ])
}

fn pack_pptx(text: &str) -> Result<Vec<u8>, String> {
    let normalized = text.replace("\r\n", "\n");
    let mut blocks: Vec<Vec<String>> = normalized
        .split("\n\n")
        .map(|block| block.lines().filter(|line| !line.is_empty()).map(str::to_string).collect())
        .filter(|lines: &Vec<String>| !lines.is_empty())
        .collect();
    if blocks.is_empty() {
        blocks.push(vec![String::new()]);
    }
    let mut files: Vec<(&str, String)> = Vec::new();
    let mut owned: Vec<(String, String)> = Vec::new();
    let mut overrides = String::new();
    let mut slide_ids = String::new();
    let mut slide_rels = vec![("rIdMaster".to_string(), "http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster".to_string(), "slideMasters/slideMaster1.xml".to_string())];
    for (index, lines) in blocks.iter().enumerate() {
        let n = index + 1;
        overrides.push_str(&format!(r#"<Override PartName="/ppt/slides/slide{n}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>"#));
        slide_ids.push_str(&format!(r#"<p:sldId id="{}" r:id="rId{n}"/>"#, 255 + n));
        let title = xml_text(lines.first().map(String::as_str).unwrap_or(""));
        let body = lines.iter().skip(1).map(String::as_str).map(xml_text).collect::<Vec<_>>().join("&#10;");
        owned.push((format!("ppt/slides/slide{n}.xml"), format!(r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/><p:sp><p:nvSpPr><p:cNvPr id="2" name="标题"/><p:cNvSpPr/><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>{title}</a:t></a:r></a:p></p:txBody></p:sp><p:sp><p:nvSpPr><p:cNvPr id="3" name="内容"/><p:cNvSpPr/><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>{body}</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>"#)));
        owned.push((format!("ppt/slides/_rels/slide{n}.xml.rels"), rels(&[("rId1", "http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout", "../slideLayouts/slideLayout1.xml")])));
        slide_rels.push((format!("rId{n}"), "http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide".into(), format!("slides/slide{n}.xml")));
    }
    let rel_refs: Vec<(&str, &str, &str)> = slide_rels.iter().map(|(id, kind, target)| (id.as_str(), kind.as_str(), target.as_str())).collect();
    files.push(("[Content_Types].xml", content_types(&format!(r#"{overrides}<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>"#))));
    files.push(("_rels/.rels", rels(&[("rId1", "http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument", "ppt/presentation.xml")])));
    files.push(("ppt/presentation.xml", format!(r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rIdMaster"/></p:sldMasterIdLst><p:sldIdLst>{slide_ids}</p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>"#)));
    files.push(("ppt/_rels/presentation.xml.rels", rels(&rel_refs)));
    files.push(("ppt/slideMasters/slideMaster1.xml", r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>"#.into()));
    files.push(("ppt/slideMasters/_rels/slideMaster1.xml.rels", rels(&[("rId1", "http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout", "../slideLayouts/slideLayout1.xml")])));
    files.push(("ppt/slideLayouts/slideLayout1.xml", r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="obj"><p:cSld name="标题和内容"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>"#.into()));
    files.push(("ppt/slideLayouts/_rels/slideLayout1.xml.rels", rels(&[("rId1", "http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster", "../slideMasters/slideMaster1.xml")])));
    for (name, data) in &owned {
        files.push((name.as_str(), data.clone()));
    }
    pack(&files)
}

fn content_types(overrides: &str) -> String {
    format!(r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>{overrides}</Types>"#)
}

fn rels(items: &[(&str, &str, &str)]) -> String {
    let body = items.iter().map(|(id, kind, target)| format!(r#"<Relationship Id="{id}" Type="{kind}" Target="{target}"/>"#)).collect::<String>();
    format!(r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">{body}</Relationships>"#)
}

fn column_name(index: usize) -> String {
    let mut n = index + 1;
    let mut name = String::new();
    while n > 0 {
        let rem = (n - 1) % 26;
        name.insert(0, char::from(b'A' + rem as u8));
        n = (n - 1) / 26;
    }
    name
}

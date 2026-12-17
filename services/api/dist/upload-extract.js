import path from "node:path";
import { inflateRawSync, inflateSync } from "node:zlib";
import { AppError } from "./errors.js";
export const MAX_UPLOAD_BYTES = 1_000_000;
const MAX_UNZIP_BYTES = 8_000_000;
const TEXT_EXTS = new Set(["md", "txt", "json", "csv", "svg", "dxf", "step", "stp"]);
const OFFICE_EXTS = new Set(["docx", "xlsx", "pptx"]);
export function uploadExtOf(name) {
    return path.extname(name).slice(1).toLowerCase();
}
function requireUploadName(value) {
    const name = value.trim();
    const ext = uploadExtOf(name);
    if (!name ||
        name.length > 80 ||
        name !== path.basename(name) ||
        name.includes("..") ||
        /[\\/\u0000-\u001f]/.test(name) ||
        !(TEXT_EXTS.has(ext) || OFFICE_EXTS.has(ext) || ext === "pdf")) {
        throw new AppError(400, "upload_name", "只接受不带路径的 md、txt、json、csv、svg、dxf、step、docx、xlsx、pptx、pdf 文件名");
    }
    return name;
}
function decodeXml(value) {
    return value.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|amp|quot|apos);/gi, (whole, code) => {
        const lower = code.toLowerCase();
        if (lower === "lt")
            return "<";
        if (lower === "gt")
            return ">";
        if (lower === "amp")
            return "&";
        if (lower === "quot")
            return '"';
        if (lower === "apos")
            return "'";
        const point = lower.startsWith("#x") ? Number.parseInt(lower.slice(2), 16) : Number.parseInt(lower.slice(1), 10);
        if (!Number.isFinite(point) || point < 0 || point > 0x10ffff)
            return whole;
        try {
            return String.fromCodePoint(point);
        }
        catch {
            return whole;
        }
    });
}
function readZipEntries(bytes) {
    if (bytes.length < 22 || bytes.readUInt32LE(0) !== 0x04034b50) {
        throw new AppError(400, "upload_content", "文件内容不是有效的 Office（OOXML）文件");
    }
    let eocd = -1;
    const stop = Math.max(0, bytes.length - 22 - 65535);
    for (let i = bytes.length - 22; i >= stop; i -= 1) {
        if (bytes.readUInt32LE(i) === 0x06054b50) {
            eocd = i;
            break;
        }
    }
    if (eocd < 0)
        throw new AppError(400, "upload_content", "Office 文件目录损坏，读不出来");
    const total = bytes.readUInt16LE(eocd + 10);
    const directory = bytes.readUInt32LE(eocd + 16);
    if (total > 2000 || directory >= bytes.length)
        throw new AppError(400, "upload_content", "Office 文件条目过多或损坏");
    const entries = new Map();
    let cursor = directory;
    for (let index = 0; index < total; index += 1) {
        if (cursor + 46 > bytes.length || bytes.readUInt32LE(cursor) !== 0x02014b50) {
            throw new AppError(400, "upload_content", "Office 文件目录损坏，读不出来");
        }
        const method = bytes.readUInt16LE(cursor + 10);
        const compressedSize = bytes.readUInt32LE(cursor + 20);
        const nameLength = bytes.readUInt16LE(cursor + 28);
        const extraLength = bytes.readUInt16LE(cursor + 30);
        const commentLength = bytes.readUInt16LE(cursor + 32);
        const localOffset = bytes.readUInt32LE(cursor + 42);
        if (cursor + 46 + nameLength > bytes.length)
            throw new AppError(400, "upload_content", "Office 文件目录损坏，读不出来");
        const name = bytes.subarray(cursor + 46, cursor + 46 + nameLength).toString("utf8");
        cursor += 46 + nameLength + extraLength + commentLength;
        if (compressedSize > MAX_UNZIP_BYTES)
            throw new AppError(413, "upload_content", "Office 文件内部条目过大");
        if (localOffset + 30 > bytes.length || bytes.readUInt32LE(localOffset) !== 0x04034b50) {
            throw new AppError(400, "upload_content", "Office 文件目录损坏，读不出来");
        }
        const localNameLength = bytes.readUInt16LE(localOffset + 26);
        const localExtraLength = bytes.readUInt16LE(localOffset + 28);
        const start = localOffset + 30 + localNameLength + localExtraLength;
        const compressed = bytes.subarray(start, start + compressedSize);
        let data;
        if (method === 0)
            data = compressed;
        else if (method === 8) {
            try {
                data = inflateRawSync(compressed, { maxOutputLength: MAX_UNZIP_BYTES });
            }
            catch {
                throw new AppError(400, "upload_content", "Office 文件解压失败");
            }
        }
        else {
            continue;
        }
        entries.set(name.replace(/^\/+/, ""), data);
    }
    return entries;
}
function extractDocx(entries) {
    const document = entries.get("word/document.xml");
    if (!document)
        throw new AppError(400, "upload_content", "Word 文件里没有正文 word/document.xml");
    const xml = document.toString("utf8");
    const paragraphs = xml.split(/<\/w:p>/i);
    const lines = paragraphs.map((chunk) => {
        const token = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\s*\/>/gi;
        let text = "";
        let match;
        while ((match = token.exec(chunk))) {
            text += match[1] !== undefined ? decodeXml(match[1]) : "\t";
        }
        return text;
    });
    while (lines.length && lines.at(-1) === "")
        lines.pop();
    return lines.join("\n");
}
function extractXlsx(entries) {
    const shared = [];
    const sharedXml = entries.get("xl/sharedStrings.xml");
    if (sharedXml) {
        const raw = sharedXml.toString("utf8");
        const item = /<si\b[^>]*>([\s\S]*?)<\/si>/gi;
        let si;
        while ((si = item.exec(raw))) {
            const text = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/gi;
            let part = "";
            let t;
            while ((t = text.exec(si[1])))
                part += decodeXml(t[1]);
            shared.push(part);
        }
    }
    const sheets = [...entries.keys()]
        .filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(name))
        .sort((a, b) => Number(/(\d+)\.xml$/i.exec(a)?.[1] ?? 0) - Number(/(\d+)\.xml$/i.exec(b)?.[1] ?? 0));
    if (!sheets.length)
        throw new AppError(400, "upload_content", "Excel 文件里没有可读取的工作表");
    const output = [];
    for (const sheetName of sheets) {
        const xml = entries.get(sheetName).toString("utf8");
        const rows = [];
        const rowRe = /<row\b[^>]*>([\s\S]*?)<\/row>/gi;
        let row;
        while ((row = rowRe.exec(xml))) {
            const cells = [];
            const cellRe = /<c\b([^>]*)>([\s\S]*?)<\/c>/gi;
            let cell;
            while ((cell = cellRe.exec(row[1]))) {
                const attrs = cell[1];
                const body = cell[2];
                const kind = /\bt="([^"]+)"/i.exec(attrs)?.[1] ?? "";
                let value = "";
                if (kind === "inlineStr") {
                    const textRe = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/gi;
                    let t;
                    while ((t = textRe.exec(body)))
                        value += decodeXml(t[1]);
                }
                else {
                    const v = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/i.exec(body)?.[1] ?? "";
                    if (kind === "s")
                        value = shared[Number(v)] ?? "";
                    else if (kind === "b")
                        value = v === "1" ? "TRUE" : "FALSE";
                    else
                        value = decodeXml(v);
                }
                cells.push(value.replace(/\r?\n/g, " "));
            }
            if (cells.some((value) => value !== ""))
                rows.push(cells.join("\t"));
        }
        if (rows.length)
            output.push(rows.join("\n"));
    }
    return output.join("\n\n");
}
function extractPptx(entries) {
    const slides = [...entries.keys()]
        .map((name) => ({ name, number: Number(/^ppt\/slides\/slide(\d+)\.xml$/i.exec(name)?.[1] ?? 0) }))
        .filter((item) => item.number > 0)
        .sort((a, b) => a.number - b.number);
    if (!slides.length)
        throw new AppError(400, "upload_content", "PowerPoint 文件里没有可读取的幻灯片");
    const output = [];
    for (const slide of slides) {
        const xml = entries.get(slide.name).toString("utf8");
        const lines = [];
        const paraRe = /<a:p\b[^>]*>([\s\S]*?)<\/a:p>/gi;
        let para;
        while ((para = paraRe.exec(xml))) {
            const textRe = /<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/gi;
            let line = "";
            let t;
            while ((t = textRe.exec(para[1])))
                line += decodeXml(t[1]);
            if (line.split(/\r?\n/).some((part) => part.trim() !== ""))
                lines.push(line);
        }
        if (lines.length)
            output.push(lines.join("\n"));
    }
    return output.join("\n\n");
}
function pdfLiteral(bytes) {
    if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
        const swapped = Buffer.from(bytes.subarray(2));
        swapped.swap16();
        return swapped.toString("utf16le");
    }
    if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
        return bytes.subarray(3).toString("utf8");
    }
    return bytes.toString("latin1");
}
function pdfLiteralAt(content, start) {
    const bytes = [];
    let depth = 1;
    let i = start + 1;
    while (i < content.length && depth > 0) {
        const ch = content[i];
        if (ch === "\\") {
            const next = content[i + 1] ?? "";
            if (next === "n") {
                bytes.push(10);
                i += 2;
                continue;
            }
            if (next === "r") {
                bytes.push(13);
                i += 2;
                continue;
            }
            if (next === "t") {
                bytes.push(9);
                i += 2;
                continue;
            }
            if (next === "b") {
                bytes.push(8);
                i += 2;
                continue;
            }
            if (next === "f") {
                bytes.push(12);
                i += 2;
                continue;
            }
            if (next === "\r" || next === "\n") {
                i += next === "\r" && content[i + 2] === "\n" ? 3 : 2;
                continue;
            }
            if (/[0-7]/.test(next)) {
                let oct = "";
                let j = i + 1;
                while (j < content.length && oct.length < 3 && /[0-7]/.test(content[j]))
                    oct += content[j++];
                bytes.push(Number.parseInt(oct, 8) & 0xff);
                i = j;
                continue;
            }
            bytes.push(next.charCodeAt(0) & 0xff);
            i += 2;
            continue;
        }
        if (ch === "(") {
            depth += 1;
            bytes.push(40);
            i += 1;
            continue;
        }
        if (ch === ")") {
            depth -= 1;
            if (depth > 0)
                bytes.push(41);
            i += 1;
            continue;
        }
        bytes.push(ch.charCodeAt(0) & 0xff);
        i += 1;
    }
    return { text: pdfLiteral(Buffer.from(bytes)), next: i };
}
function extractPdfBlock(block) {
    let out = "";
    let pending = "";
    let i = 0;
    const flushNewline = () => {
        pending = "";
        if (out && !out.endsWith("\n"))
            out += "\n";
    };
    while (i < block.length) {
        const ch = block[i];
        if (ch === "(") {
            const parsed = pdfLiteralAt(block, i);
            pending += parsed.text;
            i = parsed.next;
            continue;
        }
        if (ch === "<" && block[i + 1] !== "<") {
            const end = block.indexOf(">", i + 1);
            if (end > i) {
                const hex = block.slice(i + 1, end).replace(/[^0-9a-f]/gi, "");
                if (hex.length >= 4 && hex.length % 2 === 0) {
                    pending += pdfLiteral(Buffer.from(hex, "hex"));
                }
                i = end + 1;
                continue;
            }
        }
        if (block.startsWith("Tj", i) || block.startsWith("TJ", i)) {
            if (pending)
                out += pending;
            pending = "";
            i += 2;
            continue;
        }
        if (block.startsWith("Td", i) || block.startsWith("TD", i) || block.startsWith("T*", i)) {
            flushNewline();
            i += 2;
            continue;
        }
        if (ch === "'" || ch === '"') {
            flushNewline();
            i += 1;
            continue;
        }
        if (block.startsWith("ET", i)) {
            flushNewline();
            i += 2;
            continue;
        }
        i += 1;
    }
    return out;
}
function extractPdf(bytes, name) {
    if (!bytes.subarray(0, 1024).toString("latin1").includes("%PDF-")) {
        throw new AppError(400, "upload_content", "文件内容不是有效的 PDF");
    }
    const raw = bytes.toString("latin1");
    const blocks = [];
    const streamRe = /stream\r?\n/g;
    let match;
    while ((match = streamRe.exec(raw))) {
        const start = match.index + match[0].length;
        const end = raw.indexOf("endstream", start);
        if (end < 0)
            break;
        let body = raw.slice(start, end);
        const dict = raw.slice(Math.max(0, match.index - 300), match.index);
        if (/\/FlateDecode\b/.test(dict)) {
            try {
                const inflated = inflateSync(Buffer.from(body, "latin1"), { maxOutputLength: MAX_UNZIP_BYTES });
                body = inflated.toString("latin1");
            }
            catch {
                streamRe.lastIndex = end;
                continue;
            }
        }
        if (!/\bBT\b/.test(body)) {
            streamRe.lastIndex = end;
            continue;
        }
        const textRe = /\bBT\b([\s\S]*?)\bET\b/g;
        let textMatch;
        while ((textMatch = textRe.exec(body))) {
            const extracted = extractPdfBlock(textMatch[1]).replace(/[ \t]+\n/g, "\n").trim();
            if (extracted)
                blocks.push(extracted);
        }
        streamRe.lastIndex = end;
    }
    const text = blocks.join("\n").replace(/\n{3,}/g, "\n\n").trim();
    if (text)
        return text;
    return `PDF 文件：${name}\n（已上传为只读副本。这个 PDF 没有可抽取的文本，只保留阅读说明。）`;
}
export function extractUpload(nameValue, bytes) {
    const name = requireUploadName(nameValue);
    if (!bytes.length)
        throw new AppError(400, "upload_empty", "文件是空的");
    if (bytes.length > MAX_UPLOAD_BYTES)
        throw new AppError(413, "upload_size", "单个文件不能超过 1 MB");
    const ext = uploadExtOf(name);
    let text;
    if (TEXT_EXTS.has(ext)) {
        if (bytes.includes(0))
            throw new AppError(400, "upload_content", "文件内容不是文本，和扩展名对不上");
        text = bytes.toString("utf8").replace(/^\uFEFF/, "");
    }
    else if (ext === "pdf") {
        text = extractPdf(bytes, name);
    }
    else {
        const entries = readZipEntries(bytes);
        if (ext === "docx")
            text = extractDocx(entries);
        else if (ext === "xlsx")
            text = extractXlsx(entries);
        else
            text = extractPptx(entries);
    }
    if (Buffer.byteLength(text, "utf8") > MAX_UPLOAD_BYTES) {
        throw new AppError(413, "upload_size", "抽取出的文本超过 1 MB");
    }
    return text;
}

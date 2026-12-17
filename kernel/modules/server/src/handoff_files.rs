//! 工作交接的附件。文件落在 var/handoff-files，交接记录里只留编号和文件名。

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

const MAX_BYTES: usize = 1_500_000;

static SEQ: AtomicU64 = AtomicU64::new(1);

#[derive(Clone, Debug)]
pub struct SavedFile {
    pub id: String,
    pub name: String,
    pub size: usize,
}

pub fn save(dir: &Path, name: &str, data_b64: &str) -> Result<SavedFile, String> {
    let name = clean_name(name)?;
    let bytes = decode_b64(data_b64).map_err(|_| "附件不是有效的内容".to_string())?;
    if bytes.is_empty() {
        return Err("附件是空的".into());
    }
    if bytes.len() > MAX_BYTES {
        return Err("单份附件不能超过 1.5 MB".into());
    }
    let id = new_id();
    fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    fs::write(bin_path(dir, &id), &bytes).map_err(|e| e.to_string())?;
    let meta = serde_json::json!({ "name": name });
    fs::write(meta_path(dir, &id), meta.to_string()).map_err(|e| e.to_string())?;
    Ok(SavedFile { id, name, size: bytes.len() })
}

pub fn load(dir: &Path, id: &str) -> Result<(String, Vec<u8>), String> {
    if !is_id(id) {
        return Err("没有这份附件".into());
    }
    let bytes = fs::read(bin_path(dir, id)).map_err(|_| "没有这份附件".to_string())?;
    let meta = fs::read_to_string(meta_path(dir, id)).map_err(|_| "没有这份附件".to_string())?;
    let name = serde_json::from_str::<serde_json::Value>(&meta)
        .ok()
        .and_then(|v| v.get("name").and_then(|n| n.as_str()).map(|s| s.to_string()))
        .unwrap_or_else(|| "附件".into());
    Ok((name, bytes))
}

pub fn content_type(name: &str) -> &'static str {
    let ext = name.rsplit('.').next().unwrap_or("").to_lowercase();
    match ext.as_str() {
        "pdf" => "application/pdf",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "gif" => "image/gif",
        "txt" | "md" | "csv" => "text/plain; charset=utf-8",
        "json" => "application/json; charset=utf-8",
        _ => "application/octet-stream",
    }
}

pub fn disposition(name: &str) -> String {
    let encoded: String = name
        .bytes()
        .map(|b| {
            if b.is_ascii_alphanumeric() || matches!(b, b'.' | b'-' | b'_') {
                (b as char).to_string()
            } else {
                format!("%{b:02X}")
            }
        })
        .collect();
    let kind = if content_type(name).starts_with("application/octet-stream") {
        "attachment"
    } else {
        "inline"
    };
    format!("{kind}; filename*=UTF-8''{encoded}")
}

fn clean_name(name: &str) -> Result<String, String> {
    let base = name
        .rsplit(['/', '\\'])
        .next()
        .unwrap_or("")
        .trim()
        .chars()
        .map(|ch| if ch.is_control() || matches!(ch, '；' | ':' | '\n' | '\r') { '_' } else { ch })
        .collect::<String>();
    let base = base.trim_matches('.').trim().to_string();
    if base.is_empty() || base.contains("..") {
        return Err("附件名不能用".into());
    }
    let limit = 40usize;
    if base.chars().count() <= limit {
        return Ok(base);
    }
    let (stem, ext) = match base.rfind('.') {
        Some(idx)
            if idx > 0
                && base.len() - idx <= 12
                && base[idx + 1..].chars().all(|ch| ch.is_ascii_alphanumeric()) =>
        {
            (&base[..idx], &base[idx..])
        }
        _ => (base.as_str(), ""),
    };
    let room = limit.saturating_sub(ext.chars().count());
    let mut out: String = stem.chars().take(room).collect();
    out.push_str(ext);
    Ok(out)
}

fn is_id(id: &str) -> bool {
    id.len() == 32 && id.bytes().all(|b| b.is_ascii_hexdigit())
}

fn bin_path(dir: &Path, id: &str) -> PathBuf {
    dir.join(format!("{id}.bin"))
}

fn meta_path(dir: &Path, id: &str) -> PathBuf {
    dir.join(format!("{id}.json"))
}

fn new_id() -> String {
    let n = SEQ.fetch_add(1, Ordering::Relaxed);
    let t = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0) as u64;
    let mixed = t ^ n.wrapping_mul(0x9E37_79B9_7F4A_7C15) ^ (std::process::id() as u64);
    format!("{t:016x}{mixed:016x}")
}

fn decode_b64(input: &str) -> Result<Vec<u8>, ()> {
    let raw = input.trim();
    let payload = raw.rsplit(',').next().unwrap_or(raw);
    let bytes: Vec<u8> = payload.bytes().filter(|b| !b.is_ascii_whitespace()).collect();
    if bytes.is_empty() || bytes.len() % 4 == 1 {
        return Err(());
    }
    let mut out = Vec::with_capacity(bytes.len() * 3 / 4);
    let mut buf = [0u8; 4];
    let mut n = 0;
    for b in bytes {
        let val = match b {
            b'A'..=b'Z' => b - b'A',
            b'a'..=b'z' => b - b'a' + 26,
            b'0'..=b'9' => b - b'0' + 52,
            b'+' => 62,
            b'/' => 63,
            b'=' => 64,
            _ => return Err(()),
        };
        buf[n] = val;
        n += 1;
        if n == 4 {
            push_quartet(&mut out, &buf)?;
            n = 0;
        }
    }
    if n != 0 {
        return Err(());
    }
    Ok(out)
}

fn push_quartet(out: &mut Vec<u8>, buf: &[u8; 4]) -> Result<(), ()> {
    if buf[0] == 64 || buf[1] == 64 {
        return Err(());
    }
    out.push((buf[0] << 2) | (buf[1] >> 4));
    if buf[2] == 64 {
        if buf[3] != 64 {
            return Err(());
        }
        return Ok(());
    }
    out.push((buf[1] << 4) | (buf[2] >> 2));
    if buf[3] == 64 {
        return Ok(());
    }
    out.push((buf[2] << 6) | buf[3]);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn roundtrip_keeps_the_name_and_bytes() {
        let dir = std::env::temp_dir().join(format!("qp-ho-{}", new_id()));
        let saved = save(&dir, r"..\台架说明.txt", "5Y+w5p626K+05piO").unwrap();
        assert!(!saved.name.contains(".."));
        assert!(saved.name.contains("台架说明"));
        let (name, bytes) = load(&dir, &saved.id).unwrap();
        assert_eq!(name, saved.name);
        assert_eq!(bytes, "台架说明".as_bytes());
        assert!(load(&dir, "../secrets").is_err());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn long_name_keeps_the_extension() {
        let long_pdf = format!("{}.pdf", "x".repeat(56));
        let cleaned = clean_name(&long_pdf).unwrap();
        assert_eq!(cleaned.chars().count(), 40);
        assert!(cleaned.ends_with(".pdf"));
        let long_cn = format!("{}.PNG", "图".repeat(50));
        let cleaned_cn = clean_name(&long_cn).unwrap();
        assert_eq!(cleaned_cn.chars().count(), 40);
        assert!(cleaned_cn.ends_with(".PNG"));
        let no_ext = clean_name(&"a".repeat(60)).unwrap();
        assert_eq!(no_ext.chars().count(), 40);
        assert_eq!(clean_name("说明.txt").unwrap(), "说明.txt");
        assert_eq!(clean_name("a；b:c.png").unwrap(), "a_b_c.png");
    }
}

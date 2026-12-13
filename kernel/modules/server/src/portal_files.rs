//! 客户发给客服的图片和文件。落在 var/portal-files，对话里只留编号。
//! 不走内部交接附件：那一份客户不能读写。

use std::fs;
use std::path::Path;

use serde_json::json;

pub struct Saved {
    pub id: String,
    pub name: String,
    pub kind: String,
    pub size: usize,
}

pub struct Loaded {
    pub name: String,
    pub customer_id: String,
    pub kind: String,
    pub bytes: Vec<u8>,
}

pub fn kind_of(name: &str) -> Result<&'static str, String> {
    let ext = name.rsplit('.').next().unwrap_or("").to_lowercase();
    match ext.as_str() {
        "png" | "jpg" | "jpeg" | "webp" | "gif" => Ok("image"),
        "pdf" | "txt" | "md" | "csv" | "json" => Ok("file"),
        _ => Err("只接收图片（png、jpg、webp、gif）或 pdf、txt、csv".into()),
    }
}

pub fn save(dir: &Path, customer_id: &str, name: &str, data_b64: &str) -> Result<Saved, String> {
    let kind = kind_of(name)?.to_string();
    let saved = crate::handoff_files::save(dir, name, data_b64)?;
    let meta = json!({ "name": saved.name, "customerId": customer_id, "kind": kind });
    fs::write(dir.join(format!("{}.json", saved.id)), meta.to_string()).map_err(|e| e.to_string())?;
    Ok(Saved {
        id: saved.id,
        name: saved.name,
        kind,
        size: saved.size,
    })
}

pub fn load(dir: &Path, id: &str) -> Result<Loaded, String> {
    let (name, bytes) = crate::handoff_files::load(dir, id)?;
    let meta = fs::read_to_string(dir.join(format!("{id}.json"))).map_err(|_| "没有这份附件".to_string())?;
    let value: serde_json::Value = serde_json::from_str(&meta).map_err(|_| "没有这份附件".to_string())?;
    Ok(Loaded {
        name,
        customer_id: value.get("customerId").and_then(|v| v.as_str()).unwrap_or("").to_string(),
        kind: value.get("kind").and_then(|v| v.as_str()).unwrap_or("file").to_string(),
        bytes,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::env;

    #[test]
    fn kind_of_accepts_pictures_and_text() {
        assert_eq!(kind_of("shot.png").unwrap(), "image");
        assert_eq!(kind_of("note.TXT").unwrap(), "file");
        assert!(kind_of("setup.exe").is_err());
    }

    #[test]
    fn save_roundtrip_keeps_customer() {
        let dir = env::temp_dir().join(format!("qp-portal-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let saved = save(&dir, "cust02", "a.png", "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=").unwrap();
        assert_eq!(saved.kind, "image");
        let loaded = load(&dir, &saved.id).unwrap();
        assert_eq!(loaded.customer_id, "cust02");
        assert_eq!(loaded.kind, "image");
        assert!(!loaded.bytes.is_empty());
        let _ = std::fs::remove_dir_all(&dir);
    }
}

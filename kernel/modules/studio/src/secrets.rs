//! studio.json 里的 API Key 静态加密：AES-256-GCM + 本地密钥文件。

use aes_gcm::aead::{Aead, OsRng};
use aes_gcm::{Aes256Gcm, KeyInit, Nonce};
use base64::Engine;
use rand::RngCore;
use std::path::Path;

const PREFIX: &str = "enc:v1:";

pub struct SecretBox {
    cipher: Aes256Gcm,
}

impl SecretBox {
    pub fn open(var_dir: &Path) -> Result<SecretBox, String> {
        let path = var_dir.join("secret.key");
        let key = if path.exists() {
            let raw = std::fs::read(&path).map_err(|e| format!("读取 secret.key 失败：{e}"))?;
            if raw.len() != 32 {
                return Err("secret.key 长度不是 32 字节".into());
            }
            let mut k = [0u8; 32];
            k.copy_from_slice(&raw);
            k
        } else {
            let mut k = [0u8; 32];
            OsRng.fill_bytes(&mut k);
            std::fs::write(&path, k).map_err(|e| format!("写入 secret.key 失败：{e}"))?;
            k
        };
        Ok(SecretBox {
            cipher: Aes256Gcm::new_from_slice(&key).map_err(|e| e.to_string())?,
        })
    }

    pub fn seal(&self, plain: &str) -> String {
        if plain.is_empty() || plain.starts_with(PREFIX) {
            return plain.to_string();
        }
        let mut nonce = [0u8; 12];
        OsRng.fill_bytes(&mut nonce);
        match self.cipher.encrypt(Nonce::from_slice(&nonce), plain.as_bytes()) {
            Ok(ct) => {
                let mut buf = Vec::with_capacity(12 + ct.len());
                buf.extend_from_slice(&nonce);
                buf.extend_from_slice(&ct);
                format!("{PREFIX}{}", base64::engine::general_purpose::STANDARD.encode(buf))
            }
            Err(_) => plain.to_string(),
        }
    }

    pub fn unseal(&self, value: &str) -> String {
        let Some(body) = value.strip_prefix(PREFIX) else {
            return value.to_string();
        };
        let Ok(raw) = base64::engine::general_purpose::STANDARD.decode(body) else {
            return value.to_string();
        };
        if raw.len() < 13 {
            return value.to_string();
        }
        let (nonce, ct) = raw.split_at(12);
        match self.cipher.decrypt(Nonce::from_slice(nonce), ct) {
            Ok(pt) => String::from_utf8_lossy(&pt).to_string(),
            Err(_) => value.to_string(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn roundtrip() {
        let dir = std::env::temp_dir().join(format!("ma-secret-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let sb = SecretBox::open(&dir).unwrap();
        let ct = sb.seal("sk-test-123");
        assert!(ct.starts_with("enc:v1:"));
        assert_ne!(ct, "sk-test-123");
        assert_eq!(sb.unseal(&ct), "sk-test-123");
        assert_eq!(sb.seal(""), "");
        let _ = std::fs::remove_dir_all(&dir);
    }
}

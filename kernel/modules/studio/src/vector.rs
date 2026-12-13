//! 向量知识库：切片 + embeddinggemma-2 嵌入 + 余弦检索。
//!
//! 每个知识库一个 SQLite 文件（`var/vector/<id>.db`）。
//! 切片按标题/段落聚合到 max_chars，长段硬切并保留 overlap。
//! 嵌入优先走配置的供应商（Ollama `/api/embed` 或 OpenAI `/v1/embeddings`，
//! 默认模型 `embeddinggemma-2:740m`，原生 768 维）；供应商不可用时退回本地
//! 哈希向量（维度相同、结果可复现），并在结果里标注来源，绝不假装是 Gemma。

use crate::KnowledgeBase;
use rusqlite::Connection;
use serde::Serialize;
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChunkHit {
    pub doc_id: String,
    pub title: String,
    pub text: String,
    pub chunk_index: i64,
    pub score: f32,
    pub model: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct IngestResult {
    pub doc_id: String,
    pub chunks: usize,
    pub dim: usize,
    pub model: String,
    pub source: String,
    pub ms: f64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VectorDoc {
    pub id: String,
    pub title: String,
    pub chunks: i64,
    pub model: String,
    pub dim: i64,
    pub source: String,
    pub at: String,
}

pub struct VectorStore {
    dir: PathBuf,
}

impl VectorStore {
    pub fn new(dir: impl Into<PathBuf>) -> VectorStore {
        VectorStore { dir: dir.into() }
    }

    fn safe(id: &str) -> String {
        id.chars()
            .map(|c| if c.is_ascii_alphanumeric() || c == '_' || c == '-' { c } else { '_' })
            .collect()
    }

    pub fn db_path(&self, kb_id: &str) -> PathBuf {
        self.dir.join(format!("{}.db", Self::safe(kb_id)))
    }

    fn open(&self, kb: &KnowledgeBase) -> Result<Connection, String> {
        std::fs::create_dir_all(&self.dir)
            .map_err(|e| format!("创建向量目录失败：{e}"))?;
        let path = self.db_path(&kb.id);
        let conn = Connection::open(&path).map_err(|e| format!("打开 {} 失败：{e}", path.display()))?;
        conn.execute_batch(
            "PRAGMA journal_mode=WAL;
             CREATE TABLE IF NOT EXISTS docs (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                text TEXT NOT NULL,
                model TEXT NOT NULL,
                dim INTEGER NOT NULL,
                source TEXT NOT NULL,
                at TEXT NOT NULL
             );
             CREATE TABLE IF NOT EXISTS chunks (
                id TEXT PRIMARY KEY,
                doc_id TEXT NOT NULL,
                title TEXT NOT NULL,
                idx INTEGER NOT NULL,
                text TEXT NOT NULL,
                embedding BLOB NOT NULL,
                dim INTEGER NOT NULL,
                model TEXT NOT NULL,
                at TEXT NOT NULL
             );
             CREATE INDEX IF NOT EXISTS idx_chunks_doc ON chunks(doc_id);",
        )
        .map_err(|e| format!("初始化向量表失败：{e}"))?;
        Ok(conn)
    }

    /// 切片：先按空行/标题分块，再按 max_chars 聚合，长段硬切并保留 overlap。
    pub fn chunk_text(text: &str, max_chars: usize, overlap: usize) -> Vec<String> {
        let max = max_chars.clamp(120, 4000);
        let ov = overlap.min(max / 2);
        // 关键：把相邻段落合并到 max 再切，标题不会单独成块（否则检索到标题、正文丢失）。
        let mut blocks: Vec<String> = Vec::new();
        let mut buf = String::new();
        for para in text.replace("\r\n", "\n").split("\n\n") {
            let p = para.trim();
            if p.is_empty() {
                continue;
            }
            let extra = if buf.is_empty() { 0 } else { 2 };
            if !buf.is_empty() && buf.chars().count() + p.chars().count() + extra > max {
                blocks.push(std::mem::take(&mut buf));
            }
            if !buf.is_empty() {
                buf.push_str("\n\n");
            }
            buf.push_str(p);
        }
        if !buf.is_empty() {
            blocks.push(buf);
        }

        let mut out = Vec::new();
        for block in blocks {
            let chars: Vec<char> = block.chars().collect();
            if chars.len() <= max {
                out.push(block.trim().to_string());
                continue;
            }
            let mut start = 0usize;
            while start < chars.len() {
                let end = (start + max).min(chars.len());
                let piece: String = chars[start..end].iter().collect();
                out.push(piece.trim().to_string());
                if end == chars.len() {
                    break;
                }
                start = end.saturating_sub(ov).max(start + 1);
            }
        }
        out.into_iter().filter(|c| !c.trim().is_empty()).collect()
    }

    fn local_embed(text: &str, dim: usize) -> Vec<f32> {
        let dim = dim.clamp(64, 2048);
        let mut v = vec![0f32; dim];
        let mut tokens: Vec<String> = Vec::new();
        let lower = text.to_lowercase();
        let mut ascii = String::new();
        let mut cjk: Vec<char> = Vec::new();
        for ch in lower.chars() {
            if ch.is_ascii_alphanumeric() {
                ascii.push(ch);
                if !cjk.is_empty() {
                    flush_cjk(&mut cjk, &mut tokens);
                }
            } else if is_cjk(ch) {
                if !ascii.is_empty() {
                    if ascii.len() >= 2 {
                        tokens.push(std::mem::take(&mut ascii));
                    } else {
                        ascii.clear();
                    }
                }
                cjk.push(ch);
                if cjk.len() >= 2 {
                    let gram: String = cjk.iter().collect();
                    tokens.push(gram);
                    cjk.remove(0);
                }
            } else {
                if !ascii.is_empty() {
                    if ascii.len() >= 2 {
                        tokens.push(std::mem::take(&mut ascii));
                    } else {
                        ascii.clear();
                    }
                }
                flush_cjk(&mut cjk, &mut tokens);
            }
        }
        if ascii.len() >= 2 {
            tokens.push(ascii);
        }
        flush_cjk(&mut cjk, &mut tokens);
        if tokens.is_empty() {
            tokens.push(text.chars().take(64).collect());
        }
        for token in &tokens {
            let h = fnv1a(token.as_bytes());
            let idx = (h % dim as u64) as usize;
            let sign = if (h >> 33) & 1 == 0 { 1.0 } else { -1.0 };
            let weight = 1.0 + (token.chars().count() as f32).ln() * 0.15;
            v[idx] += sign * weight;
        }
        let norm = v.iter().map(|x| x * x).sum::<f32>().sqrt();
        if norm > 0.0 {
            for x in v.iter_mut() {
                *x /= norm;
            }
        }
        v
    }

    fn embed(
        &self,
        kb: &KnowledgeBase,
        texts: &[String],
        allow_fallback: bool,
    ) -> Result<(Vec<Vec<f32>>, String, String, usize), String> {
        let dim = kb.dim.clamp(64, 2048);
        let remote = self.embed_remote(kb, texts);
        match remote {
            Ok(vectors) if !vectors.is_empty() => {
                let d = vectors[0].len();
                let source = format!("{}@{}", kb.model, if kb.api == "ollama" { "ollama" } else { "http" });
                Ok((vectors, source, kb.model.clone(), d))
            }
            Ok(_) => Err("供应商返回空向量".into()),
            Err(e) => {
                if !allow_fallback {
                    return Err(e);
                }
                let vectors: Vec<Vec<f32>> = texts.iter().map(|t| Self::local_embed(t, dim)).collect();
                Ok((
                    vectors,
                    format!("local-hash（{}）", e.chars().take(80).collect::<String>()),
                    format!("{}·fallback", kb.model),
                    dim,
                ))
            }
        }
    }

    /// 单条查询向量（记忆检索复用同一嵌入供应商）。
    pub fn embed_one(&self, kb: &KnowledgeBase, text: &str) -> Result<Vec<f32>, String> {
        let mut vectors = self.embed_remote(kb, &[text.to_string()])?;
        vectors
            .pop()
            .filter(|v| !v.is_empty())
            .ok_or_else(|| "供应商返回空向量".to_string())
    }

    fn embed_remote(&self, kb: &KnowledgeBase, texts: &[String]) -> Result<Vec<Vec<f32>>, String> {
        let base = kb.base_url.trim().trim_end_matches('/');
        if base.is_empty() {
            return Err("未配置 embedding 地址".into());
        }
        self.embed_remote_within(kb, texts, Duration::from_secs(30))
    }

    fn embed_remote_within(
        &self,
        kb: &KnowledgeBase,
        texts: &[String],
        timeout: Duration,
    ) -> Result<Vec<Vec<f32>>, String> {
        let base = kb.base_url.trim().trim_end_matches('/');
        if base.is_empty() {
            return Err("未配置 embedding 地址".into());
        }
        let agent = ureq::AgentBuilder::new()
            .timeout_connect(Duration::from_secs(2))
            .timeout_read(timeout)
            .timeout(timeout)
            .build();
        let ollama = kb.api.eq_ignore_ascii_case("ollama") || base.contains("11434");
        let (url, body) = if ollama {
            (
                format!("{base}/api/embed"),
                json!({"model": kb.model, "input": texts}),
            )
        } else {
            (
                format!("{base}/embeddings"),
                json!({"model": kb.model, "input": texts}),
            )
        };
        let mut req = agent.post(&url).set("Content-Type", "application/json");
        if !kb.api_key.trim().is_empty() {
            req = req.set("Authorization", &format!("Bearer {}", kb.api_key.trim()));
        }
        let resp = req.send_json(body).map_err(|e| match e {
            ureq::Error::Status(code, r) => {
                let t: String = r.into_string().unwrap_or_default();
                format!("HTTP {code}：{}", t.chars().take(120).collect::<String>())
            }
            ureq::Error::Transport(t) => format!("网络错误：{t}"),
        })?;
        let v: Value = resp.into_json().map_err(|e| e.to_string())?;
        let mut out: Vec<Vec<f32>> = Vec::new();
        if ollama {
            if let Some(arr) = v["embeddings"].as_array() {
                for emb in arr {
                    out.push(json_to_vec(emb));
                }
            }
        } else if let Some(arr) = v["data"].as_array() {
            for item in arr {
                out.push(json_to_vec(&item["embedding"]));
            }
        }
        if out.is_empty() || out.iter().any(|v| v.is_empty()) {
            return Err("embedding 响应格式不符".into());
        }
        Ok(out)
    }

    pub fn ingest(
        &self,
        kb: &KnowledgeBase,
        title: &str,
        text: &str,
        max_chars: usize,
        overlap: usize,
        allow_fallback: bool,
    ) -> Result<IngestResult, String> {
        let started = Instant::now();
        let chunks = Self::chunk_text(text, max_chars, overlap);
        if chunks.is_empty() {
            return Err("内容为空".into());
        }
        let (vectors, source, model, dim) = self.embed(kb, &chunks, allow_fallback)?;
        let doc_id = crate::uid("doc_");
        let at = crate::now_iso();
        let conn = self.open(kb)?;
        let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
        tx.execute(
            "INSERT INTO docs (id,title,text,model,dim,source,at) VALUES (?1,?2,?3,?4,?5,?6,?7)",
            rusqlite::params![doc_id, title, text, model, dim as i64, source, at],
        )
        .map_err(|e| format!("写入文档失败：{e}"))?;
        for (i, (chunk, vec)) in chunks.iter().zip(vectors.iter()).enumerate() {
            let cid = crate::uid("chk_");
            tx.execute(
                "INSERT INTO chunks (id,doc_id,title,idx,text,embedding,dim,model,at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)",
                rusqlite::params![cid, doc_id, title, i as i64, chunk, vec_to_blob(vec), vec.len() as i64, model, at],
            )
            .map_err(|e| format!("写入切片失败：{e}"))?;
        }
        tx.commit().map_err(|e| e.to_string())?;
        Ok(IngestResult {
            doc_id,
            chunks: chunks.len(),
            dim,
            model,
            source,
            ms: round_ms(started),
        })
    }

    pub fn search(
        &self,
        kb: &KnowledgeBase,
        query: &str,
        top_k: usize,
        allow_fallback: bool,
    ) -> Result<Vec<ChunkHit>, String> {
        let conn = self.open(kb)?;
        let dim = kb.dim.clamp(64, 2048);
        let qvec = match self.embed_remote_within(kb, &[query.to_string()], Duration::from_millis(2000)) {
            Ok(vectors) if vectors.first().is_some_and(|v| !v.is_empty()) => vectors,
            Err(_) if allow_fallback => vec![Self::local_embed(query, dim)],
            Ok(_) => return Err("供应商返回空向量".into()),
            Err(err) => return Err(err),
        };
        let q = &qvec[0];
        let mut stmt = conn
            .prepare("SELECT doc_id,title,text,idx,embedding,dim,model FROM chunks")
            .map_err(|e| e.to_string())?;
        let mut rows = stmt.query([]).map_err(|e| e.to_string())?;
        let mut hits: Vec<ChunkHit> = Vec::new();
        while let Some(row) = rows.next().map_err(|e| e.to_string())? {
            let dim: i64 = row.get(5).unwrap_or(0);
            if dim as usize != q.len() {
                continue;
            }
            let blob: Vec<u8> = row.get(4).map_err(|e| e.to_string())?;
            let vec = blob_to_vec(&blob);
            let score = cosine(q, &vec);
            hits.push(ChunkHit {
                doc_id: row.get(0).map_err(|e| e.to_string())?,
                title: row.get(1).unwrap_or_default(),
                text: row.get(2).unwrap_or_default(),
                chunk_index: row.get(3).unwrap_or(0),
                score,
                model: row.get(6).unwrap_or_default(),
            });
        }
        hits.sort_by(|a, b| b.score.partial_cmp(&a.score).unwrap_or(std::cmp::Ordering::Equal));
        hits.truncate(top_k.clamp(1, 20));
        Ok(hits)
    }

    pub fn docs(&self, kb: &KnowledgeBase) -> Result<Vec<VectorDoc>, String> {
        let conn = self.open(kb)?;
        let mut stmt = conn
            .prepare(
                "SELECT d.id,d.title,d.model,d.dim,d.source,d.at,
                   (SELECT COUNT(*) FROM chunks c WHERE c.doc_id=d.id)
                 FROM docs d ORDER BY d.at DESC",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| {
                Ok(VectorDoc {
                    id: r.get(0)?,
                    title: r.get(1)?,
                    model: r.get(2)?,
                    dim: r.get(3)?,
                    source: r.get(4)?,
                    at: r.get(5)?,
                    chunks: r.get(6)?,
                })
            })
            .map_err(|e| e.to_string())?;
        let mut out = Vec::new();
        for r in rows {
            out.push(r.map_err(|e| e.to_string())?);
        }
        Ok(out)
    }

    pub fn delete_doc(&self, kb: &KnowledgeBase, doc_id: &str) -> Result<(), String> {
        let conn = self.open(kb)?;
        conn.execute("DELETE FROM chunks WHERE doc_id=?1", [doc_id]).map_err(|e| e.to_string())?;
        conn.execute("DELETE FROM docs WHERE id=?1", [doc_id]).map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn stats(&self, kb: &KnowledgeBase) -> Result<Value, String> {
        let conn = self.open(kb)?;
        let docs: i64 = conn.query_row("SELECT COUNT(*) FROM docs", [], |r| r.get(0)).unwrap_or(0);
        let chunks: i64 = conn.query_row("SELECT COUNT(*) FROM chunks", [], |r| r.get(0)).unwrap_or(0);
        let dim: i64 = conn.query_row("SELECT COALESCE(MAX(dim),0) FROM chunks", [], |r| r.get(0)).unwrap_or(0);
        Ok(json!({"docs": docs, "chunks": chunks, "dim": dim, "path": self.db_path(&kb.id).display().to_string()}))
    }

    pub fn reset(&self, kb: &KnowledgeBase) -> Result<(), String> {
        for suffix in ["", "-wal", "-shm"] {
            let p = PathBuf::from(format!("{}{}", self.db_path(&kb.id).display(), suffix));
            if Path::new(&p).exists() {
                let _ = std::fs::remove_file(p);
            }
        }
        self.open(kb).map(|_| ())
    }
}

fn is_cjk(c: char) -> bool {
    matches!(c as u32, 0x4E00..=0x9FFF | 0x3400..=0x4DBF)
}

fn flush_cjk(cjk: &mut Vec<char>, tokens: &mut Vec<String>) {
    if cjk.len() >= 2 {
        tokens.push(cjk.iter().collect());
    }
    cjk.clear();
}

fn fnv1a(bytes: &[u8]) -> u64 {
    let mut hash: u64 = 0xcbf29ce484222325;
    for b in bytes {
        hash ^= *b as u64;
        hash = hash.wrapping_mul(0x100000001b3);
    }
    hash
}

fn vec_to_blob(v: &[f32]) -> Vec<u8> {
    let mut out = Vec::with_capacity(v.len() * 4);
    for x in v {
        out.extend_from_slice(&x.to_le_bytes());
    }
    out
}

fn blob_to_vec(b: &[u8]) -> Vec<f32> {
    b.chunks_exact(4)
        .map(|c| f32::from_le_bytes([c[0], c[1], c[2], c[3]]))
        .collect()
}

fn json_to_vec(v: &Value) -> Vec<f32> {
    v.as_array()
        .map(|a| a.iter().filter_map(|x| x.as_f64().map(|f| f as f32)).collect())
        .unwrap_or_default()
}

fn cosine(a: &[f32], b: &[f32]) -> f32 {
    if a.len() != b.len() {
        return 0.0;
    }
    let mut dot = 0.0;
    let mut na = 0.0;
    let mut nb = 0.0;
    for i in 0..a.len() {
        dot += a[i] * b[i];
        na += a[i] * a[i];
        nb += b[i] * b[i];
    }
    if na == 0.0 || nb == 0.0 {
        return 0.0;
    }
    dot / (na.sqrt() * nb.sqrt())
}

fn round_ms(started: Instant) -> f64 {
    (started.elapsed().as_secs_f64() * 1000.0 * 100.0).round() / 100.0
}

#[cfg(test)]
mod tests {
    use super::*;

    fn kb(tag: &str) -> (KnowledgeBase, VectorStore) {
        let dir = std::env::temp_dir().join(format!("ma-vec-{}-{tag}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        (
            KnowledgeBase {
                id: format!("kb_{tag}"),
                name: "测试库".into(),
                purpose: String::new(),
                api: "local".into(),
                base_url: String::new(),
                model: "embeddinggemma-2:740m".into(),
                dim: 768,
                api_key: String::new(),
                notes: String::new(),
                updated_at: 0,
            },
            VectorStore::new(dir),
        )
    }

    #[test]
    fn chunking_respects_budget_and_overlap() {
        let text = "第一段。".repeat(80) + "\n\n" + &"第二段。".repeat(30);
        let chunks = VectorStore::chunk_text(&text, 200, 40);
        assert!(chunks.len() > 2);
        assert!(chunks.iter().all(|c| c.chars().count() <= 200));
        assert!(chunks.iter().all(|c| !c.trim().is_empty()));
    }

    #[test]
    fn chunk_keeps_heading_with_its_body() {
        let text = "# 产品目录\n\n## EGP-BOX · 箱式 / 侧抽\n\n- 参考价：¥22,400 起\n- 维护：侧抽清灰\n\n## EGP-U · U 型\n\n- 参考价：¥24,300 起";
        let chunks = VectorStore::chunk_text(text, 500, 40);
        assert!(!chunks.is_empty());
        let first = &chunks[0];
        assert!(first.contains("EGP-BOX"));
        assert!(first.contains("22,400"));
    }

    #[test]
    fn local_embedding_is_deterministic_and_normalized() {
        let a = VectorStore::local_embed("矿卡 高粉尘 箱式侧抽", 768);
        let b = VectorStore::local_embed("矿卡 高粉尘 箱式侧抽", 768);
        assert_eq!(a, b);
        assert_eq!(a.len(), 768);
        let n: f32 = a.iter().map(|x| x * x).sum::<f32>().sqrt();
        assert!((n - 1.0).abs() < 1e-4);
    }

    #[test]
    fn ingest_and_search_without_remote_model() {
        let (kb, store) = kb("search");
        let r = store
            .ingest(
                &kb,
                "产品手册",
                "箱式侧抽适合矿卡与高粉尘工况，DPF 可从侧面抽出清灰。\n\nU 型适合 8–10L 中重卡，绕开车架。",
                300,
                40,
                true,
            )
            .unwrap();
        assert!(r.chunks >= 1);
        assert!(r.source.starts_with("local-hash"));
        let hits = store.search(&kb, "矿卡 清灰", 3, true).unwrap();
        assert!(!hits.is_empty());
        assert!(hits[0].text.contains("箱式"));
        assert!(hits[0].score > 0.0);
        let docs = store.docs(&kb).unwrap();
        assert_eq!(docs.len(), 1);
        store.delete_doc(&kb, &r.doc_id).unwrap();
        assert!(store.docs(&kb).unwrap().is_empty());
    }
}

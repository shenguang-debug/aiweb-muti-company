//! Token 计数：优先用 cl100k（OpenAI 兼容模型），失败退回保守估算。
//! 注意：不同厂商 tokenizer 不完全一致，这里用于预算控制，不用于计费。

use std::sync::OnceLock;
use tiktoken_rs::{cl100k_base, CoreBPE};

fn bpe() -> Option<&'static CoreBPE> {
    static BPE: OnceLock<Option<CoreBPE>> = OnceLock::new();
    BPE.get_or_init(|| cl100k_base().ok()).as_ref()
}

pub fn count(text: &str) -> usize {
    if text.is_empty() {
        return 0;
    }
    if let Some(b) = bpe() {
        return b.encode_with_special_tokens(text).len();
    }
    // 保守估算：中文约 1 token/字，英文约 1 token/4 字符
    let mut n = 0usize;
    let mut latin = 0usize;
    for ch in text.chars() {
        if ch.is_ascii_alphanumeric() || ch.is_ascii_whitespace() || ch.is_ascii_punctuation() {
            latin += 1;
        } else {
            n += 1;
        }
    }
    n + latin / 4 + 1
}

pub fn budget(model: &str) -> usize {
    if let Ok(v) = std::env::var("MA_CONTEXT_TOKENS") {
        if let Ok(n) = v.parse::<usize>() {
            if n >= 4096 {
                return n;
            }
        }
    }
    let m = model.to_lowercase();
    if m.contains("32k") {
        32_000
    } else if m.contains("64k") {
        64_000
    } else if m.contains("200k") || m.contains("128k") {
        128_000
    } else {
        64_000
    }
}

pub fn principal_budget(model: &str, is_employee: bool) -> usize {
    cap_budget(budget(model), is_employee)
}

fn cap_budget(configured: usize, is_employee: bool) -> usize {
    let hard_cap = if is_employee { 256 * 1024 } else { 64 * 1024 };
    configured.min(hard_cap)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn configured_context_cannot_raise_identity_caps() {
        assert_eq!(cap_budget(999_999, false), 64 * 1024);
        assert_eq!(cap_budget(999_999, true), 256 * 1024);
        assert_eq!(cap_budget(8_000, true), 8_000);
    }
}

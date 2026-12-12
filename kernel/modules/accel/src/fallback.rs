//! 朴素参考实现：与 C 加速层语义一致，供对拍与基准使用。
//! 生产路径不要用它——复杂度是「模式数 × 文本长度」。

use crate::Mask;

pub fn fold(b: u8) -> u8 {
    if b.is_ascii_uppercase() {
        b + 32
    } else {
        b
    }
}

fn contains_ci(hay: &[u8], needle: &[u8]) -> bool {
    if needle.is_empty() || needle.len() > hay.len() {
        return false;
    }
    let last = hay.len() - needle.len();
    for start in 0..=last {
        if hay[start..start + needle.len()]
            .iter()
            .zip(needle)
            .all(|(a, b)| fold(*a) == fold(*b))
        {
            return true;
        }
    }
    false
}

/// 与 C 侧同语义：单次扫描每个模式，命中即置位。
pub fn scan<S: AsRef<str>>(patterns: &[S], hay: &str) -> Mask {
    let h = hay.as_bytes();
    let mut mask = Mask::EMPTY;
    for (i, p) in patterns.iter().enumerate() {
        let p = p.as_ref().as_bytes();
        if contains_ci(h, p) {
            mask = mask.union(Mask::bit(i));
        }
    }
    mask
}

/// 找第一个 P + ≥8 位数字，返回大写 P 的串。
pub fn find_order_id(s: &str) -> Option<String> {
    let bytes = s.as_bytes();
    let mut i = 0usize;
    while i + 9 <= bytes.len() {
        if bytes[i] == b'P' || bytes[i] == b'p' {
            let mut j = i + 1;
            while j < bytes.len() && bytes[j].is_ascii_digit() {
                j += 1;
            }
            if j - (i + 1) >= 8 {
                let mut out = String::from("P");
                out.push_str(&s[i + 1..j]);
                return Some(out);
            }
        }
        i += 1;
    }
    None
}

pub fn utf8_chars(s: &str) -> usize {
    s.chars().count()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reference_is_case_insensitive() {
        assert!(contains_ci(b"10L", b"10l"));
        assert!(contains_ci("清排智造".as_bytes(), "排智".as_bytes()));
        assert!(!contains_ci(b"abc", b"abcd"));
    }

    #[test]
    fn reference_order_id() {
        assert_eq!(
            find_order_id("x p20261124001").as_deref(),
            Some("P20261124001")
        );
        assert_eq!(find_order_id("P1234567"), None);
    }
}

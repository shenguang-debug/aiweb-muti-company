//! C11 加速层的 Rust 绑定（module: accel）。
//!
//! 内核里每一次对话都会做三件事：找订单号、判几十组关键词、校验字符上限。
//! 这三件事在网页版里由 `regex` / `Array.prototype.includes` / `TextEncoder` 完成；
//! 内核把它们交给 C 的单遍扫描实现，Rust 只负责把结果映射成业务判断。
//!
//! 同目录的 `fallback` 是等价的朴素 Rust 实现（逐模式 `contains`），
//! 用于对拍测试与性能基准——不是生产路径。

pub mod fallback;

use std::ffi::{c_char, c_int, c_void, CString};

#[repr(C)]
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Mask {
    pub lo: u64,
    pub hi: u64,
}

impl Mask {
    pub const EMPTY: Mask = Mask { lo: 0, hi: 0 };
    pub const CAPACITY: usize = 128;

    pub fn bit(index: usize) -> Mask {
        assert!(index < Self::CAPACITY, "位图最多 128 位");
        if index < 64 {
            Mask {
                lo: 1u64 << index,
                hi: 0,
            }
        } else {
            Mask {
                lo: 0,
                hi: 1u64 << (index - 64),
            }
        }
    }

    pub fn contains(&self, index: usize) -> bool {
        if index < 64 {
            self.lo & (1u64 << index) != 0
        } else if index < Self::CAPACITY {
            self.hi & (1u64 << (index - 64)) != 0
        } else {
            false
        }
    }

    pub fn any(&self) -> bool {
        (self.lo | self.hi) != 0
    }

    pub fn intersects(&self, other: Mask) -> bool {
        ((self.lo & other.lo) | (self.hi & other.hi)) != 0
    }

    pub fn union(self, other: Mask) -> Mask {
        Mask {
            lo: self.lo | other.lo,
            hi: self.hi | other.hi,
        }
    }

    pub fn count(&self) -> u32 {
        self.lo.count_ones() + self.hi.count_ones()
    }
}

extern "C" {
    fn ma_matcher_new(
        patterns: *const *const c_char,
        lengths: *const usize,
        count: usize,
    ) -> *mut c_void;
    fn ma_matcher_free(m: *mut c_void);
    fn ma_matcher_hits(m: *const c_void, hay: *const c_char, len: usize, out: *mut Mask) -> u32;
    fn ma_utf8_chars(s: *const c_char, len: usize) -> usize;
    fn ma_find_order_id(s: *const c_char, len: usize, out: *mut c_char, cap: usize) -> c_int;
    fn ma_accel_version() -> *const c_char;
}

/// 编译期构建一次、运行时只读的多模式匹配器（C 侧不可变，可跨线程共享）。
pub struct Matcher {
    ptr: *mut c_void,
    count: usize,
}

// C 侧分配后不再写入，句柄只是外部资源。
unsafe impl Send for Matcher {}
unsafe impl Sync for Matcher {}

impl std::fmt::Debug for Matcher {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Matcher")
            .field("count", &self.count)
            .finish()
    }
}

impl Matcher {
    /// 模式数量 1..=128；空模式会被拒绝（与 C 侧约定一致）。
    pub fn new<S: AsRef<str>>(patterns: &[S]) -> Matcher {
        assert!(!patterns.is_empty(), "至少要一个模式");
        assert!(
            patterns.len() <= Mask::CAPACITY,
            "一个 Matcher 最多 {} 个模式，当前 {}",
            Mask::CAPACITY,
            patterns.len()
        );
        let owned: Vec<CString> = patterns
            .iter()
            .map(|p| CString::new(p.as_ref()).expect("模式里不允许 NUL 字节"))
            .collect();
        let ptrs: Vec<*const c_char> = owned.iter().map(|c| c.as_ptr()).collect();
        let lens: Vec<usize> = owned.iter().map(|c| c.as_bytes().len()).collect();
        let ptr = unsafe { ma_matcher_new(ptrs.as_ptr(), lens.as_ptr(), patterns.len()) };
        assert!(!ptr.is_null(), "ma_matcher_new 失败（模式非法或内存不足）");
        Matcher {
            ptr,
            count: patterns.len(),
        }
    }

    pub fn len(&self) -> usize {
        self.count
    }

    pub fn is_empty(&self) -> bool {
        self.count == 0
    }

    pub fn scan(&self, hay: &str) -> Mask {
        let mut out = Mask::EMPTY;
        unsafe {
            ma_matcher_hits(self.ptr, hay.as_ptr() as *const c_char, hay.len(), &mut out);
        }
        out
    }
}

impl Drop for Matcher {
    fn drop(&mut self) {
        if !self.ptr.is_null() {
            unsafe { ma_matcher_free(self.ptr) };
            self.ptr = std::ptr::null_mut();
        }
    }
}

/// UTF-8 码点数（不是字节数）。
pub fn utf8_chars(s: &str) -> usize {
    unsafe { ma_utf8_chars(s.as_ptr() as *const c_char, s.len()) }
}

/// 找第一个 `P` + ≥8 位数字的订单号（大小写不敏感），返回规范化大写 P 的串。
pub fn find_order_id(s: &str) -> Option<String> {
    let mut buf = [0u8; 64];
    let n = unsafe {
        ma_find_order_id(
            s.as_ptr() as *const c_char,
            s.len(),
            buf.as_mut_ptr() as *mut c_char,
            buf.len(),
        )
    };
    if n <= 0 {
        return None;
    }
    std::str::from_utf8(&buf[..n as usize])
        .ok()
        .map(|s| s.to_string())
}

/// 加速层自报版本，`/api/v1/health` 会原样返回，用来证明 C 真的链进来了。
pub fn version() -> &'static str {
    unsafe {
        let p = ma_accel_version();
        if p.is_null() {
            "ma-accel/unknown"
        } else {
            std::ffi::CStr::from_ptr(p)
                .to_str()
                .unwrap_or("ma-accel/invalid-utf8")
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_patterns() -> Vec<&'static str> {
        let mut v = vec![
            "矿卡",
            "挖机",
            "收割机",
            "非道路",
            "高粉尘",
            "轻卡",
            "配送",
            "10l",
            "10升",
            "重卡",
            "8l",
            "8升",
            "中卡",
            "空间",
            "装不下",
            "价格",
            "报价",
            "多少钱",
            "优惠",
            "货期",
            "交期",
            "再生",
            "故障",
            "报修",
            "压差",
            "没劲",
            "结晶",
            "灯亮",
            "下单",
            "购买",
            "要货",
            "合同",
            "信用",
            "额度",
            "账期",
            "毛利",
            "成本",
            "核价",
            "开票",
            "税",
            "发票",
            "比价",
            "供应商",
            "三家",
            "缺料",
            "齐套",
            "到货",
            "台架",
            "背压",
            "转化率",
            "实验批",
            "节拍",
            "产能",
            "量产",
            "爬坡",
            "多久",
            "良率",
            "不良",
            "8d",
            "返修",
            "安装",
            "到场",
            "现场",
            "售后",
            "工单",
            "维修",
            "产品",
            "有什么",
            "几种",
            "区别",
            "订货",
            "买",
            "闷",
            "尿素",
            "堵",
            "冒烟",
            "建单",
            "上门",
            "质保",
            "保修",
            "保多久",
            "灯",
        ];
        v.sort_unstable();
        v.dedup();
        v
    }

    fn corpus() -> Vec<&'static str> {
        vec![
            "矿卡 10L，高粉尘，40 套怎么选？",
            "P20261124001 的台架结果和节拍？",
            "P20261126003 的毛利和额度怎么样？",
            "再生灯一直亮，动力发闷，尿素结晶，压差偏高",
            "轻卡 4.5L 城市配送，能装下吗",
            "8L 中卡底盘紧，底部空间不够，装不下直筒",
            "帮我开票，税率多少，抬头怎么写",
            "三家比价，价差超过 8% 要写原因，缺料提前 72 小时报",
            "售后报修，建单，24 小时内上门维修，质保多久",
            "订 20 套，要货，合同走流程",
            "hello world, no keyword here 12345",
            "10L/10l/10Ｌ mixed case and full-width",
            "P12345678 P20261112006",
            "",
        ]
    }

    #[test]
    fn c_matcher_matches_reference_on_corpus() {
        let patterns = sample_patterns();
        let m = Matcher::new(&patterns);
        assert_eq!(m.len(), patterns.len());
        for text in corpus() {
            let got = m.scan(text);
            let want = fallback::scan(&patterns, text);
            assert_eq!(
                got, want,
                "文本 {text:?} 的命中位图不一致：{got:?} vs {want:?}"
            );
        }
    }

    #[test]
    fn ascii_case_is_folded() {
        let m = Matcher::new(&["10l", "8d", "egp-box"]);
        assert!(m.scan("矿卡 10L 高粉尘").contains(0));
        assert!(m.scan("按 8D 报告闭环").contains(1));
        assert!(m.scan("EGP-BOX 箱式").contains(2));
        assert!(!m.scan("没有匹配").any());
    }

    #[test]
    fn more_than_64_patterns_use_hi_word() {
        let mut patterns: Vec<String> = (0..100).map(|i| format!("词{i:03}")).collect();
        patterns.push("命中我".to_string());
        let m = Matcher::new(&patterns);
        let mask = m.scan("只有 命中我 这一个");
        assert_eq!(mask.lo, 0, "前 64 位不该命中");
        assert!(mask.contains(100));
        assert_eq!(mask.count(), 1);
    }

    #[test]
    fn finds_order_ids() {
        assert_eq!(
            find_order_id("查一下 p20261124001 的进度").as_deref(),
            Some("P20261124001")
        );
        assert_eq!(
            find_order_id("P20261124001 和 P20261126003").as_deref(),
            Some("P20261124001")
        );
        assert_eq!(find_order_id("P1234567"), None, "7 位数字不算订单号");
        assert_eq!(find_order_id("没有单号"), None);
        let long = format!("P{}", "9".repeat(30));
        assert_eq!(find_order_id(&long).as_deref(), Some(long.as_str()));
    }

    #[test]
    fn counts_utf8_chars_not_bytes() {
        assert_eq!(utf8_chars("abc"), 3);
        assert_eq!(utf8_chars("清排智造"), 4);
        assert_eq!(utf8_chars(""), 0);
        assert_eq!(utf8_chars("¥1,284,000"), 10);
        assert_eq!("清排智造".len(), 12);
        assert!(version().starts_with("ma-accel/"));
    }
}

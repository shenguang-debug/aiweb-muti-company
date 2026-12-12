//! 加速层基准：C11 单遍扫描 vs 朴素 Rust（逐关键词 contains，等同网页版做法）。
//! 打印的是本机真测的数，不做估算。

use std::hint::black_box;
use std::time::Instant;

const CORPUS: &[&str] = &[
    "矿卡 10L，高粉尘，40 套怎么选？",
    "P20261124001 的台架结果和节拍？台架 12 项全过，背压 16.2 kPa",
    "P20261126003 的毛利和额度怎么样？超出首单额度 6.88 万，走信用复核",
    "再生灯一直亮，动力发闷，尿素结晶，压差偏高，需要报修建单",
    "轻卡 4.5L 城市配送，底盘规整，直筒能不能装下",
    "P20261120004 发到哪了？安排现场安装指导，客户要求上门",
    "三家比价，价差超过 8% 要写明原因，缺料提前 72 小时报制造",
    "售后工单 24 小时内首次响应，质保按合同执行",
    "这个客户信用额度够吗？账期能不能放到 30 天，开票税率 13%",
    "8L 中卡底盘紧，空间不够，装不下 U 型；改成箱式侧抽要加多少钱",
    "hello world, no keyword here, 12345",
];

pub fn report(iterations: usize) -> String {
    let patterns = ma_brain::patterns();
    let c_matcher = ma_accel::Matcher::new(&patterns);

    // 预热：把 C 侧分桶表与缓存都跑热
    for text in CORPUS {
        black_box(c_matcher.scan(text));
        black_box(ma_accel::fallback::scan(&patterns, text));
    }

    let total = iterations * CORPUS.len();

    let t0 = Instant::now();
    for _ in 0..iterations {
        for text in CORPUS {
            black_box(c_matcher.scan(text));
        }
    }
    let c_time = t0.elapsed();

    let t1 = Instant::now();
    for _ in 0..iterations {
        for text in CORPUS {
            black_box(ma_accel::fallback::scan(&patterns, text));
        }
    }
    let rust_time = t1.elapsed();

    let per = |d: std::time::Duration| d.as_secs_f64() * 1000.0 * 1000.0 / total as f64;
    let rate = |d: std::time::Duration| total as f64 / d.as_secs_f64();
    let (c_us, r_us) = (per(c_time), per(rust_time));
    let mut out = String::new();
    out.push_str("加速层基准（本机实测）\n");
    out.push_str(&format!(
        "  模式 {} 个 · 语料 {} 条 · 每条消息一轮命中判定\n",
        patterns.len(),
        CORPUS.len()
    ));
    out.push_str(&format!(
        "  C11 单遍扫描      {:>8.2} µs/条   {:>12.0} 条/秒\n",
        c_us,
        rate(c_time)
    ));
    out.push_str(&format!(
        "  朴素 Rust contains {:>7.2} µs/条   {:>12.0} 条/秒\n",
        r_us,
        rate(rust_time)
    ));
    out.push_str(&format!(
        "  加速比            {:.2} ×\n",
        r_us / c_us.max(f64::MIN_POSITIVE)
    ));
    out.push_str(&format!(
        "  说明：C 侧按首字节分桶、一次遍历；朴素版对每个关键词各扫一遍（{} × 文本长度）。\n",
        patterns.len()
    ));
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn report_contains_real_numbers() {
        let text = report(50);
        assert!(text.contains("C11 单遍扫描"));
        assert!(text.contains("加速比"));
        assert!(text.contains("µs/条"));
    }
}

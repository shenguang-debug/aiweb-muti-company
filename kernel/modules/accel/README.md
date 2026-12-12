# module: accel

关键加速层：**C11** 实现，Rust 经 FFI 调用。内核里 90% 的 CPU 花在「一条消息扫一遍关键词」，
所以这一层只做三件最热的纯函数：

| C 函数 | 用途 | 内核落点 |
|---|---|---|
| `ma_matcher_new / ma_matcher_hits` | 100 个模式、单遍扫描、首字节分桶、ASCII 折叠，返回 128 位命中位图 | `ma_brain::Rulebook` |
| `ma_find_order_id` | 找第一个 `P/p` + ≥8 位数字，统一大写 P | `ma_brain::find_order` |
| `ma_utf8_chars` | UTF-8 码点计数（4 KiB / 150,000 字符这类上限） | `ma_brain::text_metrics`、限制校验 |

文件：

- `csrc/accel.c`、`include/accel.h` — 唯一实现（构建脚本用 `cc` 编译，MSVC/GCC 均可）。
- `build.rs` — 编译 C；**没有静默降级**，找不到 C 编译器直接构建失败。
- `src/lib.rs` — 安全封装：`Matcher`（Send/Sync）、`Mask`（lo/hi 两个 u64，最多 128 位）、`find_order_id`、`utf8_chars`、`version()`。
- `src/fallback.rs` — 等价的朴素 Rust（逐模式 `contains`），只用于对拍与基准。

性能（本机 `ma-server bench --iters 3000`）：C **≈1.0–1.3 µs/条**，朴素 **≈12 µs/条**，加速比 **≈10×**
（三次实测 9.63× / 10.66× / 12.25×，随机器负载浮动）。

验证：`cargo test -p ma-accel`（7 个测试，含 C vs Rust 全语料对拍、大小写、>64 位、UTF-8）。

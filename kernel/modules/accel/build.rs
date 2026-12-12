//! 把 C11 加速层编进 Rust 内核。
//!
//! C 文件是唯一的实现，不走「探测不到编译器就静默降级」——内核的可信输出依赖它。
//! 找不到 C 编译器时构建立刻失败，错误信息里会给出编译器名字。
//! 需要纯 Rust 参考实现时用 `ma_accel::reference`（测试对拍与性能基准用）。

fn main() {
    println!("cargo:rerun-if-changed=csrc/accel.c");
    println!("cargo:rerun-if-changed=include/accel.h");

    cc::Build::new()
        .file("csrc/accel.c")
        .include("include")
        .warnings(true)
        .opt_level(3)
        .flag_if_supported("-std=c11")
        .flag_if_supported("-fno-strict-aliasing")
        .compile("ma_accel");
}

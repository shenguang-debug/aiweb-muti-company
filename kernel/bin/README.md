# bin · 预编译可执行文件

`multi-agents-kernel.exe`（Windows x64，release，4.06 MiB，含 SQLite）由本仓库源码构建：

```bash
cd kernel
cargo build --release --target-dir D:\build\multi-agents
copy D:\build\multi-agents\release\ma-server.exe bin\multi-agents-kernel.exe
```

SHA-256：`874844c7bb776087ee4a18e4d9b7a4720847a33639e3988f6353bcbf2a42d0d6`

为什么用 `--target-dir`：本机 Windows Defender 会拦桌面目录下 `target\release` 新建的构建脚本
（`拒绝访问 (os error 5)`），把构建目录放到非桌面路径即可。`cargo test`（debug）不受影响。

用法：

```bash
bin/multi-agents-kernel.exe selftest
bin/multi-agents-kernel.exe serve --port 4310 --bind [::1]:4310 --web ../apps/web/dist
bin/multi-agents-kernel.exe chat --agent cs "矿卡 10L，40 套怎么选？"
bin/multi-agents-kernel.exe bench --iters 3000
```

# bin · 预编译可执行文件

`ma-server.exe`（Windows x64，release，约 13.9 MiB）由本仓库源码在 2026-12-14 编译。`scripts/start-all.ps1` 优先用 `kernel\target\debug\ma-server.exe`；没有编译结果时用这一份。

SHA-256：`cd3f92e5825ccadda8be4fe2166734960b20192c0f850b8a8aae71722378164c`

桌面目录下新建 `target\release` 时，Windows Defender 可能拦住构建脚本。这次把编译目录放在本机临时目录，再把 `ma-server.exe` 复制到这里。

在 `kernel` 目录可以单独看内核是否起来：

```powershell
.\bin\ma-server.exe serve --port 4316 --bind 127.0.0.1:4316 --web ..\apps\web\dist --state var/state.json
```

平时从仓库根目录执行 `scripts\start-all.ps1`。它会拉起内核和网页，网页在 `http://127.0.0.1:4310`。

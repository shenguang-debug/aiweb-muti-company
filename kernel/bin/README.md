# bin · 预编译可执行文件

`ma-server.exe`（Windows x64，release，约 14.5 MiB）由本仓库源码在 2026-12-18 编译（含九环流程与当前员工列表对齐、默认技术岗孙工、管理台不再占用员工席位）。`scripts/start-all.ps1` 优先用 `kernel\target\debug\ma-server.exe`；没有编译结果时用这一份。

SHA-256：`FBA2A856460BE820D6B08450DED92B6A9CC5B4F91E6C2B725A7CF93798C3C621`

桌面目录下新建 `target\release` 时，Windows Defender 可能拦住构建脚本。这次把编译目录放在本机临时目录，再把 `ma-server.exe` 复制到这里。

在 `kernel` 目录可以单独看内核是否起来：

```powershell
.\bin\ma-server.exe serve --port 4316 --bind 127.0.0.1:4316 --web ..\apps\web\dist --state var/state.json
```

平时从仓库根目录执行 `scripts\start-all.ps1`。它会拉起内核和网页，网页在 `http://127.0.0.1:4310`。
